using LotLens.Core;
using Npgsql;
using NpgsqlTypes;

namespace LotLens.Batch;

public sealed class PostgresStore(NpgsqlDataSource dataSource) : IResultStore
{
    public IReadOnlyDictionary<string, IssueRule> GetIssueRules()
    {
        using var command = dataSource.CreateCommand("SELECT issue_code, severity, notify FROM issue_rule");
        using var reader = command.ExecuteReader();
        var rules = new Dictionary<string, IssueRule>();
        while (reader.Read())
            rules[reader.GetString(0)] = new IssueRule(reader.GetString(0), reader.GetString(1), reader.GetBoolean(2));
        return rules;
    }

    public bool IsAlreadyLoaded(string hash)
    {
        using var command = dataSource.CreateCommand(
            "SELECT EXISTS (SELECT 1 FROM file_log WHERE status = 'LOADED' AND file_hash = $1)");
        command.Parameters.Add(new() { Value = hash });
        return (bool)command.ExecuteScalar()!;
    }

    public ILoadSession BeginLoad(SourceFile file) => new PostgresLoadSession(dataSource.OpenConnection(), file);

    public int RecordWaiting(SourceFile file, Issue issue)
    {
        using var connection = dataSource.OpenConnection();
        using var transaction = connection.BeginTransaction();
        var (fileId, attempts) = UpsertFileLog(connection, file, "WAITING");
        InsertIssues(connection, fileId, [issue], notified: false);
        transaction.Commit();
        return attempts;
    }

    public void RecordFinished(SourceFile file, FileOutcome outcome, Issue issue, bool notified)
    {
        using var connection = dataSource.OpenConnection();
        using var transaction = connection.BeginTransaction();
        var (fileId, _) = UpsertFileLog(connection, file, outcome.ToString().ToUpperInvariant());
        InsertIssues(connection, fileId, [issue], notified);
        transaction.Commit();
    }

    internal static NpgsqlCommand Command(NpgsqlConnection connection, string sql, params object?[] values)
    {
        var command = new NpgsqlCommand(sql, connection);
        foreach (var value in values) command.Parameters.Add(new() { Value = value ?? DBNull.Value });
        return command;
    }

    /// <summary>같은 이름으로 대기 중인 기록이 있으면 이어서 쓰고, 없으면 새로 만든다.</summary>
    internal static (long FileId, int Attempts) UpsertFileLog(NpgsqlConnection connection, SourceFile file, string status)
    {
        using (var update = Command(connection, """
            UPDATE file_log
               SET status = $1, file_hash = $2, file_bytes = $3, attempts = attempts + 1, processed_at = now()
             WHERE status = 'WAITING' AND file_name = $4
            RETURNING file_id, attempts
            """, status, file.Hash, file.Bytes, file.Name))
        using (var reader = update.ExecuteReader())
        {
            if (reader.Read()) return (reader.GetInt64(0), reader.GetInt32(1));
        }

        using var insert = Command(connection, """
            INSERT INTO file_log (file_name, file_type, file_hash, file_bytes, status)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING file_id
            """, file.Name, file.Type, file.Hash, file.Bytes, status);
        return ((long)insert.ExecuteScalar()!, 1);
    }

    internal static void InsertIssues(NpgsqlConnection connection, long fileId, IReadOnlyList<Issue> issues, bool notified)
    {
        foreach (var issue in issues)
        {
            using var command = Command(connection, """
                INSERT INTO file_issue (file_id, issue_code, severity, line_no, message, notified)
                SELECT $1, issue_code, severity, $2::integer, $3, $4 FROM issue_rule WHERE issue_code = $5
                """, fileId, issue.LineNo, issue.Message, notified, issue.Code);
            command.ExecuteNonQuery();
        }
    }
}

/// <summary>파일 이력, 로트, 다이, 집계를 하나의 트랜잭션으로 묶는다.</summary>
internal sealed class PostgresLoadSession : ILoadSession
{
    private readonly NpgsqlConnection _connection;
    private readonly NpgsqlTransaction _transaction;
    private readonly long _fileId;
    private long? _lotId;

