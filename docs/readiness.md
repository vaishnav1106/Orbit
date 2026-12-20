# Production readiness

Baseline f1f32b4 includes the previously verified clock art. The starting tree had no repository instructions, app license, packaging scripts or Actions. Review spanned README, lockfile v3, strict TS projects, electron-vite and Tailwind, preload, native C# host, SQLite, main services, renderer and desktop tests.

## Findings at intake

| Priority | Finding | Required disposition |
| --- | --- | --- |
| Critical | No confirmed critical advisory or reproducible data loss in baseline tests | Recheck after each dependency change and with release artifacts |
| High | Concurrent instances could schedule twice and race preferences | Enforce a per-profile process lock before starting services |
| High | No packaged native helper path, installer or archive checks | Package exactly one hash-bound helper outside ASAR and validate the extracted program |
| High | Initial open failure could leave services unbound, no consistent crash UI or pre-upgrade snapshot | Stop normal startup on failure, preserve files, offer recovery and check snapshots |
| High | Public distribution lacks a license, trusted signing and clean machine acceptance | Owner decision and independent Windows testing. Remain a candidate |
| High | Mobile installation and cross-platform pairing absent | Isolated web build and voluntary, scoped device sessions. Test separately from Windows |
| Medium | Screen placeholder, development console errors and large eager renderer | Replace placeholder, bounded diagnostics and defer optional panels |
| Medium | No deployment workflow or publisher validation | Read-only CI, deliberate draft workflow, manual updates until trust is established |
| Low | Patch releases available for Electron and music metadata, newer TypeScript and Node types | Review fixes, avoid untested major upgrades |

The intake npm audits of both full and production trees found zero known advisories. The runtime uses built-in SQLite with no external SQLite ABI, local metadata workers and a Windows helper. The current renderer CSP limits scripts to the app and disables network connections in production. Native calls verify sender, top frame, URL and arguments. The app blocks navigation, popups and permission requests. Native controls use typed operations, timeouts and capability checks. Authentication material stays outside SQLite. AI traffic requires a selected provider, scoped context, user confirmation and a second permissions check. Registry schemas, the action engine and power dialog enforce separate checks. Unattended high-risk commands and model-selected programs or workflows are blocked. The tests use synthetic requests. Live provider, microphone and destructive Windows behavior remain unverified.

## Feature audit

Functional means implemented with evidence from source and relevant targeted tests. Manual means the integration exists and needs a real device or external system. Partial identifies a narrower implementation. Hardware support is never inferred from a mock.

| Module | Functional | Partial | Requires manual verification |
| --- | --- | --- | --- |
| Home | Live widget bindings, configuration, layout persistence, workspace switching, responsive grid | Data availability varies by device | Physical scale and disconnects |
| System | CPU, RAM, battery, storage, network parsers, polling, power confirmation and input validation | Screen was an unimplemented placeholder at intake | Actual volume, WMI or DDC/CI brightness, battery, drives and power outcomes |
| Productivity | Tasks, projects, subtasks, recurrence, notes, calendar, focus, reminders, routines, habits and computed insights | Reminders require a running app | Notification delivery after real sleep, extended sessions |
| Media | Imported audio, queue, playlists, listening history, mini player, sleep timer logic | Device switching opens Windows Sound settings | External player support, per-session mixer, long playback and device changes |
| Assistant | Command parser, registry, permission checks, workflows, scheduler, bounded suggestions | Voice depends on installed languages, cloud AI optional | Speech recognition, synthesis, approved launcher, provider and physical hotkeys |
| Personalization | Built-in and custom themes, editor, profiles, navigation, settings, onboarding, app keys, window preferences, high contrast and scaling | English interface, global key registration depends on OS | Tray, sign-in, OS appearance, multiple displays and assistive technology |

## Stable release gates

- [ ] Confirm production audit and security retest for the exact final build.
- [ ] Validate clean standard-user install, first run without a toolchain, uninstall, upgrade and rollback.
- [ ] Verify real devices and document unsupported combinations.
- [ ] Validate trustworthy signing or obtain explicit unsigned distribution decision. Keep automatic installation disabled until identity is verified.
- [ ] Approve a project distribution license. Third-party notices do not license ORBIT.
- [ ] Confirm mobile install and peer testing on target devices. Approve HTTPS hosting separately.
- [ ] Obtain separate owner authorization for tags, push and publication.
