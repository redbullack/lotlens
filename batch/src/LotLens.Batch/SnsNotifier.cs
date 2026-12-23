using Amazon.SimpleNotificationService;
using Amazon.SimpleNotificationService.Model;
using LotLens.Core;

namespace LotLens.Batch;

/// <summary>Amazon SNS로 메일을 보낸다. 제목에는 ASCII만 쓸 수 있어 한글은 본문에만 넣는다.</summary>
public sealed class SnsNotifier(IAmazonSimpleNotificationService sns, string topicArn) : INotifier
{
    public void Send(SourceFile file, Issue issue) => sns.PublishAsync(new PublishRequest
    {
        TopicArn = topicArn,
        Subject = $"[LotLens] {issue.Code}",
        Message = $"""
            파일: {file.Name} ({file.Bytes:N0} bytes)
            내용: {issue.Message}

            원본은 S3 버킷의 results 폴더에서 처리한 날짜의 error 아래에 있습니다.
            """,
    }).GetAwaiter().GetResult();
}
