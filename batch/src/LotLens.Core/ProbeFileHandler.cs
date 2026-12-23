using System.Globalization;
using System.Text;

namespace LotLens.Core;

/// <summary>
/// 프로브 검사 결과(TXT). 한 파일이 20만 행을 넘을 수 있어 한 줄씩 읽고 묶음 단위로 넘긴다.
/// </summary>
public sealed class ProbeFileHandler(int batchSize = 10_000) : IFileHandler
{
    public const string Magic = "#LOTLENS-PROBE|1";
    private const double MaxBadRowRatio = 0.01;
    private const int MaxRecordedBadRows = 20;

    public string FileType => "PROBE_TXT";

    public bool CanHandle(string fileName) => fileName.EndsWith(".txt", StringComparison.OrdinalIgnoreCase);

    public bool IsComplete(string path)
    {
        using var stream = File.OpenRead(path);
        stream.Seek(-Math.Min(64, stream.Length), SeekOrigin.End);
        using var reader = new StreamReader(stream, Encoding.ASCII);
        var tail = reader.ReadToEnd().TrimEnd();
        var lastLine = tail[(tail.LastIndexOf('\n') + 1)..];
        return lastLine.StartsWith("#END|", StringComparison.Ordinal);
    }

    public LoadSummary Load(string path, ILoadSession session)
    {
        using var reader = new StreamReader(path);
        session.AddLot(ReadHeader(reader));

        var batch = new List<DieRow>(batchSize);
        var issues = new List<Issue>();
        int lineNo = 3, good = 0, bad = 0;

        while (reader.ReadLine() is { } line)
        {
            lineNo++;
            if (line.StartsWith("#END|", StringComparison.Ordinal))
            {
                VerifyRowCount(line, good + bad);
                break;
            }

            if (!TryParseRow(line, out var row))
            {
                bad++;
                if (issues.Count < MaxRecordedBadRows)
                    issues.Add(new Issue(IssueCodes.BadRow, $"행을 읽을 수 없습니다: {Shorten(line)}", lineNo));
                continue;
            }

            good++;
            batch.Add(row);
            if (batch.Count == batchSize)
            {
                session.AddDies(batch);
                batch.Clear();
            }
        }

        if (bad > (good + bad) * MaxBadRowRatio)
            throw new FileRejectedException(new Issue(IssueCodes.TooManyBadRows,
                $"{good + bad:N0}행 중 {bad:N0}행이 잘못되었습니다."));

        if (batch.Count > 0) session.AddDies(batch);
        return new LoadSummary(good, bad, issues);
    }

    private static LotHeader ReadHeader(StreamReader reader)
    {
        if (reader.ReadLine() != Magic) throw BadFormat("첫 줄이 프로브 검사 파일의 식별자가 아닙니다.");

        var fields = (reader.ReadLine() ?? "").TrimStart('#')
            .Split('|')
            .Select(part => part.Split('=', 2))
            .Where(pair => pair.Length == 2)
            .GroupBy(pair => pair[0])
            .ToDictionary(group => group.Key, group => group.First()[1]);
        reader.ReadLine(); // 열 이름

        string Required(string key) =>
            fields.GetValueOrDefault(key) is { Length: > 0 } value ? value : throw BadFormat($"헤더에 {key} 값이 없습니다.");

        if (!DateTime.TryParseExact(Required("TESTED"), "yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var testedAt))
            throw BadFormat("TESTED 값이 날짜 형식이 아닙니다.");

        return new LotHeader(Required("LOT"), Required("PRODUCT"), Required("EQUIP"), testedAt);
    }

    /// <summary>한 행을 문자열 배열로 자르지 않고 읽어 행마다 생기는 임시 객체를 없앤다.</summary>
    public static bool TryParseRow(ReadOnlySpan<char> line, out DieRow row)
    {
        row = default;
        Span<Range> parts = stackalloc Range[7];
        if (line.Split(parts, '|') != 6) return false;

        var culture = CultureInfo.InvariantCulture;
        const NumberStyles integer = NumberStyles.AllowLeadingSign;
        const NumberStyles number = NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint;

        if (!int.TryParse(line[parts[0]], integer, culture, out var wafer) || wafer is < 1 or > 25) return false;
        if (!int.TryParse(line[parts[1]], integer, culture, out var x) || x is < 0 or > 999) return false;
        if (!int.TryParse(line[parts[2]], integer, culture, out var y) || y is < 0 or > 999) return false;
        if (!int.TryParse(line[parts[3]], integer, culture, out var bin) || bin is < 1 or > 5) return false;
        if (!decimal.TryParse(line[parts[4]], number, culture, out var vth) || Math.Abs(vth) >= 1_000) return false;
        if (!decimal.TryParse(line[parts[5]], number, culture, out var iddq) || Math.Abs(iddq) >= 1_000_000) return false;

        row = new DieRow(wafer, x, y, bin, vth, iddq);
        return true;
    }

    private static void VerifyRowCount(string endLine, int actual)
    {
        if (!int.TryParse(endLine.AsSpan(5), out var expected) || expected != actual)
            throw BadFormat($"마지막 줄의 건수({endLine[5..]})와 실제 행 수({actual})가 다릅니다.");
    }

    private static FileRejectedException BadFormat(string message) => new(new Issue(IssueCodes.BadFormat, message));

    private static string Shorten(string line) => line.Length <= 60 ? line : line[..60] + "…";
}
