using System.Globalization;
using System.Text;
using System.Text.Json;

namespace LotLens.Batch;

/// <summary>
/// 가상 검사 데이터를 만든다. 시드가 고정되어 있어 같은 날짜로 실행하면 같은 파일이 나온다.
/// 마지막 8일 동안 PRB-04 설비에서 접촉 불량이 늘어나는 상황을 심어 두었다.
/// </summary>
public sealed class SampleGenerator(string dataRoot, DateOnly lastDay, int days)
{
    private const string FaultyEquip = "PRB-04";
    private const int FaultDays = 8;
    private const int MinDays = 14; // 문제 파일을 섞으려면 로트가 충분히 있어야 한다.
    private static readonly (string Code, double Radius, double FailRate)[] Products =
        [("NX-128", 14, 0.045), ("NX-512", 25, 0.075), ("PW-30", 50.5, 0.028)];

    private readonly Random _random = new(20261101);
    private readonly string _inbox = Directory.CreateDirectory(Path.Combine(dataRoot, "inbox")).FullName;
    private readonly string _late = Directory.CreateDirectory(Path.Combine(dataRoot, "late")).FullName;
    private int _lotSequence;

    public void Run()
    {
        if (days < MinDays) throw new ArgumentException($"일수는 {MinDays} 이상이어야 합니다.");
        for (var i = 0; i < days; i++)
        {
            var day = lastDay.AddDays(i - days + 1);
            for (var n = 0; n < 3; n++) WriteLot(day, 0);
            if (i % 2 == 0) WriteLot(day, 1);
            if (i % 5 == 4) WriteLot(day, 2);
            for (var equip = 1; equip <= 6; equip++) WriteEvents(day, $"PRB-0{equip}");
        }
        AddProblemFiles();
    }

    /// <summary>늦게 도착한 파일을 inbox에 넣는다. 첫 실행에서 대기 상태가 된 파일이 이때 완성된다.</summary>
    public void DeliverLateFiles()
    {
        foreach (var path in Directory.GetFiles(_late))
            File.Move(path, Path.Combine(_inbox, Path.GetFileName(path)), overwrite: true);
    }

    private void WriteLot(DateOnly day, int productIndex)
    {
        var (product, radius, failRate) = Products[productIndex];
        // 큰 제품은 정해진 설비에서만, 나머지는 여섯 설비를 돌아가며 검사한다.
        var sequence = _lotSequence++;
        var equip = productIndex == 2 ? "PRB-06" : $"PRB-0{sequence % 6 + 1}";
        var testedAt = day.ToDateTime(new TimeOnly(1 + sequence % 5 * 4, _random.Next(60)));
        var isFaulty = equip == FaultyEquip && day > lastDay.AddDays(-FaultDays);
        var lotNo = $"LX{day:yyMMdd}{sequence % 100:00}";
        var lotFailRate = failRate * (0.75 + _random.NextDouble() * 0.5);

        using var writer = new StreamWriter(Path.Combine(_inbox, $"{day:yyyyMMdd}_{lotNo}.txt"), false, new UTF8Encoding(false));
        writer.NewLine = "\n";
        writer.WriteLine(Core.ProbeFileHandler.Magic);
        writer.WriteLine($"#LOT={lotNo}|PRODUCT={product}|EQUIP={equip}|TESTED={testedAt:yyyy-MM-ddTHH:mm:ss}");
        writer.WriteLine("W|X|Y|BIN|VTH|IDDQ");

        var count = 0;
        var size = (int)Math.Floor(radius);
        for (var wafer = 1; wafer <= 25; wafer++)
        {
            // 다섯 장에 한 장꼴로 한곳에 뭉친 불량을 넣는다.
            var hasCluster = _random.Next(5) == 0;
            var (clusterX, clusterY) = ((_random.NextDouble() - 0.5) * radius, (_random.NextDouble() - 0.5) * radius);
            for (var y = -size; y <= size; y++)
            for (var x = -size; x <= size; x++)
            {
                var distance = Math.Sqrt(x * x + y * y) / radius;
                if (distance > 1) continue;
                var bin = PickBin(lotFailRate, distance, x + size, isFaulty,
                    hasCluster && Math.Sqrt(Math.Pow(x - clusterX, 2) + Math.Pow(y - clusterY, 2)) < radius * 0.16);
                var vth = 0.70 + (_random.NextDouble() - 0.5) * 0.06 + (bin == 3 ? 0.15 : 0);
                var iddq = 3 + _random.NextDouble() * 2 + (bin == 2 ? 40 : 0);
                writer.WriteLine(string.Create(CultureInfo.InvariantCulture,
                    $"{wafer}|{x + size}|{y + size}|{bin}|{vth:F3}|{iddq:F2}"));
                count++;
            }
        }
        writer.WriteLine($"#END|{count}");
    }

