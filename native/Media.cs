#if WINRT
using System;
using System.Linq;
using System.Collections.Generic;
using System.Threading;
using Windows.Foundation;
using Windows.Media;
using Windows.Media.Control;
using Windows.Storage.Streams;
using Session = Windows.Media.Control.GlobalSystemMediaTransportControlsSession;

// All WinRT objects stay in the helper. Event handlers only invalidate cached data
// and wake up the main process. Reads and controls run on the ordered pipe.
internal sealed class Media
{
    static GlobalSystemMediaTransportControlsSessionManager manager;
    static readonly Dictionary<Session,Media> entries = new Dictionary<Session,Media>();
    readonly Session session;
    readonly string id = Guid.NewGuid().ToString("N");
    readonly string app, name, icon;
    volatile bool dirty = true;
    object metadata;

    static T Wait<T>(IAsyncOperation<T> operation)
    {
        using (var signal = new ManualResetEventSlim())
        {
            operation.Completed = (sender, status) => { try { signal.Set(); } catch (ObjectDisposedException) {} };
            if (!signal.Wait(850)) { operation.Cancel(); throw new TimeoutException(); }
            return operation.GetResults();
        }
    }

    static string Text(string value)
    {
        if (String.IsNullOrWhiteSpace(value)) return "";
        return value.Substring(0, Math.Min(value.Length, 350));
    }

    static string Cover(IRandomAccessStreamReference reference, int limit)
    {
        if (reference == null) return null;
        using (var stream = Wait(reference.OpenReadAsync()))
        {
            if (stream.Size < 12 || stream.Size > (ulong)limit) return null;
            using (var reader = new DataReader(stream))
            {
                uint size = (uint)stream.Size;
                if (Wait(reader.LoadAsync(size)) != size) return null;
                var bytes = new byte[size];
                reader.ReadBytes(bytes);
                return Convert.ToBase64String(bytes);
            }
        }
    }

    static void Changed() { Host.Try(() => { Console.Error.WriteLine("media"); return true; }); }
    void Track(Session sender, MediaPropertiesChangedEventArgs e) { dirty = true; Changed(); }
    void Playback(Session sender, PlaybackInfoChangedEventArgs e) { Changed(); }
    void Timeline(Session sender, TimelinePropertiesChangedEventArgs e) { Changed(); }

    Media(Session value)
    {
        session = value;
        app = Text(session.SourceAppUserModelId);
        var info = Host.Try(() => Windows.ApplicationModel.AppInfo.GetFromAppUserModelId(app).DisplayInfo);
        name = Text(info == null ? null : info.DisplayName);
        icon = Host.Try(() => Cover(info.GetLogo(new Size(32,32)), 8192));
        session.MediaPropertiesChanged += Track;
        session.PlaybackInfoChanged += Playback;
        session.TimelinePropertiesChanged += Timeline;
    }

    void Detach()
    {
        session.MediaPropertiesChanged -= Track;
        session.PlaybackInfoChanged -= Playback;
        session.TimelinePropertiesChanged -= Timeline;
    }

    object Properties(int limit)
    {
        var p = Wait(session.TryGetMediaPropertiesAsync());
        return new { title = Text(p.Title), artist = Text(p.Artist), album = Text(p.AlbumTitle),
            cover = Host.Try(() => Cover(p.Thumbnail, limit)) };
    }

