# Changelog

## 2.0.0-alpha.3 · monitoring development build

- Added the System monitoring center with a shared Windows collector, component charts, process inspection and event timeline.
- Added opt-in SQLite history, comparisons, rules with cooldown and recovery, and local JSON, CSV, HTML and PDF reports.
- Extended Connect v1 with additional grants, incremental updates, source-side range queries and optional phone readings. Network throughput now requires network.read even for legacy clients.
- Added mobile monitoring, shared device cards and Performance panel tiles. Included an iOS project and Swift bridge for validation on macOS. Android remains the only locally packaged native mobile target.

## 2.0.0-alpha.2 · private Android and Windows test

- Introduced ORBIT Mobile for Android 10+ arm64 with Remote and Desk Panel modes, multi-computer profiles, dashboard layouts, telemetry, controls and local connection notices.
- Reused Connect v1 with a pinned Android transport, encrypted local identity, short-lived QR or manual invitations and desktop-controlled grants. Added permission-scoped volume and brightness readings for this alpha.
- Added independent Android tests and packaging, personal signing instructions and a two-phone acceptance guide. Windows still supports setup, portable and the separate web workspace.

## 1.0.0-rc.2 · private Windows test

- Added the optional Connected Devices agent with authenticated sessions, explicit scopes and revocation. Preserved Quick share for web users.

## 1.0.0-rc.1 · private candidate

- Added a Windows x64 NSIS setup program and portable edition, original orbital icons, archive integrity checks, dependency inventory and release verification.
- Added single-instance behavior, crash recovery, local diagnostic export, private SQLite snapshots and a pre-migration copy for older databases.
- Completed About and the Screen control view. The Home clock changes with local time. Optional editors and web panels load on demand.
- Added a web workspace and Devices pairing with matching codes, approved task, focus and playback requests and small file transfers.
- Added Windows CI and a gated draft workflow. Releases require explicit owner action. No stable version has been tagged or published.
