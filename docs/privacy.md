# Privacy and local storage

ORBIT 2.0.0-alpha.2 has no analytics service, required account or automatic log upload. This describes ORBIT’s own behavior. Your OS, browser, site host, model server and network have independent policies.

| Data | Where it goes | Controls |
| --- | --- | --- |
| ORBIT Mobile | Encrypted identity and profile in Android private storage, including peer metadata, display preferences, layouts and up to 50 recent events | Revoke on the computer, then forget the computer or reset the local mobile identity. See [Android privacy and permissions](mobile/security.md) |
| ORBIT Connect | Independent connect.sqlite profile with Windows-sealed keys, public peer records, permissions, settings, duplicate IDs and local audit metadata | Access starts off. Use Devices to review, revoke and remove peers, set history retention or clear history. Excluded from productivity exports |
| Tasks, notes, appointments, habits, focus and preferences | Desktop SQLite schema 4 in the Windows user profile. Legacy task lists may remain in localStorage | Edit, delete, export notes and save private snapshots. Deleted productivity records can remain temporarily for undo |
| Media | Local file paths, metadata, favorites, playlists and playback settings. Audio stays at its source | Remove references in Music. Listening history starts off. Enable, disable or clear it separately |
| Assistant | Recent session messages in memory. Optional saved messages, preferences, permission rules, destinations and workflows in SQLite | Adjust conversation history and retention, clear conversations, clear action and workflow history and disable triggers |
| Activity | Up to 200 action entries with action, origin, time and result, 40 workflow summaries that may contain names, 80 conversation entries, and local notification history | Assistant retention defaults to 30 days and supports 1–90 days. Clear notification history in Settings. Action logging is separate from optional chat recording |
| Speech | User-initiated Windows speech recognition, with no ORBIT audio recording. A transcript can become command text | Microphone and voice are optional. Disable their permissions and review saved text |
| Credentials | Optional provider key stored separately using Windows-backed secret protection | Remove the key explicitly. Disabling a provider alone leaves the saved key. Never put credentials in shared fields or backups |
| Diagnostics | Rotating local profile logs with timestamps, severity, event and selected error codes. Two files of about 256 KiB each | Open from About. The separate build export includes version, platform, architecture, commit, schema and timestamp. Review any report before sharing |
| Web app | Independent SQLite image in IndexedDB, theme in localStorage, application files in Cache Storage | Keep the same trusted origin. Clear site data only after saving important information elsewhere |

Desktop and web database files, snapshots and exported notes are **unencrypted**. Removed records can remain in backups, WAL files and free pages. Windows user access controls and device security matter. Portable writes a separate profile under the normal application data folder. See [storage and backup details](media.md).

## Network access

- Desktop local tasks and controls work offline. Optional OpenAI calls send approved text, instructions and permitted context counts over HTTPS. Provider checks also contact the selected service. Cloud calls can incur charges. Ollama uses an operator-managed local service. See [the assistant data flow](assistant.md#optional-ai).
- **Check for updates** contacts GitHub’s latest-public-release API without an account token. GitHub receives normal network metadata. Repository, issue and release buttons open fixed addresses in the system browser. No background installer runs.
- The web host sees requests for static app files and updates. Site operators control the code that can access that origin’s storage. Use a dedicated trusted HTTPS origin.
- Windows Connect listens only after explicit activation. QR and manual invitations include an address and temporary secret. Approved devices can receive scoped system metrics and playback state or invoke approved audio, display and playback actions. See [permissions and retention](connect/protocol.md).
- Quick share pairing is opt-in. The invitation and reply contain connection details, potentially including local addresses. The two peers exchange status and selected titles after both approvals. A paired device can retain anything shared with it. File transfers and changes require additional approval. [WebRTC data channels use DTLS](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels). No ORBIT relay, cloud database or public discovery service is configured. Compare codes in person and disconnect after use.
## Alpha.3 monitoring

See [local retention](monitoring.md) and [optional phone sharing](mobile/monitoring.md). Monitoring history is separate from productivity backups. Deleting the monitoring data leaves application settings, accounts and saved report files untouched.
