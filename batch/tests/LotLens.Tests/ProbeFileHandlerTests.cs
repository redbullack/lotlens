using LotLens.Core;

namespace LotLens.Tests;

public sealed class ProbeFileHandlerTests : IDisposable
{
    private readonly TempFolder _temp = new();
    private readonly FakeStore _store = new();

    public void Dispose() => _temp.Dispose();

    [Theory]
    [InlineData("1|10|3|1|0.712|3.20", true)]
    [InlineData("26|10|3|1|0.712|3.20", false)]
    [InlineData("1|10|3|9|0.712|3.20", false)]
    [InlineData("1|10|3|1|abc|3.20", false)]
    [InlineData("1|10|3|1|0.712", false)]
    [InlineData("1|10|3|1|0.712|3.20|extra", false)]
    [InlineData("", false)]
    public void Row_is_validated(string line, bool expected) =>
        Assert.Equal(expected, ProbeFileHandler.TryParseRow(line, out _));

    [Fact]
    public void Rows_are_sent_in_batches()
    {
        var path = _temp.Write("a.txt", ProbeFile.Build(rows: 25));
        using var session = _store.BeginLoad(new SourceFile(path, "PROBE_TXT", 0));

        var summary = new ProbeFileHandler(batchSize: 10).Load(path, session);

        Assert.Equal(25, summary.RowCount);
        Assert.Equal([10, 10, 5], _store.Sessions[0].BatchSizes);
    }

    [Fact]
    public void Few_bad_rows_are_skipped_and_reported_with_line_number()
    {
        var path = _temp.Write("a.txt", ProbeFile.Build(rows: 200, badRows: [50]));
        using var session = _store.BeginLoad(new SourceFile(path, "PROBE_TXT", 0));

        var summary = new ProbeFileHandler().Load(path, session);

        Assert.Equal((199, 1), (summary.RowCount, summary.BadRowCount));
        Assert.Equal(53, Assert.Single(summary.Issues).LineNo);
    }

    [Fact]
    public void Too_many_bad_rows_reject_the_file() =>
        AssertRejected(IssueCodes.TooManyBadRows, ProbeFile.Build(rows: 100, badRows: [10, 20]));

    [Fact]
    public void Row_count_mismatch_rejects_the_file() =>
        AssertRejected(IssueCodes.BadFormat, ProbeFile.Build(rows: 5).Replace("#END|5", "#END|6"));

    [Fact]
    public void Missing_header_field_rejects_the_file() =>
        AssertRejected(IssueCodes.BadFormat, ProbeFile.Build(rows: 5).Replace("EQUIP=PRB-01", "EQUIP="));

    [Theory]
    [InlineData("#END|5\n", true)]
    [InlineData("#END|5", true)]
    [InlineData("1|2|3|1|0.7", false)]
    [InlineData("", false)]
    public void Completeness_is_read_from_the_last_line(string content, bool expected) =>
        Assert.Equal(expected, new ProbeFileHandler().IsComplete(_temp.Write("a.txt", content)));

    private void AssertRejected(string code, string content)
    {
        var path = _temp.Write("a.txt", content);
        using var session = _store.BeginLoad(new SourceFile(path, "PROBE_TXT", 0));
        var error = Assert.Throws<FileRejectedException>(() => new ProbeFileHandler().Load(path, session));
        Assert.Equal(code, error.Issue.Code);
    }
}
