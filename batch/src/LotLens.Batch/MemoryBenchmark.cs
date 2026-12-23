using System.Diagnostics;
using LotLens.Core;

namespace LotLens.Batch;

/// <summary>
/// 같은 파일을 두 방식으로 읽어 메모리를 비교한다. DB는 쓰지 않는다.
/// 측정값이 섞이지 않도록 방식마다 프로세스를 새로 실행한다.
/// </summary>
public static class MemoryBenchmark
{
    public static void Run(string path, string mode)
    {
        var clock = Stopwatch.StartNew();
        var rows = mode switch
        {
            "stream" => ReadByLine(path),
            "readall" => ReadWholeFile(path),
            _ => throw new ArgumentException("mode는 stream 또는 readall이어야 합니다.")
        };
        clock.Stop();

        using var process = Process.GetCurrentProcess();
        Console.WriteLine($"{mode,-8} rows={rows:N0} time={clock.ElapsedMilliseconds:N0}ms " +
                          $"peak={process.PeakWorkingSet64 / 1048576.0:F0}MB " +
                          $"allocated={GC.GetTotalAllocatedBytes() / 1048576.0:F0}MB");
    }

    private static int ReadByLine(string path)
    {
        var session = new CountingSession();
        return new ProbeFileHandler().Load(path, session).RowCount;
    }

    /// <summary>비교 대상. 파일 전체와 모든 행을 메모리에 올린다.</summary>
    private static int ReadWholeFile(string path)
    {
        var rows = new List<DieRow>();
        foreach (var line in File.ReadAllLines(path).Skip(3))
        {
            var parts = line.Split('|');
            if (parts.Length != 6) continue;
            rows.Add(new DieRow(int.Parse(parts[0]), int.Parse(parts[1]), int.Parse(parts[2]), int.Parse(parts[3]),
                decimal.Parse(parts[4]), decimal.Parse(parts[5])));
        }
        return rows.Count;
    }

    private sealed class CountingSession : ILoadSession
    {
        public void AddLot(LotHeader lot) { }
        public void AddDies(IReadOnlyList<DieRow> rows) { }
        public void AddEvents(IReadOnlyList<EquipEvent> events) { }
        public void Commit(LoadSummary summary, TimeSpan elapsed) { }
        public void Dispose() { }
    }
}
