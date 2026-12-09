using System.Text.Json;

namespace ReaMD;

public sealed record NativeDocument(
    string DocumentID,
    string FileName,
    string Source,
    string BaseURL,
    string? FolderURL)
{
    public Dictionary<string, object?> ToJsonObject() => new()
    {
        ["documentID"] = DocumentID,
        ["fileName"] = FileName,
        ["source"] = Source,
        ["baseURL"] = BaseURL,
    };
}

public sealed record ReaderPreferences
{
    public string Theme { get; init; } = "system";
    public int FontSize { get; init; } = 17;
    public string LineWidth { get; init; } = "comfortable";
    public int Gutter { get; init; } = 70;
    public string FontFamily { get; init; } = "reader";
    public int SidebarWidth { get; init; } = 232;

    public static ReaderPreferences Load(string path)
    {
        try
        {
            if (!File.Exists(path)) return new ReaderPreferences();
            var preferences = JsonSerializer.Deserialize<ReaderPreferences>(File.ReadAllText(path));
            if (preferences is null) return new ReaderPreferences();
            return new ReaderPreferences
            {
                Theme = new[] { "system", "light", "dark", "sepia" }.Contains(preferences.Theme) ? preferences.Theme : "system",
                FontSize = preferences.FontSize is >= 15 and <= 24 ? preferences.FontSize : 17,
                LineWidth = preferences.LineWidth is "compact" ? "compact" : "comfortable",
                Gutter = preferences.Gutter is 32 or 70 or 120 ? preferences.Gutter : 70,
                FontFamily = new[] { "reader", "system", "sans", "serif", "rounded" }.Contains(preferences.FontFamily) ? preferences.FontFamily : "reader",
                SidebarWidth = preferences.SidebarWidth is >= 180 and <= 480 ? preferences.SidebarWidth : 232,
            };
        }
        catch (JsonException)
        {
            return new ReaderPreferences();
        }
        catch (IOException)
        {
            return new ReaderPreferences();
        }
    }

    public void Save(string path)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, JsonSerializer.Serialize(this));
    }
}
