using System.Diagnostics;
using System.Security.Cryptography;

namespace LotLens.Core;

/// <summary>
/// inbox의 파일을 하나씩 처리한다. 성공과 중복은 archive로, 반려는 error로 옮기고
/// 아직 쓰이는 중인 파일은 그대로 두어 다음 실행에서 다시 읽는다.
/// </summary>
public sealed class InboxProcessor(
    string dataRoot, IResultStore store, INotifier notifier, IReadOnlyList<IFileHandler> handlers)
{
    public const int MaxAttempts = 3;

    public Dictionary<FileOutcome, int> Run(Action<string>? log = null)
    {
        var rules = store.GetIssueRules();
        var counts = Enum.GetValues<FileOutcome>().ToDictionary(outcome => outcome, _ => 0);

        foreach (var path in Directory.GetFiles(Path.Combine(dataRoot, "inbox")).Order(StringComparer.Ordinal))
        {
            var clock = Stopwatch.StartNew();
            var outcome = Process(path, rules);
            counts[outcome]++;
            log?.Invoke($"{outcome,-9} {clock.ElapsedMilliseconds,6:N0} ms  {Path.GetFileName(path)}");
        }
        return counts;
    }

    private FileOutcome Process(string path, IReadOnlyDictionary<string, IssueRule> rules)
    {
        var handler = handlers.FirstOrDefault(h => h.CanHandle(Path.GetFileName(path)));
        var file = new SourceFile(path, handler?.FileType ?? "UNKNOWN", new FileInfo(path).Length);
        try
        {
            if (handler is null)
                throw new FileRejectedException(new Issue(IssueCodes.BadFormat, "등록되지 않은 파일 양식입니다."));

            if (!handler.IsComplete(path))
            {
                var attempts = store.RecordWaiting(file, new Issue(IssueCodes.IncompleteFile, "파일의 끝 표시가 아직 없습니다."));
                if (attempts < MaxAttempts) return FileOutcome.Waiting;
                throw new FileRejectedException(new Issue(IssueCodes.IncompleteTimeout,
                    $"{attempts}번 읽었지만 파일이 끝나지 않았습니다."));
            }

            file = file with { Hash = ComputeHash(path) };
            if (store.IsAlreadyLoaded(file.Hash))
            {
                store.RecordFinished(file, FileOutcome.Duplicate,
                    new Issue(IssueCodes.DuplicateFile, "같은 내용의 파일을 이미 적재했습니다."), notified: false);
                Move(path, "archive");
                return FileOutcome.Duplicate;
            }

            var clock = Stopwatch.StartNew();
            using (var session = store.BeginLoad(file))
            {
                var summary = handler.Load(path, session);
                session.Commit(summary, clock.Elapsed);
            }
            Move(path, "archive");
            return FileOutcome.Loaded;
        }
        catch (FileRejectedException e)
        {
            return Reject(file, e.Issue, rules);
        }
        catch (Exception e) when (e is not OutOfMemoryException)
        {
            return Reject(file, new Issue(IssueCodes.SystemError, e.Message), rules);
        }
    }

    private FileOutcome Reject(SourceFile file, Issue issue, IReadOnlyDictionary<string, IssueRule> rules)
    {
        var notify = rules[issue.Code].Notify;
        store.RecordFinished(file, FileOutcome.Rejected, issue, notify);
        if (notify) notifier.Send(file, issue);
        Move(file.Path, "error");
        return FileOutcome.Rejected;
    }

    private void Move(string path, string folder)
    {
        var target = Directory.CreateDirectory(Path.Combine(dataRoot, folder)).FullName;
        File.Move(path, Path.Combine(target, Path.GetFileName(path)), overwrite: true);
    }

    private static string ComputeHash(string path)
    {
        using var stream = File.OpenRead(path);
        return Convert.ToHexStringLower(SHA256.HashData(stream));
    }
}
