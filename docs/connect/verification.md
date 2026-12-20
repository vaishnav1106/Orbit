# Phase 9 verification and acceptance

The [inventory](architecture.md) describes the baseline. Phase 9A–9F added package boundaries, v1 contracts, Windows trust, the authenticated engine, native service adapters and the Connected Devices page. Phase 9G covers developer tools, safety checks, measured performance and plans. The personal test guide and protocol describe what to exercise. This is a private integration candidate.

## Automated evidence

- Baseline 9d71b39 passed 64 Node tests. The expanded suite passed 73. It checks incompatible versions, strict and oversized messages, key persistence, unknown schema, approval, expiry, single-use tokens, invalid proofs, wrong identity key, issuer and leaf validation, live grants, disconnection, revocation, replay, stale readings, HTTP command deadline and timeout, limits, simulated controls and no command retry. Existing desktop tests remain enabled.
- TypeScript, production desktop and web builds passed. The isolated desktop test opened an off-by-default agent, rendered QR, matched codes, used real Windows secure storage, read live aggregate telemetry, requested a snapshot, revoked the client and stopped access. It also passed the older two-way WebRTC flow and offline reload. Automated consent clicks exist only in the disposable harness.
- Assistant, media, personalization (270 views at three sizes) and desktop performance runs passed. Whole-app performance in a separate run showed 5,529 ms fresh and 7,903 ms warm Home, 557.92 MiB visible and 552.68 MiB hidden working set. Startup and memory remain optimization areas.
- Run `npm run pack:win`, `npm run test:packaged` and `npm run verify:release` on the same clean revision. Check the generated manifest and hashes for that revision. The latter step creates the web ZIP, dependency inventory and SHA-256 list. These checks do not exercise a clean installation or establish publisher identity.

## Measurements on the owner's Windows laptop

Run `npm run test:connect-performance` after building. One production Electron main process hosted the actual agent, its existing native services and zero, one or three development clients. Test windows used an isolated profile. Each interval lasted about ten seconds after 2.5 seconds settling. CPU is main-process CPU time as a percentage of one logical CPU. RSS includes the main process and test clients. The Windows helper and renderer are separate. Bandwidth counts aggregate JSON update bytes before WSS/TLS framing, excluding connection setup, heartbeat and initial snapshots.

| State | CPU | RSS MiB | Updates | Bytes/s |
| --- | ---: | ---: | ---: | ---: |
| Access disabled | 0.46% | 156.0 | 0 | 0 |
| Listening, idle | 0.94% | 153.6 | 0 | 0 |
| One subscribed client | 0.61% | 155.7 | 4 | 285 |
| Three subscribed clients | 0.78% | 154.8 | 15 | 1,069 |

The idle CPU difference was +0.48 percentage points in this short run. Memory varied in both directions across repetitions. These samples cannot isolate a precise incremental cost. Eight local read-only snapshot requests with three clients took 74.5–188.1 ms, median 75.95 ms. An interrupted link reauthenticated and received a fresh reading in about 609 ms. An earlier rollback-journal run took 237.4–342.9 ms per read (median 253.35 ms). The chosen WAL mode retains synchronous FULL, a 128-page autocheckpoint and a journal size target. No extrapolation to physical networks or service capacity.

## Open acceptance gates

Follow the [eight personal test stages](testing.md). Check physical adapters and private networks, sleep, lock, hardware control readback, display hotplug, extended sessions and lost-device recovery. Review certificate renewal and key rotation, perform independent security assessment, and validate Windows installation, upgrade, rollback and removal on a clean machine. Signing, licensing, physical Android/iOS testing, mobile native agents and Internet coordination remain open. No high-risk remote operations were added.
