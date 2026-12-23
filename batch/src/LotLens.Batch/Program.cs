using LotLens.Batch;
using LotLens.Core;
using Npgsql;

var dataRoot = Environment.GetEnvironmentVariable("LOTLENS_DATA") ?? "data";
var connectionString = Environment.GetEnvironmentVariable("LOTLENS_DB");

if (args is (["run"] or ["demo", ..]) && string.IsNullOrEmpty(connectionString))
{
    Console.Error.WriteLine("LOTLENS_DB 환경 변수에 PostgreSQL 접속 문자열을 넣어 주세요.");
    return 2;
}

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

    case ["bench", var path, var mode]:
        MemoryBenchmark.Run(path, mode);
        return 0;

    default:
        Console.WriteLine("""
            사용법
              demo [마지막 날짜] [일수]       가상 데이터를 만들고 적재까지 실행한다
              generate [마지막 날짜] [일수]   가상 데이터만 만든다
              run                             inbox의 파일을 한 번 처리한다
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