    public PostgresLoadSession(NpgsqlConnection connection, SourceFile file)
    {
        _connection = connection;
        try
        {
            _transaction = connection.BeginTransaction();
            (_fileId, _) = PostgresStore.UpsertFileLog(connection, file, "LOADED");
        }
        catch
        {
            connection.Dispose();
            throw;
        }
    }

    public void AddLot(LotHeader lot)
    {
        using var command = PostgresStore.Command(_connection, """
            INSERT INTO lot (lot_no, product_code, equip_code, tested_at, work_date, file_id)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING lot_id
            """, lot.LotNo, lot.ProductCode, lot.EquipCode, lot.TestedAt, DateOnly.FromDateTime(lot.TestedAt), _fileId);
        try
        {
            _lotId = (long)command.ExecuteScalar()!;
        }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            throw Reject(IssueCodes.LotExists, $"이미 적재한 로트입니다. 로트 {lot.LotNo}", e);
        }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.ForeignKeyViolation)
        {
            throw Reject(IssueCodes.UnknownMaster, $"기준정보에 없는 코드입니다. 제품 {lot.ProductCode}, 설비 {lot.EquipCode}", e);
        }
    }

    /// <summary>COPY로 한 묶음을 한 번에 보낸다. 행마다 INSERT를 실행하지 않는다.</summary>
    public void AddDies(IReadOnlyList<DieRow> rows)
    {
        var lotId = _lotId ?? throw new InvalidOperationException("AddLot을 먼저 호출해야 합니다.");
        try
        {
            using var writer = _connection.BeginBinaryImport(
                "COPY die_result (lot_id, wafer_no, x, y, bin_code, vth, iddq) FROM STDIN (FORMAT BINARY)");
            foreach (var row in rows)
            {
                writer.StartRow();
                writer.Write(lotId, NpgsqlDbType.Bigint);
                writer.Write((short)row.WaferNo, NpgsqlDbType.Smallint);
                writer.Write((short)row.X, NpgsqlDbType.Smallint);
                writer.Write((short)row.Y, NpgsqlDbType.Smallint);
                writer.Write((short)row.Bin, NpgsqlDbType.Smallint);
                writer.Write(row.Vth, NpgsqlDbType.Numeric);
                writer.Write(row.Iddq, NpgsqlDbType.Numeric);
            }
            writer.Complete();
        }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            throw Reject(IssueCodes.BadFormat, "같은 웨이퍼에 좌표가 겹치는 행이 있습니다.", e);
        }
    }

    public void AddEvents(IReadOnlyList<EquipEvent> events)
    {
        foreach (var item in events)
        {
            using var command = PostgresStore.Command(_connection, """
                INSERT INTO equip_event (equip_code, started_at, ended_at, state, reason, file_id)
                VALUES ($1, $2, $3, $4, $5::text, $6)
                """, item.EquipCode, item.StartedAt, item.EndedAt, item.State, item.Reason, _fileId);
            try
            {
                command.ExecuteNonQuery();
            }
            catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.ForeignKeyViolation)
            {
                throw Reject(IssueCodes.UnknownMaster, $"기준정보에 없는 코드입니다. 설비 {item.EquipCode}", e);
            }
            catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                throw Reject(IssueCodes.BadFormat, $"{item.StartedAt:MM-dd HH:mm} 이벤트가 이미 있습니다.", e);
            }
        }
    }

    public void Commit(LoadSummary summary, TimeSpan elapsed)
    {
        if (_lotId is { } lotId)
        {
            using var aggregate = PostgresStore.Command(_connection, "SELECT refresh_lot($1)", lotId);
            aggregate.ExecuteNonQuery();
        }

        PostgresStore.InsertIssues(_connection, _fileId, summary.Issues, notified: false);
        using var command = PostgresStore.Command(_connection,
            "UPDATE file_log SET row_count = $1, bad_row_count = $2, elapsed_ms = $3 WHERE file_id = $4",
            summary.RowCount, summary.BadRowCount, (int)elapsed.TotalMilliseconds, _fileId);
        command.ExecuteNonQuery();
        _transaction.Commit();
    }

    public void Dispose()
    {
        _transaction.Dispose(); // Commit하지 않았다면 여기서 취소된다.
        _connection.Dispose();
    }

    private static FileRejectedException Reject(string code, string message, Exception inner) =>
        new(new Issue(code, message), inner);
}
