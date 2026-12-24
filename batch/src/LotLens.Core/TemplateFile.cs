using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace LotLens.Core;

/// <summary>고정된 원본 파일에서 날짜와 로트 번호만 바꾼 새 파일을 만든다. 검사 값은 그대로 둔다.</summary>
public static class TemplateFile
{
    /// <summary>같은 날짜에는 항상 같은 로트 번호가 나온다. 그래서 두 번 실행해도 중복으로 걸러진다.</summary>
    public static string LotNo(DateOnly day, int sequence) =>
        string.Create(CultureInfo.InvariantCulture, $"LX{day:yyMMdd}{sequence:00}");

    /// <summary>검사 결과(TXT) 헤더의 제품 코드. 없으면 null이다.</summary>
    public static string? ReadProduct(string path) =>
        File.ReadLines(path).ElementAtOrDefault(1)?.Split('|')
            .FirstOrDefault(part => part.StartsWith("PRODUCT=", StringComparison.Ordinal))?["PRODUCT=".Length..];

    /// <summary>원본을 전부 쓰지 않고 날마다 시작 위치를 옮겨 고른다. 날짜가 같으면 결과도 같다.</summary>
    public static IReadOnlyList<T> PickForDay<T>(IReadOnlyList<T> templates, DateOnly day, int count)
    {
        var step = templates.Count % 3 == 0 ? 1 : 3; // 3의 배수일 때 3칸씩 옮기면 고르지 못하는 원본이 생긴다.
        return Enumerable.Range(0, Math.Min(count, templates.Count))
            .Select(i => templates[(day.DayNumber * step + i) % templates.Count])
            .ToList();
    }

    /// <summary>검사 결과(TXT)의 두 번째 줄에 있는 LOT과 TESTED의 날짜를 바꾼다.</summary>
    public static void WriteProbe(string source, string target, DateOnly day, string lotNo)
    {
        using var reader = new StreamReader(source);
        using var writer = new StreamWriter(target) { NewLine = "\n" };
        for (var lineNo = 1; reader.ReadLine() is { } line; lineNo++)
            writer.WriteLine(lineNo == 2 ? RewriteHeader(line, day, lotNo) : line);
    }

    /// <summary>가동 이력(JSON)의 모든 시각을 첫 이벤트가 그날 시작하도록 옮긴다.</summary>
    public static void WriteEvents(string source, string target, DateOnly day)
    {
        var root = JsonNode.Parse(File.ReadAllText(source))!;
        var events = root["events"]!.AsArray();
        if (events.Count > 0)
        {
            var firstDay = events[0]!["from"]!.GetValue<DateTime>().Date;
            var shift = day.ToDateTime(TimeOnly.MinValue) - firstDay;
            foreach (var item in events)
            {
                item!["from"] = item["from"]!.GetValue<DateTime>() + shift;
                item["to"] = item["to"]!.GetValue<DateTime>() + shift;
            }
        }
        File.WriteAllText(target, root.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
    }

    private static string RewriteHeader(string header, DateOnly day, string lotNo) =>
        string.Join('|', header.Split('|').Select(part =>
        {
            if (part.StartsWith("#LOT=", StringComparison.Ordinal)) return $"#LOT={lotNo}";
            // TESTED=2026-12-01T08:30:00 에서 시각은 남기고 날짜만 바꾼다.
            if (part.StartsWith("TESTED=", StringComparison.Ordinal) && part.LastIndexOf('T') is > 0 and var time)
                return string.Create(CultureInfo.InvariantCulture, $"TESTED={day:yyyy-MM-dd}{part[time..]}");
            return part;
        }));
}
