# Connected platform roadmap from Phase 9

> Historical proposal. For the Android implementation delivered in Phase 10 see [the mobile architecture](../mobile/architecture.md) and [the current test guide](../mobile/testing.md). Android uses the React Native CLI and Kotlin for pairing, telemetry, scoped controls and Panel. The original scope below predates those decisions.

At Phase 9 the Windows agent, transport-independent TypeScript contracts, test clients and local/private networking foundation were in place. These are design proposals. No mobile runtime, cloud account, relay or background service was deployed.

## Android and Panel

The next proposed milestone is a foreground, read-only React Native controller on the owner's Motorola phone. First validate real network pairing, issuer and fingerprint checks, secure key persistence, lost-device revocation, responsiveness, stale readings and battery impact. Use an [Expo development build](https://docs.expo.dev/develop/development-builds/introduction/) for custom Kotlin code. Expo Go alone is insufficient for the planned modules. Keep the SDK independent of platform storage, network and UI APIs. Inject a native TLS transport and IdentityProvider, verify secure randomness and UTF-8 support, and run the existing protocol vectors against both implementations.

| Proposed Kotlin boundary | Responsibility and limits |
| --- | --- |
| Identity and storage | Use Android Keystore to protect credentials. Verify hardware and algorithm availability per OS and device before choosing a key strategy. Where necessary, wrap the Ed25519 secret with a non-exportable platform key. Never auto-downgrade to unprotected storage |
| Device, battery and network | Public APIs for approved device information, charging and network reachability. No contacts, message content, unique hardware identifiers or unrequested location |
| Media and notification access | Discover supported sessions through [MediaSessionManager](https://developer.android.com/reference/android/media/session/MediaSessionManager). Request notification access separately with a plain-language explanation. Filter unrelated events locally, discard text, accept refusal and publish unavailable capabilities. Use each session's supported transport controls |
| Audio | Gate supported streams and volume changes with Android APIs, platform restrictions and per-device consent |
| Lifecycle | Foreground UI first. Use only a permitted foreground service type for a user-started ongoing session, visible notification and Stop action. Honor [background launch restrictions](https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start), Doze, OS termination and network changes. No hidden restart |

Evaluate Android 10 and later as a candidate baseline, subject to actual phone versions, framework support and key-storage tests. Exercise the oldest supported build and current release on Motorola and the older phone. Measure screen-off behavior, manufacturer power-saving settings, thermal throttling and permission revocation. Degrade gracefully on incompatible devices. Avoid mandatory battery exemptions.

The phone can later implement Target independently, so Windows or another phone can request supported battery or playback state and permitted controls. Authorize each direction separately. Add missing Android actions through protocol negotiation, never a generic native dispatcher.

**ORBIT Panel** would be a landscape mode in the same app. Plan a full-screen customizable dashboard, selectable targets, connection state and timestamps, CPU and RAM graphs, capability-gated GPU, battery, storage and throughput, clock, media controls, brightness and approved quick actions. Include reconnect status, stale placeholders, explicit keep-awake, night mode, lower update rates, dimming and small periodic position changes to mitigate burn-in. Verify sustained charging temperature and screen use on the older device.

**iOS** can reuse the contracts with native storage and networking adapters. Start with foreground controller features. [BackgroundTasks](https://developer.apple.com/documentation/backgroundtasks) does not guarantee continuous execution. System-wide media control and detailed platform monitoring may be unavailable. Hide unsupported actions and report their status. No iOS implementation is included.

## Future global design

Begin with one modular backend only when coordination is needed. Defer infrastructure purchases and deployments. Evaluate PostgreSQL for transactional ownership, consent and revocation. Consider Redis only for measured presence, quotas or signaling bottlenecks. Separate the following responsibilities.

| Plane | Design |
| --- | --- |
| Control | Accounts with strong authentication and recovery, owner enrollment, registered public device keys, authenticated discovery, presence leases, consent and access revocation, session coordination and signaling. Optional entitlements can restrict features but cannot grant device permission |
| Data | Prefer direct end-to-end encrypted peer links. Carry authorized frames and, eventually, separately scoped media over a negotiated provider. No telemetry fan-out through account APIs by default |
| Relay | Select a nearby healthy region on connectivity failure. Forward opaque end-to-end encrypted traffic. Bind short-lived relay tickets to both endpoints, direction, expiry and a byte allowance. No device signing keys, plaintext fallback or command privileges |

### Isolation, routing and capacity

Derive tenant from the authenticated account. Scope every device, session, cache entry, room and query by verified tenant and ownership. Test cross-account denials and enforce database isolation in depth. Default to one owner. Future sharing requires both an owner invitation and target approval, with named grantee, precise scopes, expiry and revocation. An account reset alone cannot silently replace a device pin.

Prefer same-network candidates. For wider reach evaluate authenticated ICE signaling, STUN for NAT mapping and TURN or an equivalent relay only when direct paths fail. Treat addresses as private data. Require a reviewed end-to-end protocol binding identities to session keys even through a compromised signaler. A relay can still observe timing and drop traffic. Keep streams and control traffic in separate budgets. Region selection should honor tenant residency, path latency, health and failover policy. Estimate relay egress from concurrent relayed streams times measured bitrate plus overhead. Load-test churn, regional loss, reconnect storms and peak ingress and egress before advertising capacity.

### Operations and privacy

Keep presence and candidates short-lived. Retain minimum security metadata under published expiry rules. Never retain content by default. Account deletion must revoke sessions, clear active state and entitlements, remove ownership and sharing grants and expire replicas and backups on a documented schedule. Preserve owner control over local-only data.

Rate-limit enrollment, invitations, signaling, connections and relay bytes by account, device and network. Alert on cross-tenant access attempts, replay, authorization failures, relay saturation, latency and repeated disconnects using redacted aggregates. Test encrypted backup restore, regional failover, credential rotation and reconciliation of revocations before accepting recovered sessions. During incidents isolate affected tenants or regions, revoke compromised credentials, notify affected users, preserve minimal evidence and require fresh approval where keys changed.

## Later decision gates

1. Owner verification on loopback, trusted LAN and an existing private network. Review the protocol and Windows installer on a clean machine.
2. With explicit approval, start Phase 10 with Android foreground pairing and read-only telemetry. Validate recovery on both phones before adding Panel or mobile target controls.
3. Separately review permissions, device ownership and abuse prevention before any remote automation, commercial relay, Internet coordination or new high-risk capability. No phase begins automatically.
