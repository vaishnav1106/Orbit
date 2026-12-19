# Phase 5 implementation and verification

Verified on Windows on December 19, 2026. Launch with `npm run dev`.
[Media guide](media.md) covers usage, native APIs, packaging, privacy, backups
and supported formats. Phase 6 is outside this report.

## Milestones

| Scope | Local commit | Result at the checkpoint |
| --- | --- | --- |
| Baseline | 357c260 | Phase 4 saved separately after a clean build and 20 passing tests |
| 5A | 78d5a8d | Live Windows session read, metadata, capability-aware transport and source selection. Build and 22 tests passed |
| 5B | b21930d | Per-session mixer, master control, device enumeration and Windows settings fallback. Build and 23 tests passed |
| 5C | 1bd78c1 | Local playback, reference library, favorites, playlists and queue. Build and 26 tests passed |
| 5D | 4d320b1 | Local visualizer, mini player, optional shortcuts and targeted sleep timer. Build and 29 tests passed |
| 5E | 01ac970 | History, insights, optional Focus automation, Home and Ctrl+K integration. Build and 31 tests passed |
| 5F | This report and verification commit | Artwork bounds, resource cleanup, migration verification, docs, 32 passing tests and repeatable Electron smoke test |

## Verification results

- `npm run typecheck` and `npm run build` passed. Output includes the Windows
  helper, main bundle, metadata worker, sandboxed preload, renderer and
  separate lazy chunks for the library and mini player.
- `npm test` passed all 32 Node tests. Tests include mock device and power
  operations, recurrence, migration, transactional rollback, IPC checks,
  session removal, command validation, volume bounds, artwork limits, queue
  state, repeat/shuffle, shortcut conflicts, timer accuracy and history.
- `npm run test:media` passed on the built app. It runs inside an isolated
  profile with a generated silent 90-second PCM WAV, a stub picker, muted
  Electron output and no real global key registrations. It checks duplicate
  prevention, tag parsing, a real local seek, mini playback synchronization,
  restricted preload access and the history default.
- `npm audit --omit=dev` returned zero known production vulnerabilities at
  verification time. The only direct addition is music-metadata 13.6.1.
- A second, isolated desktop run used a copy of a version 1 QA profile.
  All 10 records, the import and recurrence ledgers and the focus row
  matched after migration to version 2. A later comparison showed only the
  expected notification flag change for an overdue reminder. No live profile
  was migrated for this test. The migration is additive and transactional.
- Read-only Windows checks detected multiple real media sessions, including
  a browser source, and a default speaker endpoint with an audio session.
  Repeated reads returned stable session identities. Reported playback
  capabilities differed across sources. The tests sent no external transport
  commands, master audio writes, device switches or power commands.
- Additional Electron checks covered favorite and playlist creation, mini
  controls, sleep timer start/extension/cancellation, opt-in listening time,
  automated focus playlist start and pause, Home playback state, Insights,
  and Ctrl+K local track search. All seven Music views fit horizontally at
  1024 × 640 and 460 × 380.
- The prior regression workflow passed again. It covered dashboard navigation,
  system page access, Phase 2 task import, board drag/drop, task and note undo,
  Markdown safety, export with a stub picker, save on close, paused focus
  reload, calendar, reminders, routines, habits and productivity insights.

## Short performance sample

The production UI ran in an isolated test profile on the current Windows host.
Music was visible, the mini window was closed and history was enabled.
For each state the test took six samples one second apart. Each sample sums
Electron app.getAppMetrics CPU percentages and working-set KiB across reported
processes. Working-set totals may count shared pages more than once. The
separately spawned Windows helper is excluded. These are short observations,
with no sustained-use or large-library performance guarantee.

| State | Mean CPU | Mean summed working set |
| --- | ---: | ---: |
| Paused, Music visible | 0.77% | 657.3 MiB |
| Silent WAV playing, spectrum visible | 4.59% | 637.6 MiB |

