using Amazon.S3;
using Amazon.SimpleNotificationService;
using LotLens.Batch;
using LotLens.Core;
using Npgsql;

var dataRoot = Environment.GetEnvironmentVariable("LOTLENS_DATA") ?? "data";
var connectionString = Environment.GetEnvironmentVariable("LOTLENS_DB");

if (args is (["run"] or ["demo", ..] or ["scheduled", ..]) && string.IsNullOrEmpty(connectionString))
{
    Console.Error.WriteLine("LOTLENS_DB 환경 변수에 PostgreSQL 접속 문자열을 넣어 주세요.");
    return 2;
}
// Kerberos 암호화는 쓰지 않는다. 켜 두면 컨테이너에 없는 라이브러리를 찾느라 로그에 경고가 남는다.
if (!string.IsNullOrEmpty(connectionString))
    connectionString = new NpgsqlConnectionStringBuilder(connectionString)
        { GssEncryptionMode = GssEncryptionMode.Disable }.ConnectionString;

switch (args)
{
    case ["generate", .. var options]:
        CreateGenerator(options).Run();
        Console.WriteLine($"{dataRoot}/inbox에 가상 데이터를 만들었습니다.");
        return 0;

    case ["run"]:
        ProcessInbox();
        return 0;

    // 가상 데이터를 만들고, 늦게 도착하는 파일까지 포함해 세 번 처리한다.
    case ["demo", .. var options]:
        var generator = CreateGenerator(options);
        generator.Run();
        ProcessInbox();
        generator.DeliverLateFiles();
        ProcessInbox();
        ProcessInbox();
        return 0;

    // AWS에서 예약 실행한다. 실패하면 종료 코드로 알려 실패 메일이 나가게 한다.
    case ["scheduled", .. var options]:
        try
        {
            await RunScheduledAsync(options.Length > 0 ? int.Parse(options[0]) : 1);
            return 0;
        }
        catch (Exception e)
        {
            Console.Error.WriteLine($"배치 실패: {e}");
            return 1;
        }

    case ["bench", var path, var mode]:
        MemoryBenchmark.Run(path, mode);
        return 0;

    default:
        Console.WriteLine("""
            사용법
              demo [마지막 날짜] [일수]       가상 데이터를 만들고 적재까지 실행한다
              generate [마지막 날짜] [일수]   가상 데이터만 만든다
              run                             inbox의 파일을 한 번 처리한다
              scheduled [일수]                S3의 원본으로 오늘까지의 파일을 만들어 적재한다
              bench <파일> <stream|readall>   읽는 방식별 메모리를 비교한다
            """);
        return 1;
}

SampleGenerator CreateGenerator(string[] options)
{
    var lastDay = options.Length > 0 ? DateOnly.Parse(options[0]) : DateOnly.FromDateTime(DateTime.Today);
    var days = options.Length > 1 ? int.Parse(options[1]) : 30;
    return new SampleGenerator(dataRoot, lastDay, days);
}

void ProcessInbox()
{
    using var dataSource = NpgsqlDataSource.Create(connectionString!);
    var processor = new InboxProcessor(dataRoot, new PostgresStore(dataSource), new OutboxNotifier(dataRoot),
        [new ProbeFileHandler(), new EquipEventFileHandler()]);
    var counts = processor.Run(Console.WriteLine);
    Console.WriteLine($"적재 {counts[FileOutcome.Loaded]}, 대기 {counts[FileOutcome.Waiting]}, " +
                      $"중복 {counts[FileOutcome.Duplicate]}, 반려 {counts[FileOutcome.Rejected]}");
}

async Task RunScheduledAsync(int days)
{
    var keepDays = int.Parse(Environment.GetEnvironmentVariable("LOTLENS_KEEP_DAYS") ?? "45");
    using var s3 = new AmazonS3Client();
    using var sns = new AmazonSimpleNotificationServiceClient();
    await using var dataSource = NpgsqlDataSource.Create(connectionString!);
    await new ScheduledJob(s3, Required("LOTLENS_BUCKET"), dataSource,
        new SnsNotifier(sns, Required("LOTLENS_TOPIC_ARN")), dataRoot, keepDays).RunAsync(days);
}

static string Required(string name) =>
    Environment.GetEnvironmentVariable(name) is { Length: > 0 } value
        ? value
        : throw new InvalidOperationException($"{name} 환경 변수가 없습니다.");
