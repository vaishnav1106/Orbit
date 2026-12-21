# Monitoring verification matrix

This is a private development build. Observed hardware coverage is limited to one Windows x64 laptop. Simulated devices and source checks cannot establish physical compatibility.

| Area | Evidence obtained locally | Still required |
| --- | --- | --- |
| Windows | Existing Electron and native helper launched in an isolated profile. Inventory returned two memory modules, two physical disks, four volumes, six interfaces and one DXGI adapter. | Compare against Task Manager over identical intervals, verify readings on a second host and test installation, upgrade, rollback and shutdown after sleep. |
| Processor and memory | Windows process list, CPU time deltas and memory metrics were available. Fixtures covered normalized CPU and PID reuse. | Intel, AMD, supported ARM configurations, desktop with no battery, multiple CPU packages, high core counts and large memory machines. Windows ARM64 packaging is unverified. |
| Graphics | DXGI inventory and engine counters responded. Synthetic engine and dedicated VRAM assertions passed. | Compare integrated, dedicated, hybrid and multi-adapter systems from Intel, AMD and NVIDIA with matching driver tools. |
| Storage and thermal | Windows disk counters responded. Reliability counter access was denied. No identified optional temperature or fan provider was found. | SSD, NVMe, SATA and HDD models with varying provider support. Validate labels against existing authorized sensor tools. Never install a driver or elevate just to fill a gap. |
| Battery and network | Laptop battery provider and interface counters responded. Simulations covered counter reset and elapsed-time limits. | Compare against charge indicator, physical plug/unplug, charger changes, Wi-Fi, Ethernet, private routes, VPNs, packet counter reset, docking and resume. |
| Connect | Real TLS loopback and simulated peers exercised authentication, proof, approval, permissions, cancellation and revocation. | Pair two authorized phones concurrently, interrupt and restore the route, switch desktops and confirm the old source disappears. |
| Android | Shared UI tests, Android fixture and JVM-to-Node transport checks. No authorized handset was connected for this run. | Android 10+ ARM64, multiple manufacturers, recent Android versions, phone, tablet and foldable. Measure memory, battery, orientation, accessibility scaling and prolonged Panel use. |
| iPhone and iPad | Native project and personal data boundaries reviewed. Metro produced an iOS JavaScript bundle on Windows. | Compile under Xcode, simulator test on two form factors and physical provisioning, pairing, QR fallback, foreground alerts, lock and background cleanup. |
| Other systems | No native Linux or macOS monitoring agent in this build. | Separate native implementations and test plans before making compatibility claims. |

## Personal verification sequence

1. Record the signed or unsigned status and verify each trusted hash. Launch the intended desktop profile and compare Hardware with Settings and Device Manager. Record provider states without copying identifiers.
2. Use equal measurement intervals. Compare overall and logical CPU usage, RAM, GPU engine load and dedicated and shared memory with Windows Task Manager. Compare drive capacities with Explorer. Observe ordinary file activity without altering user data. Check AC state, supported temperatures and network rates. Avoid stress or deliberate heating.
3. Enable process monitoring, search, group, sort and inspect a process. Confirm no private window titles and that a terminated application disappears. Disable it and check that the list clears.
4. Enable local recording. Check chart gaps, unit labels, previous-period comparisons, sessions and report preview. Use simulated alarm inputs in the automated tests. For a live check use a harmless user-selected rule and verify acknowledgment, snooze, dismissal, recovery and quiet hours. No forced high load is needed.
5. Follow [mobile monitoring](mobile/monitoring.md). Pair independently, deny network, process and history access, confirm hidden data, then grant only what is needed. Switch devices, revoke while streaming and check that the old phone card disappears. Observe both clients for at least one Panel session.
6. Check portrait, landscape, rotation, font scaling, cutouts and resizing. Compare battery and memory against a same-duration idle control at the same screen brightness. Test the idle clock, dimming and screen-awake restoration. Lock, disconnect the network, restore it, sleep and resume the host. Verify duplicate notices are suppressed and stale history remains a gap.
7. Use only a disposable test profile for retention and deletion checks. Confirm productivity data is independent. Exit the app, confirm the helpers and listener stop, and reopen to verify the retained observations. Keep diagnostic logs and profile files private.

See the [baseline and performance results](monitoring-performance.md).

## Repeatable commands

From the workspace root run npm test, npm run build, npm run build:mobile, npm run test:monitor, npm run test:history, npm run test:devices, npm run test:assistant, npm run test:media, npm run test:personal, npm run test:performance and npm run test:connect-performance. The history command uses generated data. The monitoring smoke test uses live native reads in a disposable profile, saves a local PDF and simulates power events. The connection benchmark uses encrypted loopback clients, separate from physical phone tests.

For private packaging on Windows run npm run pack:win, npm run verify:release and npm run test:packaged at the same clean commit. Run native builds using [the Android guide](mobile/setup.md) or [the iOS simulator instructions](mobile/monitoring.md). Production signing and public publishing are outside this release.
