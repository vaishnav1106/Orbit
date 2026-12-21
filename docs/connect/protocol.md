# ORBIT Connect v1

See [protocol schemas](../../packages/protocol/index.ts), [SDK](../../packages/sdk/client.ts), [server](../../src/main/connect/engine.ts), [threat model](threat-model.md) and [test guide](testing.md). These contracts cover the Windows agent and development controllers. The web app's older WebRTC invitations use an independent format.

## Identity and consent

Opening Devices for the first time initializes a random UUID and Ed25519 key pair with [Node crypto](https://nodejs.org/api/crypto.html) in the Electron main process. The local identity includes a generic display name, platform, device type, app and protocol version, creation time and public SPKI key. Keys are sealed with [Electron asynchronous safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage) on Windows. Storage failure disables Connect. There is no plaintext fallback. Each Windows profile, including the separate portable profile, has its own registry.

The independent connect.sqlite schema 1 is created in a transaction. The vault holds sealed identity and TLS material. Peers holds public identity, local alias, capability claims, paired and last-seen times, scopes and revocation. Online state derives from current authenticated sessions. History contains event type, time and optional device ID. Settings contains preferences. Seen holds short-lived duplicate request IDs. Unknown schema versions fail closed. Existing productivity schema 4, exports and backups exclude trust data. Never distribute any database or its SQLite sidecars.

1. An owner enables one interface. The first start creates a separate per-device P-256 issuer and a one-year server certificate for orbit.local using [selfsigned](https://github.com/jfromaniello/selfsigned). The issuer's private key is discarded. No OS trust store change. An expired certificate blocks startup.
2. **Pair new device** generates a QR or manual JSON invitation with v, endpoint, expires and a random 32-byte single-use token. Endpoint holds host IPv4, port, server UUID, Ed25519 public key, issuer DER and a SHA-256 leaf fingerprint. The signing and TLS private keys stay local. Keep the entire invitation secret. The default lifetime is 120 seconds, configurable from 30 to 300 seconds.
3. The client checks the invitation and anchor, opens TLS 1.3 using only this issuer, checks the name and requires the exact leaf fingerprint with [Node TLS](https://nodejs.org/api/tls.html). No redirects or plaintext fallback. The literal IP selects the route. The name is used for certificate verification.
4. Send hello or reconnect with versions, identity, claimed capabilities and a 32-byte nonce. The server returns negotiated with v1, a fresh nonce and an Ed25519 signature. The client verifies before sending the pairing token. Proofs sign the UTF-8 JSON array defined by [proof](../../packages/sdk/index.ts) with the protocol name, version, role (host, pair or resume), both IDs, both public keys and both nonces in fixed order. Each challenge belongs to one live socket. Bytes use unpadded base64url except the lowercase hex leaf digest.
5. A valid pair.request supplies the client's signature and token. The server consumes the token and returns pair.pending. Compare the first ten characters of the signed server nonce, grouped five and five, on both devices. Device names are unverified labels. A local owner selects individual grants and confirms a native prompt. Cancel, mismatch, disconnect or timeout ends the attempt. A new invitation is required. Only explicit approval creates the peer and sends pair.approved then session.
6. On reconnect, authenticate proves the previously registered key on a fresh challenge. A newly random session credential lasts at most ten minutes and dies with the socket. Reauthentication replaces it. A new session for the same device closes the previous session. The SDK has no command retry queue.

Disconnect ends only the current session. Revoke removes rights and ends live access immediately. Remove forgets that peer. Re-pair with a new invitation and fresh approval. For a lost device, revoke it from every target, check history and invalidate any active invitations. Rotate a controller key by removing access and approving a new identity. There is no silent key replacement or recovery escrow. If desktop keys are lost, compromised or expired, disable access, close the app, secure the affected profile, and have the owner isolate the entire Connect registry including sidecars before initializing a new one. Reverify every peer. Restoring older trust data could restore revoked grants. Automated rotation is future work.

## Messages and lifecycle

Each direction sends ordered UTF-8 JSON under a 16 KiB limit, including version, type, UUID id and requestId, optional correlationId (prior message id), source and target device UUIDs, time and expires in epoch milliseconds, positive sequence starting at 1, and strictly typed payload. Unknown fields, types, wrong destinations, skipped or repeated sequences, timestamps over five seconds ahead, expired frames and lifetimes over 30 seconds are rejected. Offer v1 in the version list. Unknown incompatible changes need a negotiated new version. Add operations only after both peers understand their schema, permissions and capability checks.

| Purpose | Messages |
| --- | --- |
| Connect and pair | hello, reconnect, negotiated, pair.request, pair.pending, pair.approved, authenticate, session |
| Discover | identify, device, capabilities.get, capabilities |
| Lifecycle | heartbeat, pong, error, disconnect, revoked |
| Telemetry | telemetry.subscribe, telemetry.unsubscribe, telemetry.snapshot, telemetry.update |
| Actions | command.request, command.ack, command.result, command.rejected |
| Access | permission.request, permission.update. A request records interest and reports existing rights. Only the local UI can change them |

States are disconnected, discovering, connecting, authenticating, connected, reconnecting, offline, unauthorized, revoked and error. Initial handshake deadline 12 seconds, then pending invitation expiry. Heartbeat every 10 seconds, client silence limit 30 seconds and host limit 35 seconds. After unexpected loss the SDK tries up to six reconnects with exponential delay, jitter and a 30-second ceiling. Successful reauthentication restores only monitoring. Explicit disconnect and revocation stop retries. Sleep, lock, exit and interface disappearance stop the listener. Enable it again after resume. Use a new invitation for a changed endpoint in the lab client.

## Capabilities, permissions and commands

The target starts with zero granted scopes. The registry maps each command to a permission and a capability. Device claims never authorize execution. Each capability declares its ID, current availability and state, operations, permissions, platform limitation and optional output count. A supported command requires a live session for the named target, a current grant, an available capability, valid parameters, budget and response time. Permission changes cancel work where possible, clear cached results and stop the subscription. Resubscribe after changing grants.

| Grant | Capability | Allowed operation |
| --- | --- | --- |
| device.read | Identity and capability discovery | identify and capabilities.get |
| telemetry.read | system | system.snapshot and subscriptions |
| media.read | media | media.list with opaque IDs, state and controls. Also permits playback state in authorized system readings |
| media.control | media | media.play, media.pause, media.next, media.previous for a supported sessionId |
| audio.control | audio | audio.volume with integer level 0–100 and audio.mute with boolean muted |
| display.control | display | display.brightness with zero-based output and integer level 0–100 |

Display indexes refer to current Windows enumeration. Recheck after hardware changes. Playback control uses the existing media service. Full song metadata, cover art, file names, processes and device paths are excluded. No new power, input, assistant or workflow grants exist. GPU usage is unavailable. Android battery and media IDs are reserved for adapters.

Telemetry includes device ID, measured timestamp, stale flag, availability IDs, CPU, RAM and battery in percent, charging boolean, aggregate total and free storage in bytes, downstream and upstream bytes per second, uptime seconds and authorized playback status. Null means unavailable or withheld. Reject readings older than ten seconds. Storage and media have their own timestamps and 90 and 55 second limits. The native sampling profile can be slower than publication. Check freshness at display time. The first subscription sends a snapshot then updates every 2–60 seconds, subject to the slower preference and a one-second scheduler. No subscribers means no telemetry stream.

An acknowledgement means accepted only. Completion follows a native result or validated snapshot. Audio and brightness use readback. Failure, unsupported operation, timeout, unauthorized, busy, rate limit and duplicate return fixed reasons. Reuse requestId for the same logical operation. Claims persist for five minutes. One in-flight command per link, ten commands per ten seconds, 6.5-second maximum execution time and 32 recent results per session. Cancellation can prevent queued writes. Already submitted OS actions may finish after timeout. Check current state before trying again.

## Restricted API and transport

Use a native client with the pinned TLS settings, exact IP and port Host, no browser Origin and no cookies. All paths start with /api/v1/. No CORS or public control channel.

| Method and path | Requirement |
| --- | --- |
| GET health | Protocol version only |
| GET ws with WebSocket upgrade | Start a challenge. Pairing and authentication run on this socket only |
| GET device and GET capabilities | device.read |
| GET telemetry/snapshot | telemetry.read |
| GET media/sessions | media.read |
| POST commands | Strict command.request envelope in application/json with explicit Content-Length and increasing per-session HTTP sequence. Returns completion or rejection |
| GET commands/{requestId} | Only the originating live session's bounded results |

HTTPS reads and commands except health require the session's Authorization Bearer token over pinned TLS. Keep credentials in memory. No standalone pairing POST, generic action path, SQL, shell or file operations. HTTP has a 120-request budget per ten seconds, 4 KiB headers, 16 KiB command body, and bounded socket timeouts. WSS limits frames to 40 per ten seconds per link, disables compression and drops slow connections. Default three concurrent links, configurable up to eight. The pairing registry holds 32 devices.

Implement Dial and Transport for a future provider, including bounded send, close and ordered receive notifications. Keep IdentityProvider and Target at each endpoint. An endpoint may instantiate both controller and target roles. Each direction must prove possession and receive its own scoped approval. This release ships a Windows target, an Android controller and a development controller. In-memory pairs, TLS loopback, specifically selected private LAN and existing private-network IPv4 are implemented. Future relay adapters must preserve authentication, audience, envelope, limits and freshness semantics without granting transit infrastructure command authority.

The Android 2.0.0-alpha.2 client reuses these envelopes. It advertises local-only battery information as unavailable for inbound queries. Telemetry may contain audio and brightness readings for this version only when the corresponding control permission is also granted. Legacy clients continue to receive the original shape. See [mobile security](../mobile/security.md) for identity storage, pairing and lifetime rules.
## Alpha.3 extension

See the [monitoring frame and permission guide](../mobile/monitoring.md). The desktop checks the negotiated session and the scope of each individual measurement before pagination or history lookup. The base protocol stays at v1. Throughput requires network.read on every path.
