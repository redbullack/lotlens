namespace LotLens.Core;

public readonly record struct DieRow(int WaferNo, int X, int Y, int Bin, decimal Vth, decimal Iddq);

public sealed record LotHeader(string LotNo, string ProductCode, string EquipCode, DateTime TestedAt);

public sealed record EquipEvent(string EquipCode, DateTime StartedAt, DateTime EndedAt, string State, string? Reason);

public sealed record Issue(string Code, string Message, int? LineNo = null);

public sealed record IssueRule(string Code, string Severity, bool Notify);

public sealed record SourceFile(string Path, string Type, long Bytes, string? Hash = null)
{
    public string Name => System.IO.Path.GetFileName(Path);
}

public sealed record LoadSummary(int RowCount, int BadRowCount, IReadOnlyList<Issue> Issues);

public enum FileOutcome { Loaded, Waiting, Duplicate, Rejected }

/// <summary>파일 전체를 반려해야 하는 문제. 처리 중이던 트랜잭션은 취소된다.</summary>
public sealed class FileRejectedException(Issue issue, Exception? inner = null) : Exception(issue.Message, inner)
{
    public Issue Issue { get; } = issue;
}

public static class IssueCodes
{
    public const string IncompleteFile = "INCOMPLETE_FILE";
    public const string IncompleteTimeout = "INCOMPLETE_TIMEOUT";
    public const string DuplicateFile = "DUPLICATE_FILE";
    public const string BadRow = "BAD_ROW";
    public const string TooManyBadRows = "TOO_MANY_BAD_ROWS";
    public const string UnknownMaster = "UNKNOWN_MASTER";
    public const string LotExists = "LOT_EXISTS";
    public const string BadFormat = "BAD_FORMAT";
    public const string SystemError = "SYSTEM_ERROR";
}
