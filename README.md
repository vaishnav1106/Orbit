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
| `npm test` | Compile and run Node tests with mock hardware and power operations |
| `npm run build` | Run both type checks and build the three bundles in `out/` |
| `npm run preview` | Build and open the production UI from local files |

## Using the dashboard

- **Navigate** with the sidebar or press Ctrl+K, type a page name and use the
  arrow keys and Enter. Escape closes the command palette. The panel button
  toggles the sidebar. Narrow windows start with the sidebar collapsed.
- **Tasks** are shared between Home and Tasks. Type a title and press Enter or
  click the plus button. Check tasks to complete them or use the trash button
  to delete them. The list starts empty and stays available until you edit it.
- **Focus** starts at 45 minutes. Click the duration to choose 1 to 180 minutes.
  Changing it resets the countdown. Choose an incomplete task or use Deep work.
  Start, pause, resume or reset the session. Navigating away keeps the timer
  running. Closing the app or reloading the page ends the session.
- **System** displays live CPU, memory, battery, network and storage data. Open
  Logical processor usage for individual readings. Charts cover the last minute.
- **Quick controls** and **System controls** affect actual hardware. Click the
  speaker to mute or unmute the default Windows output. Use the display selector
  if more than one monitor supports brightness changes.
- **Power controls** open a separate Windows confirmation dialog. Cancel is the
  default for lock, sleep, restart and shutdown. Save work before confirming.
- **Now playing** still simulates playback without audio. Voice input and the
  remaining placeholder pages are outside this phase.

Tasks use local browser storage in the current Electron profile. The development
server and production files have different storage origins. Changing the dev
server port also changes which list you see. There is no account or cloud sync.

See [dashboard architecture](docs/dashboard.md) and [Windows integration](docs/windows.md)
for device requirements, privacy, capability limits and verification.
