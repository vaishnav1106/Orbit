# ORBIT Connect 2.0.0-alpha.3

Use **System** for live component charts, optional local history, alert rules and redacted exports. See [the monitoring guide](monitoring.md) and [the verification matrix](monitoring-verification.md). The iOS project requires native validation on a Mac. This build has no IPA.

Private evaluation of ORBIT Mobile with a Windows x64 desktop. The same arm64 Android APK supports a handheld remote and a landscape Desk Panel. Connection is optional and requires a trusted local or private route, a temporary invitation, code comparison and individual grants. Camera and local notification access are optional. [Install and test both phones](mobile/testing.md). For developers see [build and signing](mobile/setup.md).

Keep the personal signing key private. Windows builds are unsigned. Physical pairing, hardware controls, phone performance and a clean Windows install still require verification. Review [current limits and store requirements](mobile/security.md). The web workspace continues to use Quick share.

## ORBIT Control Center 1.0.0-rc.2

Private, unsigned Windows testing build. Adds optional Connected Devices with temporary invitations, local approval, per-device permissions, telemetry, scoped Windows controls and revocation. [Test with the development client](connect/testing.md). Access starts off. The existing web workflow is under Quick share. Native mobile agents and cloud access are future work.

Back up first. Connect trust is stored separately from productivity snapshots and cannot be recovered through them. Keep prior Windows hardware, installer, signing, licensing and physical acceptance gates open.

# ORBIT Control Center 1.0.0-rc.1

Private release candidate for Windows x64 and compatible web browsers. Both Windows executables are unsigned. No ORBIT distribution license has been approved. Do not redistribute.

This candidate brings Windows setup and portable packages, recovery and snapshots, a time-based Home clock, About and manual update checks. The separate web edition includes offline productivity and optional pairing with a nearby phone or computer.

Verify provenance and hashes before testing. Back up first and keep the original media files. Portable uses a separate Windows profile. The web ZIP requires trusted HTTPS hosting. No automatic cloud sync or automatic update installation is enabled.

Pending checks include clean Windows setup, upgrades, rollback and uninstall, physical phone and laptop compatibility, extended use and hardware-specific behavior. Startup and memory exceed the preferred targets. See the release checklist and security review before wider testing.
