# Music and local media

## Playback

Open **Music** or use Ctrl+K. Home, the full player, commands and the mini
window control one selected source. Click a session to select it. The star
remembers a preferred source application for the next launch. Where one
application has multiple sessions, select the exact session you want.

Windows apps can report a subset of title, artist, album, cover, app icon,
position, duration and playback state. Support depends on the app, content,
site and Windows version. Browser tabs, Spotify desktop, Edge, Firefox and
Windows media players are candidates when they expose a Windows session.
A browser can identify a site instead of the browser. ORBIT doesn't launch
streaming apps, control tabs through the DOM, access tokens, download tracks
or call streaming APIs. No external queue or playlist data is inferred.

- **Local library** accepts MP3, WAV, OGG, FLAC, AAC and M4A files. Playback
  depends on the Electron build and the codec inside the file. The folder
  picker imports supported direct children only. There is no whole-disk scan
  or automatic folder watcher. Network shares and symlinked paths are excluded.
  Missing entries can be relinked. Removing a reference leaves the file alone.
- **Playlists** are ordered lists of unique library IDs. Use Add to playlist
  on an individual track, then reorder it with the arrow buttons in Playlists.
  Removing an entry from a playlist keeps it in the library.
- **Queue** supports Play next, append, reorder, remove and Clear. Playing a
  library or playlist row starts a queue for that view. Shuffle rearranges
  upcoming playback and preserves the current track. Turning shuffle off keeps
  the current ordering. Repeat cycles through list, track and off. The last
  queue, volume, mute and current track persist. Restore position is optional.
  Startup never starts playback.
- **Audio mixer** enumerates render endpoints and adjustable audio sessions
  per device. The device menu filters the mixer. Use **Sound settings** to
  change the Windows default output. The master control always applies to
  the default multimedia endpoint. Local playback also has its own volume.
- **Mini player** is a second sandboxed window. Drag the header to move it.
  Expand shows the main window. Closing the mini player leaves playback
  running. Size and position are constrained to an available display. The
  always-on-top option in Music preferences defaults to off.
- **Shortcuts** are off initially. Select Ctrl+Alt combinations in Preferences
  and save. A conflict leaves the action unregistered. The app releases its
  registrations on shutdown. Volume and mute apply to ORBIT's local player
  when selected, otherwise to Windows. Global controls can affect other apps.
- **Sleep timer** holds the original session ID or the local player, checks
  an absolute deadline and reconciles after system resume. It ends with the
  app. If the original source disappears, the timer never targets a substitute.
  There is no volume fade or system power operation.
- **Focus audio** in Focus is opt-in. Choose a local playlist or a preferred
  running source and enable the desired actions. The optional volume applies
  only to local playback. Automation ignores ambiguous external targets unless
  the user has explicitly selected one. Focus sessions retain their own timing.
- **History** is off initially. It counts reported playback of the selected
  source, one at a time. Pauses and long observation gaps are excluded.
  Playback duration is an estimate of observed activity, including muted
  playback. It cannot prove anyone heard it. Only local end events establish
  completion. The app stores each listening interval by start date. Daily
  totals cover the last seven local dates. Plays count playback intervals,
  including resumes. Disable collection or clear history independently.
  Recently played in the library uses the same local history.

## Platform decisions