    private int PickBin(double failRate, double distance, int column, bool isFaulty, bool inCluster)
    {
        // 프로브 핀 일부가 닿지 않는 상황: 일정한 간격의 열에서만 접촉 불량이 난다.
        if (isFaulty && column % 7 is 3 && _random.NextDouble() < 0.62) return 5;
        if (inCluster && _random.NextDouble() < 0.7) return 4;
        var edge = distance > 0.88 ? 2.4 : 0.75;
        if (_random.NextDouble() >= failRate * edge) return 1;
        return _random.NextDouble() switch { < 0.38 => 2, < 0.66 => 3, < 0.9 => 4, _ => 5 };
    }

    private void WriteEvents(DateOnly day, string equip)
    {
        var events = new List<object>();
        var cursor = day.ToDateTime(TimeOnly.MinValue);
        var end = cursor.AddDays(1);
        var isFaulty = equip == FaultyEquip && day > lastDay.AddDays(-FaultDays);
        while (cursor < end)
        {
            var roll = _random.NextDouble();
            var state = roll < (isFaulty ? 0.22 : 0.05) ? "DOWN" : roll < 0.35 ? "IDLE" : "RUN";
            var minutes = state switch { "RUN" => _random.Next(120, 300), "IDLE" => _random.Next(20, 60), _ => _random.Next(30, 110) };
            var next = cursor.AddMinutes(minutes);
            if (next > end) next = end;
            events.Add(new { state, from = cursor, to = next, reason = state == "DOWN" ? "점검" : null });
            cursor = next;
        }
        File.WriteAllText(Path.Combine(_inbox, $"{day:yyyyMMdd}_{equip}.json"),
            JsonSerializer.Serialize(new { equip, events }, new JsonSerializerOptions { WriteIndented = true }));
    }

    /// <summary>실제 운영에서 만나는 문제 파일을 섞는다.</summary>
    private void AddProblemFiles()
    {
        var lots = Directory.GetFiles(_inbox, "*.txt").Order(StringComparer.Ordinal).ToArray();
        var small = lots.Where(path => new FileInfo(path).Length < 1_000_000).ToArray();

        // 1) 아직 쓰이는 중인 파일 8개. 온전한 파일은 late 폴더에 두어 나중에 도착하게 한다.
        foreach (var path in small.Where((_, i) => i % 9 == 4).Take(8))
        {
            File.Copy(path, Path.Combine(_late, Path.GetFileName(path)), overwrite: true);
            Truncate(path);
        }
        // 2) 끝까지 도착하지 않는 파일 2개
        Truncate(small[^2]);
        Truncate(small[^9]);
        // 3) 이름만 다른 같은 파일 3개
        foreach (var index in new[] { 2, 11, 20 })
            File.Copy(small[index], Path.Combine(_inbox, $"{Path.GetFileNameWithoutExtension(small[index])}_resend.txt"), overwrite: true);
        // 4) 일부 행이 깨진 파일 2개, 대부분 깨진 파일 1개
        BreakRows(small[7], every: 900);
        BreakRows(small[16], every: 1500);
        BreakRows(small[25], every: 20);
        // 5) 기준정보에 없는 설비
        File.WriteAllText(small[34], File.ReadAllText(small[34]).Replace("EQUIP=PRB-0", "EQUIP=PRB-9"));
    }

    private static void Truncate(string path)
    {
        using var stream = File.OpenWrite(path);
        stream.SetLength(stream.Length * 2 / 3);
    }

    private static void BreakRows(string path, int every)
    {
        var lines = File.ReadAllLines(path);
        for (var i = 3 + every; i < lines.Length - 1; i += every) lines[i] = lines[i].Replace('|', ',');
        File.WriteAllText(path, string.Join('\n', lines) + "\n");
    }
}