    object Read(int count)
    {
        if (dirty || metadata == null) { dirty = false; metadata = Host.Try(() => Properties(Math.Min(164000, 900000 / count))); }
        var p = session.GetPlaybackInfo();
        var c = p.Controls;
        var t = Host.Try(() => session.GetTimelineProperties());
        var capabilities = new List<string>();
        if (c.IsPlayEnabled) capabilities.Add("play");
        if (c.IsPauseEnabled) capabilities.Add("pause");
        if (c.IsPlayPauseToggleEnabled) capabilities.Add("toggle");
        if (c.IsPreviousEnabled) capabilities.Add("previous");
        if (c.IsNextEnabled) capabilities.Add("next");
        if (c.IsStopEnabled) capabilities.Add("stop");
        if (c.IsShuffleEnabled && p.IsShuffleActive.HasValue) capabilities.Add("shuffle");
        if (c.IsRepeatEnabled && p.AutoRepeatMode.HasValue) capabilities.Add("repeat");
        if (c.IsPlaybackPositionEnabled && t != null && t.MaxSeekTime > t.MinSeekTime) capabilities.Add("seek");
        return new { id, app, name, metadata, icon, capabilities, status = p.PlaybackStatus.ToString(),
            rate = p.PlaybackRate, shuffle = p.IsShuffleActive, repeat = p.AutoRepeatMode.ToString(),
            timeline = t == null ? null : new {
                position = t.Position.TotalSeconds, start = t.StartTime.TotalSeconds, end = t.EndTime.TotalSeconds,
                min = t.MinSeekTime.TotalSeconds, max = t.MaxSeekTime.TotalSeconds,
                updated = (t.LastUpdatedTime.UtcDateTime.Ticks - 621355968000000000L) / 10000L
            }
        };
    }

    bool Control(string action, long milliseconds)
    {
        var p = session.GetPlaybackInfo();
        var c = p.Controls;
        switch (action)
        {
            case "play": return c.IsPlayEnabled && Wait(session.TryPlayAsync());
            case "pause": return c.IsPauseEnabled && Wait(session.TryPauseAsync());
            case "toggle": return c.IsPlayPauseToggleEnabled && Wait(session.TryTogglePlayPauseAsync());
            case "previous": return c.IsPreviousEnabled && Wait(session.TrySkipPreviousAsync());
            case "next": return c.IsNextEnabled && Wait(session.TrySkipNextAsync());
            case "stop": return c.IsStopEnabled && Wait(session.TryStopAsync());
            case "shuffle": return c.IsShuffleEnabled && p.IsShuffleActive.HasValue &&
                Wait(session.TryChangeShuffleActiveAsync(!p.IsShuffleActive.Value));
            case "repeat":
                if (!c.IsRepeatEnabled || !p.AutoRepeatMode.HasValue) return false;
                var mode = p.AutoRepeatMode.Value;
                return Wait(session.TryChangeAutoRepeatModeAsync(mode == MediaPlaybackAutoRepeatMode.None ?
                    MediaPlaybackAutoRepeatMode.List : mode == MediaPlaybackAutoRepeatMode.List ?
                    MediaPlaybackAutoRepeatMode.Track : MediaPlaybackAutoRepeatMode.None));
            case "seek":
                var t = session.GetTimelineProperties();
                var target = t.StartTime.Add(TimeSpan.FromMilliseconds(milliseconds));
                return c.IsPlaybackPositionEnabled && target >= t.MinSeekTime && target <= t.MaxSeekTime &&
                    Wait(session.TryChangePlaybackPositionAsync(target.Ticks));
        }
        return false;
    }

    public static object Dispatch(string[] parts)
    {
        if (manager == null)
        {
            manager = Wait(GlobalSystemMediaTransportControlsSessionManager.RequestAsync());
            manager.SessionsChanged += (s,e) => Changed();
            manager.CurrentSessionChanged += (s,e) => Changed();
        }
        var sessions = manager.GetSessions().ToArray();
        foreach (var old in entries.Keys.Except(sessions).ToArray())
        {
            Host.Try(() => { entries[old].Detach(); return true; });
            entries.Remove(old);
        }
        if (parts.Length == 4)
        {
            long ms;
            var target = entries.Values.FirstOrDefault(m => m.id == parts[1]);
            return target != null && Int64.TryParse(parts[3], out ms) && ms >= 0 && target.Control(parts[2], ms);
        }
        if (sessions.Length != entries.Count) foreach (var entry in entries.Values) entry.dirty = true;
        foreach (var session in sessions)
            if (!entries.ContainsKey(session)) Host.Try(() => entries[session] = new Media(session));
        var current = manager.GetCurrentSession();
        return entries.Values.OrderByDescending(m => m.session == current)
            .Select(m => Host.Try(() => m.Read(entries.Count))).Where(item => item != null).ToArray();
    }
}
#endif