| Area | Implementation |
| --- | --- |
| External sessions | [Windows GSMTC](https://learn.microsoft.com/en-us/uwp/api/windows.media.control.globalsystemmediatransportcontrolssession) through the existing .NET Framework helper. Session, metadata, playback and timeline events are coalesced. A 12-second reconciliation interval becomes 45 seconds when hidden. Playback progress interpolates from the source timestamp. Supported operations are checked again in the helper. |
| Audio | [IAudioSessionManager2](https://learn.microsoft.com/en-us/windows/win32/api/audiopolicy/nn-audiopolicy-iaudiosessionmanager2), IAudioSessionControl2 and [ISimpleAudioVolume](https://learn.microsoft.com/en-us/windows/win32/api/audioclient/nn-audioclient-isimpleaudiovolume) control each session separately, including system sounds where available. The visible mixer refreshes every three seconds. Sliders coalesce requests for 150 ms. Master audio reuses Phase 3. |
| Devices | [IMMDeviceEnumerator](https://learn.microsoft.com/en-us/windows/win32/api/mmdeviceapi/nn-mmdeviceapi-immdeviceenumerator) and IPropertyStore supply default endpoint, device name and form factor. Undocumented PolicyConfig COM interfaces pose compatibility risks. A fixed ms-settings:sound link leaves the actual change to Windows. |
| Player and analysis | One HTMLAudioElement receives byte-range responses from an [Electron protocol handler](https://www.electronjs.org/docs/latest/api/protocol). [Web Audio AnalyserNode](https://developer.mozilla.org/en-US/docs/Web/API/AnalyserNode) supplies spectrum, waveform and minimal views. Visualization is off initially, stops drawing when hidden and respects reduced motion. External sessions use static artwork. Loopback would risk including unrelated applications, so there is no system or microphone capture. |
| Desktop features | [Electron globalShortcut](https://www.electronjs.org/docs/latest/api/global-shortcut), BrowserWindow, screen and powerMonitor handle shortcuts, the mini player and resume. Media feedback stays in the app to avoid exposing titles through desktop alerts. Existing productivity notifications are unchanged. |
| Metadata | [music-metadata](https://github.com/Borewit/music-metadata) 13.6.1 is MIT-licensed, published 2026-12-16, compatible with Node 20+ and requires no extra native runtime. A disposable worker parses tags serially, with a timeout and filename fallback. Keep the production dependencies and out/main/metadata.js alongside the app. |

## Security and storage

The main process validates the exact window, frame, URL, argument count and
request schema. Only main opens pickers and resolves approved local IDs.
Every stream rechecks file type, path and regular-file status. The mini
window has two bridge methods for snapshots and a limited control list.
No window receives a shell, database or filesystem API. Artwork accepts
bounded PNG and JPEG files, with a maximum of eight million pixels, up to
524288 bytes locally and a smaller shared budget on Windows. A 16-entry
memory cache avoids storing artwork in SQLite. Activity never leaves ORBIT.

The production UI lazy-loads the library and renders up to 16 visible or
nearby rows at once. The library index is currently loaded into memory for
search and sorting. Very large collections still cost memory and initial
import time. Every native request uses the existing hash-checked helper.
No additional system-wide software, driver or registry setting is required.

## Backup and restore

The Phase 4 format remains a local SQLite database in Electron userData.
Version 2 adds media_tracks, media_playlists, media_state and listening in
the same transaction as the schema version change. Existing productivity
tables are retained. The upgrade adds tables and indexes without dropping
or rewriting existing records. A failure rolls back the transaction.

1. Close ORBIT fully. Keep an offline copy of productivity.sqlite and any
   adjacent -wal and -shm files together. These contain unencrypted local
   paths, preferences, playlists, task data, notes and any saved activity.
2. Back up original audio files separately. They are never copied into SQLite.
3. To restore, close ORBIT, preserve the current set separately, then restore
   one matching database set into the same userData directory. Never mix
   sidecars from two snapshots. Only restore a trusted backup. Use a build
   supporting that schema version. Versions 1–3 migrate to schema 4 when opened in Phase 7.
4. Check tasks and playlists and use Relink on missing audio. Review restored
   shortcuts, [automation triggers and history preferences](assistant.md).
   Use a matching earlier backup to downgrade. Phase 6 cannot open version 4.

Version 4 adds [personalization](personalization.md), device preferences and
recent notification history. A configuration JSON covers preferences only.
Keep the database backup separate from any files you share.

Version 3 adds assistant settings, approved locations, logs, workflows and
optional chat messages. Keep the database private. Exclude
`assistant-credential.bin` and its temporary file from all backups. Re-enter
credentials in Settings if needed after a restore.

See the [Phase 5 verification report](phase-5-report.md) for the tested scope.
