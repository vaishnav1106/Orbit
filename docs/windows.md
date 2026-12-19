# Windows system integration

## Build and runtime

Use the same npm commands as the dashboard. Hardware monitoring uses built-in
Windows components. See [media](media.md) for WinRT and metadata dependencies.
We evaluated systeminformation 6.0.4. Its Node 20 minimum is compatible, but
ORBIT already needs Windows device APIs for master volume and display brightness.
Node and the same helper supply the monitoring data without a second collection
layer.

On Windows, `build/windows.ts` invokes the system .NET Framework 4.x compiler
from the Windows Microsoft.NET directory. It compiles the checked-in `native/*.cs`
files with System.Management and System.Web.Extensions. It does not download
a helper, install a runtime or request elevation. Windows builds require these
framework components for full hardware support. A missing compiler disables
the helper. Compilation errors fail the build. Keep the matching
`out/native/<sha256>/Orbit.Windows.exe` alongside the main and renderer bundles.
A running Windows process locks its executable, so separate builds use separate
paths. These generated files are ignored by Git.

The main bundle embeds the helper's SHA-256 digest and checks the file before
each launch. The digest checks that the build outputs match. It does not replace
code signing for distribution. The worker runs under the signed-in user with
hidden standard input and output pipes. It has no listening network port.

## Measurements and compatibility

| Area | Source and limits |
| --- | --- |
| CPU | Node CPU time deltas for the total and each logical processor. WMI reports physical cores and processor identity. The average [Windows processor power reading](https://learn.microsoft.com/en-us/windows/win32/power/processor-power-information-str) reports throttle-based frequency. It may differ from instantaneous boost speeds. No reliable generic CPU package temperature sensor is assumed. |
| Memory | Node total and free physical memory describe OS-usable RAM. SMBIOS reports installed capacity separately. GetPerformanceInfo reports committed bytes and the commit limit, including virtual memory. |
| Battery | [GetSystemPowerStatus](https://learn.microsoft.com/en-us/windows/win32/api/winbase/ns-winbase-system_power_status) provides battery presence, AC, charging and time estimates. Health is only shown for one matching WMI design and full-charge capacity pair with plausible values. Health is cached for the app session. |
| Audio | [Core Audio](https://learn.microsoft.com/en-us/windows/win32/api/endpointvolume/nn-endpointvolume-iaudioendpointvolume) resolves the default multimedia playback endpoint each time. Volume and mute are independent. A missing or disconnected endpoint disables writes. |
| Displays | Active WMI brightness and method instances for internal panels. External displays must advertise brightness via [Windows monitor capabilities](https://learn.microsoft.com/en-us/windows/win32/api/highlevelmonitorconfigurationapi/nf-highlevelmonitorconfigurationapi-getmonitorcapabilities) and return a valid hardware range. DDC/CI support varies by firmware, cables, docks and monitor settings. Writes are mapped to the physical range. There is no overlay fallback. |
| Network | Windows route lookup and active interface counters. Download and upload are counter differences divided by monotonic elapsed seconds. Totals come from the adapter and can reset. The first sample, an adapter switch, a counter reset or disconnection interrupts the series. A connected interface does not establish internet reachability. No speed test or external traffic probe runs. |
| Storage | Fixed and removable local volumes reported by DriveInfo. The overview sums readable volumes. Unavailable drives are excluded from totals. There are no file mutations. |

## Polling and errors

The window owns one SystemMonitor and one persistent worker. Reads are serialized.
[Performance preferences](personalization.md) set the foreground monitoring interval.
Balanced targets two seconds, Detailed targets 1.5 seconds and Lightweight targets
six seconds. The background interval is 15 seconds, or 30 seconds in Lightweight.
Restore requests an immediate refresh. Drive reads run once a minute with a shorter
retry after failure. Hardware inventory is cached. DDC/CI capabilities are cached
for up to a minute. History retains at most 32 samples and only the last 60 seconds.
Missing intervals leave gaps on charts.

The helper has a five-second response deadline, extended to ten seconds for static
inventory. A timeout ends the unresponsive helper and later polls can reopen it.
Failed readings appear as unavailable. Slider writes are debounced by 150 ms and
the UI reads back actual device values. Window teardown stops the monitor and
worker. React cleans up IPC listeners, watchdogs and pending slider callbacks.

## Permissions and power safety

Each window binds explicit channels to its own IPC instance. Handlers validate
the originating web contents, main frame, exact document URL and argument count.
The service only accepts integer levels from 0 to 100, boolean mute values and
currently reported display IDs. Device identifiers are hashed before display
selection reaches the renderer. IPC does not accept scripts, paths or shell syntax.
The local IP and drive labels shown in the app are not persisted in metrics history.

Power requests must originate from the focused window. A native modal defaults
to Cancel and requires a separate affirmative action, including for Lock.
LockWorkStation and SetSuspendState use Windows APIs. Sleep temporarily enables
the user token's existing shutdown right and restores it afterward. Windows policy
can deny that right. Restart and shutdown invoke the system shutdown executable
with [a zero timeout](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/shutdown)
and no force flag. Open applications can block shutdown. The power backend
refuses operations in CI or a test environment.

## Verification

Run `npm test`, `npm run typecheck` and `npm run build`. Node tests inject mock
hardware, confirmation dialogs and power executors. They never change actual
devices or machine power. CI can run these commands without attached hardware.
A Windows runner with .NET Framework is needed to verify the native compilation.

For an authorized manual hardware check, compare readings on Home and System,
switch the default playback device and compare changes with Windows. Test audio
and brightness writes only after recording the original values, then restore
those values. Check external monitors individually. Keep disruptive operations
mocked unless the user has explicitly approved a manual power test.
