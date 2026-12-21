# ORBIT Control Center

ORBIT is a Windows desktop productivity dashboard built with Electron, React,
TypeScript, Vite, Tailwind CSS, Zustand and Lucide React.

**2.0.0-alpha.3 · private Android and Windows alpha**. Public distribution requires owner authorization and a project license. The Windows x64 installer and portable build are unsigned. The personal Android APK targets 64-bit ARM phones on Android 10 or newer. Keep these files private.

![Home clock at sunrise in a test profile](docs/images/clock.png)

## Monitoring in 2.0.0-alpha.3

Go to **System** to inspect the Windows host. Open **Settings → System** to choose a sampling mode, enable recording and adjust privacy. Use **Home → System monitor** on an authorized phone. The Windows agent, history recording, phone sharing and process visibility all require opt-in. The iOS project is present for Mac validation.

See [monitoring, privacy and exports](docs/monitoring.md), [mobile setup](docs/mobile/monitoring.md) and the [hardware verification matrix](docs/monitoring-verification.md).

## Install and connect

1. Back up existing data. Compare the file hash with a trusted copy of `release/SHA256SUMS.txt` using `Get-FileHash -Algorithm SHA256 .\release\ORBIT-Setup-2.0.0-alpha.3-x64.exe`. An adjacent checksum alone cannot establish who built the download.
2. Run `release\ORBIT-Setup-2.0.0-alpha.3-x64.exe` for per-user setup. Choose your folder, complete setup and open **ORBIT Control Center** from Start. Alternatively, launch `release\ORBIT-Portable-2.0.0-alpha.3-x64.exe` directly. Both include Electron and SQLite. Neither requires a separate Node installation. If Windows blocks an unsigned file, keep protections enabled.
3. Use **Settings → Backup and restore** for private snapshots and **Settings → About** for manual release checks. Windows user data lives under `%APPDATA%\ORBIT Control Center`. Portable stores a separate profile in the `Portable` subdirectory on that computer. Startup at sign-in is opt-in for installed copies.
4. For ORBIT Mobile, install the personal APK and follow [the Android installation and pairing guide](docs/mobile/testing.md). Use the same APK on both phones, pairing each one separately.

### Optional web workspace

1. Host the contents of `release/ORBIT-Web-2.0.0-alpha.3.zip` on a trusted, dedicated HTTPS origin. Open that site on Android, iOS, Windows, Linux or macOS with a compatible current browser. Follow [install and pairing instructions](docs/user-guide.md). No site or app store listing has been published.
2. Open **Devices → Quick share** on desktop and **Devices** on the web workspace, exchange an invitation and reply, then compare codes. Status, approved task and focus changes, media controls and small files are supported. Each workspace keeps its own records.

<img src="docs/images/mobile.png" alt="ORBIT web Home in a phone-sized browser test" width="270">

## ORBIT Connect 2.0 · Android personal alpha

**Devices → Connected Devices** manages an optional Windows connection agent. It starts disabled. Select a trusted local adapter or an existing private network. Scan the temporary invitation with ORBIT Mobile, compare codes and grant only the permissions you need. Use Home and Media for remote control or leave the older phone in landscape Panel. Cloud access is outside this build. Quick share is a separate web workflow.

See [mobile architecture and Phase 9 audit](docs/mobile/architecture.md), [Android builds and signing](docs/mobile/setup.md), [network setup, Panel and the phone checklist](docs/mobile/testing.md) and [Android permissions and security](docs/mobile/security.md). For a desktop-only loopback test see [the development client](docs/connect/testing.md).

Read the [architecture decisions](docs/connect/architecture.md), [protocol and permissions](docs/connect/protocol.md), [threat model](docs/connect/threat-model.md), [platform roadmap](docs/connect/roadmap.md) and [verification notes](docs/connect/verification.md).

## Requirements and limits

Windows x64 testing used build 10.0.26300. Clean-machine installation, upgrade, rollback and physical phone compatibility still need verification. Native controls depend on Windows interfaces, installed language packs and hardware support. The web build needs HTTPS, IndexedDB, Web Locks and WebAssembly. Direct pairing also needs WebRTC and a local network that permits peers. Browser features differ. Native iOS, Linux and macOS packages are unavailable.

The desktop main process owns SQLite, secrets, validated IPC and the hash-checked C# helper. A sandboxed React renderer uses a narrow preload bridge. Web storage is independent. See the [developer guide](docs/developer-guide.md), [privacy statement](docs/privacy.md), [security policy](SECURITY.md), [troubleshooting](docs/troubleshooting.md), [release checklist](docs/release-checklist.md), [candidate report](docs/phase-8-report.md) and [notices](THIRD_PARTY_NOTICES.md).

## Run locally

Use Node.js 22.12 or newer with npm. On a fresh checkout, run `npm ci` once in the
project root. Then launch the app with the following command.

```powershell
npm run dev
```

The first launch downloads the matching Electron runtime if needed. By default, closing the window ends the session. If you enable close to tray,
use **Quit ORBIT** from the tray menu to exit. All assets used by the dashboard are bundled locally.

