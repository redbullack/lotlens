using LotLens.Core;

namespace LotLens.Batch;

/// <summary>메일을 실제로 보내는 대신 outbox 폴더에 본문을 남긴다.</summary>
public sealed class OutboxNotifier(string dataRoot) : INotifier
{
    public void Send(SourceFile file, Issue issue)
    {
        var folder = Directory.CreateDirectory(Path.Combine(dataRoot, "outbox")).FullName;
        File.WriteAllText(Path.Combine(folder, $"{file.Name}.{issue.Code}.txt"), $"""
            제목: [LotLens] {issue.Code} - {file.Name}

            파일: {file.Name} ({file.Bytes:N0} bytes)
            내용: {issue.Message}
            위치: error/{file.Name}
            """);
    }
}
