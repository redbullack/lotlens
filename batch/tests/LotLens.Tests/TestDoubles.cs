using LotLens.Core;

namespace LotLens.Tests;

internal static class ProbeFile
{
    public static string Build(int rows, int[]? badRows = null)
    {
        var lines = Enumerable.Range(1, rows)
            .Select(i => badRows?.Contains(i) == true ? "broken" : $"1|{i}|3|1|0.712|3.20");
        return $"{ProbeFileHandler.Magic}\n#LOT=LX1|PRODUCT=NX-128|EQUIP=PRB-01|TESTED=2026-12-01T08:30:00\n" +
               $"W|X|Y|BIN|VTH|IDDQ\n{string.Join('\n', lines)}\n#END|{rows}\n";
    }
}

internal sealed class TempFolder : IDisposable
{
    public string Path { get; } = Directory.CreateTempSubdirectory("lotlens-").FullName;
    public string At(string name) => System.IO.Path.Combine(Path, name);

    public string Write(string name, string content)
    {
        var path = At(name);
        Directory.CreateDirectory(System.IO.Path.GetDirectoryName(path)!);
        File.WriteAllText(path, content);
        return path;
    }

    public void Dispose() => Directory.Delete(Path, recursive: true);
}

internal sealed class FakeNotifier : INotifier
{
    public List<Issue> Sent { get; } = [];
    public void Send(SourceFile file, Issue issue) => Sent.Add(issue);
}

internal sealed class FakeStore : IResultStore
{
    private readonly HashSet<string> _hashes = [];
    private readonly Dictionary<string, int> _attempts = [];

    public List<FakeSession> Sessions { get; } = [];

    public IReadOnlyDictionary<string, IssueRule> GetIssueRules() =>
        typeof(IssueCodes).GetFields().Select(field => (string)field.GetValue(null)!).ToDictionary(code => code, code =>
        {
            var isWarning = code is IssueCodes.IncompleteFile or IssueCodes.DuplicateFile or IssueCodes.BadRow;
            return new IssueRule(code, isWarning ? "WARNING" : "ERROR", !isWarning);
        });

    public bool IsAlreadyLoaded(string hash) => _hashes.Contains(hash);

    public ILoadSession BeginLoad(SourceFile file)
    {
        var session = new FakeSession(() => { if (file.Hash is not null) _hashes.Add(file.Hash); });
        Sessions.Add(session);
        return session;
    }

    public int RecordWaiting(SourceFile file, Issue issue) =>
        _attempts[file.Name] = _attempts.GetValueOrDefault(file.Name) + 1;

    public void RecordFinished(SourceFile file, FileOutcome outcome, Issue issue, bool notified) { }
}

internal sealed class FakeSession(Action onCommit) : ILoadSession
{
    public List<int> BatchSizes { get; } = [];
    public bool Committed { get; private set; }

    public void AddLot(LotHeader lot) { }
    public void AddDies(IReadOnlyList<DieRow> rows) => BatchSizes.Add(rows.Count);
    public void AddEvents(IReadOnlyList<EquipEvent> events) { }
    public void Commit(LoadSummary summary, TimeSpan elapsed) { Committed = true; onCommit(); }
    public void Dispose() { }
}
