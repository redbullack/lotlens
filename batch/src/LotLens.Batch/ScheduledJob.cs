using System.Globalization;
using Amazon.S3;
using Amazon.S3.Model;
using LotLens.Core;
using Npgsql;

namespace LotLens.Batch;

/// <summary>
/// 예약 실행용 작업. S3의 고정 원본으로 그날 파일을 만들고, 적재한 뒤 처리 결과를 S3에 남긴다.
/// 예약 서비스가 드물게 같은 작업을 두 번 시작할 수 있어, 겹쳐 실행되거나 다시 실행되어도 결과가 같게 했다.
/// </summary>
public sealed class ScheduledJob(
    IAmazonS3 s3, string bucket, NpgsqlDataSource dataSource, INotifier notifier, string dataRoot, int keepDays)
{
    // 제품별로 하루에 만드는 로트 수. 여기에 없는 제품은 원본이 있어도 만들지 않는다.
    private static readonly (string Product, int Count)[] LotsPerDay = [("NX-128", 4), ("NX-512", 1)];
    private const long LockKey = 7_100_210; // 이 배치만 쓰는 임의의 번호
    private static readonly TimeZoneInfo Korea = TimeZoneInfo.FindSystemTimeZoneById("Asia/Seoul");

    public async Task RunAsync(int days)
    {
        if (days < 1 || days > keepDays) throw new ArgumentException($"일수는 1에서 {keepDays} 사이여야 합니다.");
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, Korea).DateTime);

        // 이 연결이 살아 있는 동안만 잠금이 유지된다. 배치가 갑자기 죽어도 DB가 알아서 푼다.
        await using var lockConnection = await OpenWithRetryAsync();
        if (!await TryLockAsync(lockConnection))
        {
            Console.WriteLine("다른 배치가 실행 중이라 이번 실행은 건너뜁니다.");
            return;
        }

        var templates = await DownloadTemplatesAsync();
        for (var i = days - 1; i >= 0; i--) CreateFiles(templates, today.AddDays(-i));

        var processor = new InboxProcessor(dataRoot, new PostgresStore(dataSource), notifier,
            [new ProbeFileHandler(), new EquipEventFileHandler()]);
        var counts = processor.Run(Console.WriteLine);
        Console.WriteLine($"적재 {counts[FileOutcome.Loaded]}, 대기 {counts[FileOutcome.Waiting]}, " +
                          $"중복 {counts[FileOutcome.Duplicate]}, 반려 {counts[FileOutcome.Rejected]}");

        await UploadResultsAsync(today);
        await PurgeAsync(today.AddDays(-keepDays));
    }

    /// <summary>쓰지 않는 동안 멈춰 있던 DB는 깨어나는 데 몇 초 걸린다. 비밀번호 오류처럼 기다려도 풀리지 않는 문제는 바로 실패시킨다.</summary>
    private async Task<NpgsqlConnection> OpenWithRetryAsync()
    {
        const int maxAttempts = 5;
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                return await dataSource.OpenConnectionAsync();
            }
            catch (NpgsqlException e) when (e.IsTransient && attempt < maxAttempts)
            {
                var delay = TimeSpan.FromSeconds(Math.Pow(2, attempt));
                Console.WriteLine($"DB 접속 {attempt}번째 실패, {delay.TotalSeconds:N0}초 뒤 다시 시도합니다. ({e.Message})");
                await Task.Delay(delay);
            }
        }
    }

    private static async Task<bool> TryLockAsync(NpgsqlConnection connection)
    {
        await using var command = PostgresStore.Command(connection, "SELECT pg_try_advisory_lock($1)", LockKey);
        return (bool)(await command.ExecuteScalarAsync())!;
    }

    private async Task<IReadOnlyList<string>> DownloadTemplatesAsync()
    {
        var folder = Directory.CreateDirectory(Path.Combine(dataRoot, "templates")).FullName;
        var paths = new List<string>();
        var request = new ListObjectsV2Request { BucketName = bucket, Prefix = "templates/" };
        await foreach (var item in s3.Paginators.ListObjectsV2(request).S3Objects)
        {
            if (item.Key.EndsWith('/')) continue; // 콘솔에서 만든 빈 폴더
            var path = Path.Combine(folder, Path.GetFileName(item.Key));
            using var response = await s3.GetObjectAsync(bucket, item.Key);
            await response.WriteResponseStreamToFileAsync(path, append: false, CancellationToken.None);
            paths.Add(path);
        }
        if (paths.Count == 0) throw new InvalidOperationException($"s3://{bucket}/templates/에 원본 파일이 없습니다.");
        return paths.Order(StringComparer.Ordinal).ToList();
    }

    /// <summary>lot-*.txt는 제품마다 정한 수만큼 고르고, 나머지 파일은 매번 모두 쓴다.</summary>
    private void CreateFiles(IReadOnlyList<string> templates, DateOnly day)
    {
        var inbox = Directory.CreateDirectory(Path.Combine(dataRoot, "inbox")).FullName;
        var date = day.ToString("yyyyMMdd", CultureInfo.InvariantCulture);
        var probes = templates.Where(path => path.EndsWith(".txt", StringComparison.OrdinalIgnoreCase))
            .Select((path, index) => (Path: path, Sequence: index + 1)).ToList();
        var lots = probes.Where(probe => IsLot(probe.Path)).ToLookup(probe => TemplateFile.ReadProduct(probe.Path));

        foreach (var (path, sequence) in LotsPerDay
                     .SelectMany(item => TemplateFile.PickForDay(lots[item.Product].ToList(), day, item.Count))
                     .Concat(probes.Where(probe => !IsLot(probe.Path))))
        {
            var lotNo = TemplateFile.LotNo(day, sequence);
            TemplateFile.WriteProbe(path, Path.Combine(inbox, $"{date}_{lotNo}.txt"), day, lotNo);
        }
        foreach (var path in templates.Where(path => path.EndsWith(".json", StringComparison.OrdinalIgnoreCase)))
            TemplateFile.WriteEvents(path, Path.Combine(inbox, $"{date}_{Path.GetFileName(path)}"), day);

        static bool IsLot(string path) => Path.GetFileName(path).StartsWith("lot-", StringComparison.Ordinal);
    }

    private async Task UploadResultsAsync(DateOnly today)
    {
        foreach (var folder in new[] { "archive", "error" })
        {
            var source = Path.Combine(dataRoot, folder);
            if (!Directory.Exists(source)) continue;
            foreach (var path in Directory.GetFiles(source))
                await s3.PutObjectAsync(new PutObjectRequest
                {
                    BucketName = bucket,
                    Key = string.Create(CultureInfo.InvariantCulture, $"results/{today:yyyy-MM-dd}/{folder}/{Path.GetFileName(path)}"),
                    FilePath = path,
                });
        }
    }

    private async Task PurgeAsync(DateOnly before)
    {
        await using var command = dataSource.CreateCommand("SELECT purge_before($1)");
        command.Parameters.Add(new() { Value = before });
        Console.WriteLine($"{before:yyyy-MM-dd} 이전 로트 {await command.ExecuteScalarAsync()}개의 상세 데이터를 지웠습니다.");
    }
}
