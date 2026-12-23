using System.Text.Json;

namespace LotLens.Core;

/// <summary>설비 가동 이력(JSON). 10건 안팎의 작은 파일이라 한 번에 읽는다.</summary>
public sealed class EquipEventFileHandler : IFileHandler
{
    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);
    private static readonly HashSet<string> States = ["RUN", "IDLE", "DOWN"];

    public string FileType => "EQUIP_JSON";

    public bool CanHandle(string fileName) => fileName.EndsWith(".json", StringComparison.OrdinalIgnoreCase);

    public bool IsComplete(string path)
    {
        try
        {
            using var stream = File.OpenRead(path);
            using var _ = JsonDocument.Parse(stream);
            return true;
        }
        catch (JsonException)
        {
            return false; // 닫는 괄호까지 도착하지 않은 파일
        }
    }

    public LoadSummary Load(string path, ILoadSession session)
    {
        EventFile? file;
        try
        {
            file = JsonSerializer.Deserialize<EventFile>(File.ReadAllText(path), Options);
        }
        catch (JsonException e)
        {
            throw Reject($"JSON 값의 형식이 맞지 않습니다: {e.Path}", e);
        }

        if (file is not { Equip.Length: > 0, Events.Count: > 0 }) throw Reject("equip 또는 events 값이 없습니다.");

        var events = file.Events.Select(e => new EquipEvent(file.Equip, e.From, e.To, e.State, e.Reason)).ToList();
        if (events.Find(e => !States.Contains(e.State) || e.EndedAt <= e.StartedAt) is { } wrong)
            throw Reject($"{wrong.StartedAt:HH:mm} 이벤트의 상태나 시간이 올바르지 않습니다.");

        session.AddEvents(events);
        return new LoadSummary(events.Count, 0, []);
    }

    private static FileRejectedException Reject(string message, Exception? inner = null) =>
        new(new Issue(IssueCodes.BadFormat, message), inner);

    private sealed record EventFile(string Equip, List<EventItem> Events);
    private sealed record EventItem(string State, DateTime From, DateTime To, string? Reason);
}