On Windows, the existing .NET Framework 4.x compiler builds the small native
helper from the C# sources in `native/`. No SDK download, administrator access or
PowerShell polling is required. Without the compiler, supported Node.js readings
remain available and device controls report that the helper is unavailable.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Launch Electron with the loopback Vite server and React Fast Refresh |
| `npm run typecheck` | Check the Electron and renderer TypeScript projects |
| `npm test` | Run personalization, assistant, productivity, media, SQLite, IPC and mock hardware tests |
| `npm run build` | Run both type checks and build the three bundles in `out/` |
| `npm run test:assistant` | Test the built desktop assistant in an isolated Windows profile |
| `npm run test:media` | Test the built local player and mini player with silent audio |
| `npm run test:personal` | Check the built UI in disposable profiles, including four starts and the theme matrix |
| `npm run build:mobile` | Produce the offline site in out/mobile |
| `npm run preview:mobile` | Preview the built site on loopback |
| `npm run test:devices` | Verify Windows Connect, WebRTC pairing and offline reload after both builds |
| `npm run connect:client` | Start a temporary development controller |
| `npm run test:connect-performance` | Benchmark the production desktop build with zero, one and three local clients |
| `npm run test:performance` | Measure fresh and repeat launch, idle load and native responses |
| `npm run pack:win` | Build Windows x64 NSIS, portable, unpacked and web files |
| `npm run test:packaged` | Exercise isolated unpacked and portable launches |
| `npm run verify:release` | Inspect packages and create web ZIP, CycloneDX inventory, manifest and checksums |
| `npm run preview` | Build and open the production UI from local files |

## Personalize ORBIT

The first launch offers optional setup on Home. Reopen setup in **Settings → General**.
Use **Appearance** to pick a palette or create a theme. Choose **Edit dashboard**
on Home to add and arrange widgets, then save the layout. **Settings → Dashboard**
manages workspaces. Use the top-bar selector or Ctrl+Shift+W to change workspace.
Your tasks, notes, music and assistant records stay with you.

See the [personalization guide](docs/personalization.md) for keyboard alternatives,
tray behavior, privacy boundaries and JSON formats. If preferences prevent normal
use, start the built app from PowerShell with the following command.

```powershell
.\node_modules\.bin\electron.cmd . --orbit-recovery
```

Recovery uses defaults until you save. Back up your private data before replacing
settings. See [Phase 7 verification and limitations](docs/phase-7-report.md).

## Using the dashboard

- **Navigate** with the sidebar or press Ctrl+K, type a page name and use the
  arrow keys and Enter. Escape closes the command palette. The panel button
  toggles the sidebar. Narrow windows start with the sidebar collapsed.
- **Tasks** on Home shows today's work and undated inbox items. Press Enter to
  add a task due today. Open Tasks for the list, board, projects and recurring
  work. Click a task title to edit, duplicate, archive or delete it.
- **Notes** supports Markdown, preview, folders, tags and automatic saves.
  Use the expand button for writing mode and Escape to exit.
- **Focus** defaults to 45 minutes. Select a preset or customize its duration
  before starting. Finish now logs the elapsed time. Reset discards it.
  A running timer keeps its deadline across navigation, reloads and restarts.
- **Calendar** shows scheduled tasks, events and reminders. Reminders alert
  while ORBIT is running and catch up on the next launch.
- **Routines** and **Habits** track daily steps and streaks. **Insights**
  summarizes the last seven days of tasks, focus time and daily check-ins.
- **System** displays live CPU, memory, battery, network and storage data. Open
  Logical processor usage for individual readings. Charts cover the last minute.
- **Quick controls** and **System controls** affect actual hardware. Click the
  speaker to mute or unmute the default Windows output. Use the display selector
  if more than one monitor supports brightness changes.
- **Power controls** open a separate Windows confirmation dialog. Cancel is the
  default for lock, sleep, restart and shutdown. Save work before confirming.
- **Now playing** on Home shares the selected player with Music. Open Music
  to choose a Windows session, import files, create playlists, manage the
  queue, launch the mini player or set a playback sleep timer.
- **Audio mixer** lists sessions on each Windows output. Changes affect the
  actual session. Use Sound settings to change the Windows default output.
- **Preferences** in Music lets you opt into global shortcuts and an
  always-on-top mini player. Opt into local listening records in History.
  Configure optional focus audio in Focus.
- **Assistant** previews offline English commands entered here, on Home or in
  Ctrl+K. Try “Show today’s tasks” or “Check battery status”. Review the
  resolved details and choose **Run action**. Configure permissions in Settings.
- **Automation workflows** appear below the Routines checklist. Edit a disabled
  template, try **Dry run**, and enable only the actions and triggers you want.
  Scheduled runs require an open ORBIT session.

Microphone access, voice replies, conversation storage, AI providers and
automated workflows start off. Open [the assistant guide](docs/assistant.md)
for supported commands, launcher restrictions and privacy controls. Cloud API
charges can apply only if you configure and use a cloud provider.

Productivity data and media references live in `productivity.sqlite` in the current Electron user
profile. ORBIT imports Phase 2 tasks once per original ID and keeps their
localStorage source intact. Open each previously used development or production
origin once to import its list. There is no required account or cloud sync.
Schema version 4 adds personalization alongside the existing assistant data.
Read the [backup guidance](docs/media.md) before upgrading or restoring.

See [dashboard architecture](docs/dashboard.md), [productivity](docs/productivity.md),
[media and backups](docs/media.md) and [Windows integration](docs/windows.md)
for device requirements, privacy, capability limits and verification.
