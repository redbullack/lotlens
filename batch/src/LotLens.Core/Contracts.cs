namespace LotLens.Core;

/// <summary>파일 양식 하나를 담당한다. 새 양식은 이 인터페이스를 구현해 등록하면 된다.</summary>
public interface IFileHandler
{
    string FileType { get; }
    bool CanHandle(string fileName);

    /// <summary>전송이 끝난 파일인지 확인한다. 큰 파일도 전체를 읽지 않아야 한다.</summary>
    bool IsComplete(string path);

    LoadSummary Load(string path, ILoadSession session);
}

/// <summary>파일 하나의 적재 트랜잭션. Commit하지 않고 Dispose하면 전부 취소된다.</summary>
public interface ILoadSession : IDisposable
{
    void AddLot(LotHeader lot);
    void AddDies(IReadOnlyList<DieRow> rows);
    void AddEvents(IReadOnlyList<EquipEvent> events);
    void Commit(LoadSummary summary, TimeSpan elapsed);
}

public interface IResultStore
{
    IReadOnlyDictionary<string, IssueRule> GetIssueRules();
    bool IsAlreadyLoaded(string hash);
    ILoadSession BeginLoad(SourceFile file);

    /// <summary>대기 상태로 기록하고 지금까지의 시도 횟수를 돌려준다.</summary>
    int RecordWaiting(SourceFile file, Issue issue);
    void RecordFinished(SourceFile file, FileOutcome outcome, Issue issue, bool notified);
}

public interface INotifier
{
    void Send(SourceFile file, Issue issue);
}
