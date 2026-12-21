# Security

ORBIT Connect 2.0.0-alpha.2 is for private testing. Windows packages are unsigned. Only the Android personal APK uses the local test certificate. A distribution license and owner authorization are outstanding. Use a trusted build source and compare SHA-256 through an independent trusted channel. Never disable OS security controls to run a build.

## Reporting

Use the repository’s private vulnerability reporting option if enabled. Otherwise arrange a private channel with the owner before sharing sensitive information. Provide the build identifier, OS, affected feature and a minimal reproduction with synthetic data. Keep credentials, exploits, pairing codes, user profiles and private filenames out of public issues.

## Trust boundaries

- [Electron security guidance](https://www.electronjs.org/docs/latest/tutorial/security) informs sandboxing, context isolation, no renderer Node integration, blocking navigation and popups, denying browser permissions, production CSP and typed sender, frame, URL and argument checks. Main owns SQLite and the native host. The helper must match its build digest. The packaged [fuses](https://www.electronjs.org/docs/latest/tutorial/fuses) disable Node CLI modes and environment options and require the application ASAR with embedded integrity checks. These checks cannot authenticate a replacement unsigned executable.
- Assistant tools enforce permissions and typed inputs. Speech and AI cannot grant permissions. Power actions require foreground confirmation. See [assistant restrictions](docs/assistant.md).
- Use trusted snapshots only. A restored database can contain approved destinations and enabled actions. SQLite schema checks do not prove who made a file.
- Devices uses ephemeral, direct WebRTC with user comparison and two-sided approval. No generic code execution, database endpoint or unrestricted filesystem access is exposed. Review titles and file requests. Trust the HTTPS host and the person holding the other device.
- Automatic installation is disabled. Updates are manual and require independent verification. [Windows SmartScreen](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) can warn about unfamiliar downloads. Signing and update authentication remain separate release gates.

## Dependency review

The desktop production npm audit returned zero findings during Phase 10. The mobile audit reported four moderate entries from the SVG dependency chain. See [Android dependency review](docs/mobile/architecture.md) and [phone permissions and security](docs/mobile/security.md).

The earlier Windows candidate full audit returned 11 moderate findings including transitive dependents. The underlying advisories concern [glob ignore handling](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g), [minimatch pattern expansion](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [escaping behavior](https://github.com/advisories/GHSA-c859-jr93-m5j4) in build dependencies. Build only reviewed inputs in a clean path without braces. No renderer or user file patterns enter the packaging workflow. Recheck upstream builder dependencies before release. Avoid forced dependency rewrites. The [privacy statement](docs/privacy.md) covers local and network data.
