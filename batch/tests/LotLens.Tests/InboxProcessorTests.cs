using LotLens.Core;

namespace LotLens.Tests;

public sealed class InboxProcessorTests : IDisposable
{
    private readonly TempFolder _temp = new();
    private readonly FakeStore _store = new();
    private readonly FakeNotifier _notifier = new();

    public void Dispose() => _temp.Dispose();

    private Dictionary<FileOutcome, int> Run() =>
        new InboxProcessor(_temp.Path, _store, _notifier, [new ProbeFileHandler(), new EquipEventFileHandler()]).Run();

    [Fact]
    public void Complete_file_is_loaded_and_archived()
    {
        _temp.Write("inbox/a.txt", ProbeFile.Build(rows: 5));

        Assert.Equal(1, Run()[FileOutcome.Loaded]);
        Assert.True(_store.Sessions[0].Committed);
        Assert.True(File.Exists(_temp.At("archive/a.txt")));
        Assert.Empty(_notifier.Sent);
    }

    [Fact]
    public void Incomplete_file_waits_without_notification_and_loads_when_it_arrives()
    {
        _temp.Write("inbox/a.txt", ProbeFile.Build(rows: 5)[..80]);
        Assert.Equal(1, Run()[FileOutcome.Waiting]);
        Assert.True(File.Exists(_temp.At("inbox/a.txt")));

        _temp.Write("inbox/a.txt", ProbeFile.Build(rows: 5));
        Assert.Equal(1, Run()[FileOutcome.Loaded]);
        Assert.Empty(_notifier.Sent);
    }

    [Fact]
    public void Incomplete_file_becomes_an_error_on_the_third_attempt()
    {
        _temp.Write("inbox/a.txt", ProbeFile.Build(rows: 5)[..80]);
        Run();
        Run();
        Assert.Empty(_notifier.Sent);

        Assert.Equal(1, Run()[FileOutcome.Rejected]);
        Assert.Equal(IssueCodes.IncompleteTimeout, Assert.Single(_notifier.Sent).Code);
        Assert.True(File.Exists(_temp.At("error/a.txt")));
    }

    [Fact]
    public void Same_content_is_loaded_only_once()
    {
        _temp.Write("inbox/a.txt", ProbeFile.Build(rows: 5));
        _temp.Write("inbox/b.txt", ProbeFile.Build(rows: 5));

        var counts = Run();

        Assert.Equal((1, 1), (counts[FileOutcome.Loaded], counts[FileOutcome.Duplicate]));
        Assert.Empty(_notifier.Sent);
    }

    [Fact]
    public void Rejected_file_is_rolled_back_and_does_not_stop_the_next_file()
    {
        _temp.Write("inbox/a.txt", ProbeFile.Build(rows: 100, badRows: [1, 2, 3]));
        _temp.Write("inbox/b.txt", ProbeFile.Build(rows: 5));

        var counts = Run();

        Assert.Equal((1, 1), (counts[FileOutcome.Rejected], counts[FileOutcome.Loaded]));
        Assert.False(_store.Sessions[0].Committed);
        Assert.Single(_notifier.Sent);
    }

    [Fact]
    public void Unknown_extension_is_rejected()
    {
        _temp.Write("inbox/a.csv", "1,2,3");
        Assert.Equal(1, Run()[FileOutcome.Rejected]);
        Assert.Equal(IssueCodes.BadFormat, Assert.Single(_notifier.Sent).Code);
    }

    [Theory]
    [InlineData("""{"equip":"PRB-01","events":[{"state":"RUN","from":"2026-12-01T00:00:00","to":"2026-12-01T02:00:00"}]}""", FileOutcome.Loaded)]
    [InlineData("""{"equip":"PRB-01","events":[{"state":"RUN","from":"2026-12-01T02:00:00","to":"2026-12-01T00:00:00"}]}""", FileOutcome.Rejected)]
    [InlineData("""{"equip":"PRB-01","events":[]}""", FileOutcome.Rejected)]
    [InlineData("""{"equip":"PRB-01","events":[{"sta""", FileOutcome.Waiting)]
    public void Equipment_json_is_checked(string json, FileOutcome expected)
    {
        _temp.Write("inbox/e.json", json);
        Assert.Equal(1, Run()[expected]);
    }
}