## Remaining manual checks and limits

- Confirm external commands per application, including Spotify desktop, Chrome,
  Edge, Firefox and Windows Media Player. Browser and app updates can change
  reported capabilities. A working session read does not establish write support.
- Exercise app and master volume, session mute, shared-device hot-plug,
  switching through Sound Settings and real global key conflicts only with
  user approval. Validate physical monitor removal, display scaling, Windows
  suspend and resume and timer expiration with an approved source.
- WAV playback was tested. The runtime reported probable MIME support for
  MPEG audio, FLAC and AAC and possible support for WAV, Ogg and MP4 audio.
  Validate representative MP3, compressed WAV, Ogg, FLAC, AAC and M4A files
  with real tags and artwork. File extensions and MIME hints cannot prove
  decoder compatibility. Audible fidelity was outside the silent test.
- A signed installer, overnight monitoring and very large collections were
  not tested. Test the complete packaged helper and metadata worker before
  distributing an installer. External visualization and audio capture are
  disabled. Windows controls default endpoint changes.

## File inventory

Relative to the verified Phase 4 commit. Generated caches, compiled output,
personal files and SQLite databases are excluded from version control.

### Added

- `docs/media.md`
- `docs/phase-5-report.md`
- `native/Media.cs`
- `native/Mixer.cs`
- `src/main/media/center.ts`
- `src/main/media/controls.ts`
- `src/main/media/files.ts`
- `src/main/media/history.ts`
- `src/main/media/ipc.ts`
- `src/main/media/library.ts`
- `src/main/media/local.ts`
- `src/main/media/metadata.ts`
- `src/main/media/mixer.ts`
- `src/main/media/schema.ts`
- `src/main/media/sessions.ts`
- `src/main/media/tags.ts`
- `src/renderer/src/bootstrap.tsx`
- `src/renderer/src/media/AudioMixer.tsx`
- `src/renderer/src/media/Extras.tsx`
- `src/renderer/src/media/FocusMedia.tsx`
- `src/renderer/src/media/Library.tsx`
- `src/renderer/src/media/Listening.tsx`
- `src/renderer/src/media/MiniPlayer.tsx`
- `src/renderer/src/media/MusicPage.tsx`
- `src/renderer/src/media/PlayerControls.tsx`
- `src/renderer/src/media/center.ts`
- `src/renderer/src/media/commands.ts`
- `src/renderer/src/media/history.ts`
- `src/renderer/src/media/music.css`
- `src/renderer/src/media/player.ts`
- `src/renderer/src/media/store.ts`
- `src/shared/controls.ts`
- `src/shared/history.ts`
- `src/shared/library.ts`
- `src/shared/media.ts`
- `tests/media-smoke.cjs`
- `tests/media.test.ts`

### Modified

- `.gitignore`
- `README.md`
- `build/windows.ts`
- `docs/dashboard.md`
- `docs/productivity.md`
- `docs/windows.md`
- `electron.vite.config.ts`
- `native/Audio.cs`
- `native/Host.cs`
- `package-lock.json`
- `package.json`
- `src/main/index.ts`
- `src/main/productivity/database.ts`
- `src/main/productivity/ipc.ts`
- `src/main/system/windows.ts`
- `src/preload/index.ts`
- `src/renderer/src/App.tsx`
- `src/renderer/src/dashboard/Dashboard.tsx`
- `src/renderer/src/dashboard/MediaWidget.tsx`
- `src/renderer/src/layout/AppLayout.tsx`
- `src/renderer/src/layout/CommandPalette.tsx`
- `src/renderer/src/main.tsx`
- `src/renderer/src/productivity/ActivityPages.tsx`
- `src/renderer/src/productivity/Common.tsx`
- `src/renderer/src/productivity/FocusPage.tsx`
- `src/renderer/src/styles.css`
- `src/shared/ipc.ts`
