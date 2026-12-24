using System.Text.Json;
using LotLens.Core;

namespace LotLens.Tests;

public class TemplateFileTests
{
    private static readonly DateOnly Day = new(2027, 1, 5);

    [Fact]
    public void 검사_결과는_날짜와_로트_번호만_바뀐다()
    {
        using var temp = new TempFolder();
        var source = temp.Write("lot-01.txt", ProbeFile.Build(3));
        var target = temp.At("out.txt");

        TemplateFile.WriteProbe(source, target, Day, TemplateFile.LotNo(Day, 7));

        var expected = ProbeFile.Build(3).Replace("LOT=LX1|", "LOT=LX27010507|").Replace("2026-12-01T", "2027-01-05T");
        Assert.Equal(expected, File.ReadAllText(target));
    }

    [Fact]
    public void 가동_이력은_간격을_유지한_채_옮겨진다()
    {
        using var temp = new TempFolder();
        var source = temp.Write("PRB-01.json", """
            {"equip":"PRB-01","events":[
              {"state":"RUN","from":"2026-12-01T00:00:00","to":"2026-12-01T22:30:00","reason":null},
              {"state":"DOWN","from":"2026-12-01T22:30:00","to":"2026-12-02T00:00:00","reason":"점검"}]}
            """);
        var target = temp.At("out.json");

        TemplateFile.WriteEvents(source, target, Day);

        using var json = JsonDocument.Parse(File.ReadAllText(target));
        var last = json.RootElement.GetProperty("events")[1];
        Assert.Equal(new DateTime(2027, 1, 5, 22, 30, 0), last.GetProperty("from").GetDateTime());
        Assert.Equal(new DateTime(2027, 1, 6), last.GetProperty("to").GetDateTime());
        Assert.Equal("점검", last.GetProperty("reason").GetString());
    }

    [Fact]
    public void 같은_날_다시_만든_파일은_중복으로_걸러진다()
    {
        using var temp = new TempFolder();
        var source = temp.Write("lot-01.txt", ProbeFile.Build(3));
        var processor = new InboxProcessor(temp.Path, new FakeStore(), new FakeNotifier(), [new ProbeFileHandler()]);
        Directory.CreateDirectory(temp.At("inbox"));

        FileOutcome RunFor(DateOnly day)
        {
            TemplateFile.WriteProbe(source, temp.At("inbox/a.txt"), day, TemplateFile.LotNo(day, 1));
            return processor.Run().Single(pair => pair.Value == 1).Key;
        }

        Assert.Equal(FileOutcome.Loaded, RunFor(Day));
        Assert.Equal(FileOutcome.Duplicate, RunFor(Day));
        Assert.Equal(FileOutcome.Loaded, RunFor(Day.AddDays(1)));
    }

    [Theory]
    [InlineData(6)]
    [InlineData(7)]
    public void 하루에_하나씩_골라도_모든_원본이_돌아가며_쓰인다(int count)
    {
        var templates = Enumerable.Range(1, count).ToList();
        var picks = Enumerable.Range(0, count).SelectMany(i => TemplateFile.PickForDay(templates, Day.AddDays(i), 1));
        Assert.Equal(count, picks.Distinct().Count());
    }

    [Fact]
    public void 헤더에서_제품_코드를_읽는다()
    {
        using var temp = new TempFolder();
        Assert.Equal("NX-128", TemplateFile.ReadProduct(temp.Write("a.txt", ProbeFile.Build(1))));
        Assert.Null(TemplateFile.ReadProduct(temp.Write("b.txt", "빈 파일")));
    }

    [Fact]
    public void 원본은_날마다_다르게_고르되_하루_안에서는_겹치지_않는다()
    {
        var templates = Enumerable.Range(1, 8).ToList();
        var picks = Enumerable.Range(0, 8).Select(i => TemplateFile.PickForDay(templates, Day.AddDays(i), 4)).ToList();

        Assert.All(picks, pick => Assert.Equal(4, pick.Distinct().Count()));
        Assert.NotEqual(picks[0], picks[1]);
        Assert.Equal(8, picks.SelectMany(pick => pick).Distinct().Count());
    }
}
