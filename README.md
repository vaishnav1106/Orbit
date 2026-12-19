# ORBIT Control Center

ORBIT is a Windows desktop productivity dashboard built with Electron, React,
TypeScript, Vite, Tailwind CSS, Zustand and Lucide React.

## Run locally

Use Node.js 22.12 or newer with npm. On a fresh checkout, run `npm ci` once in the
project root. Then launch the app with the following command.

```powershell
npm run dev
```

The first launch downloads the matching Electron runtime if needed. Close the
window to end the session. All assets used by the dashboard are bundled locally.

On Windows, the existing .NET Framework 4.x compiler builds the small native
helper from the C# sources in `native/`. No SDK download, administrator access or
PowerShell polling is required. Without the compiler, supported Node.js readings
remain available and device controls report that the helper is unavailable.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Launch Electron with the loopback Vite server and React Fast Refresh |
| `npm run typecheck` | Check the Electron and renderer TypeScript projects |
| `npm test` | Run assistant, productivity, media, SQLite, IPC and mock hardware tests |
| `npm run build` | Run both type checks and build the three bundles in `out/` |
| `npm run test:assistant` | Test the built desktop assistant in an isolated Windows profile |
| `npm run test:media` | Test the built local player and mini player with silent audio |
| `npm run preview` | Build and open the production UI from local files |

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
Schema version 3 adds local assistant data. Before upgrading or restoring, see
[backup guidance](docs/media.md) and [Phase 6 verification](docs/phase-6-report.md).

See [dashboard architecture](docs/dashboard.md), [productivity](docs/productivity.md),
[media and backups](docs/media.md) and [Windows integration](docs/windows.md)
for device requirements, privacy, capability limits and verification.
