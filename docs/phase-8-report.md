# Phase 8 implementation report

**Decision — 1.0.0-rc.1 is an unsigned release candidate for private testing.** No public distribution license is present. Clean Windows installation, real upgrade and rollback, trusted signing, cross-device acceptance and owner authorization remain open. See [the acceptance checklist](release-checklist.md). No tag, remote push, release or hosting deployment was performed during preparation.

## Milestones

| Work | Evidence |
| --- | --- |
| 8A audit | [Feature status and initial risk register](readiness.md). Reviewed existing branch, history, README, native host, IPC, storage, renderer, packaging and workflows. No repository AGENTS.md, release workflow or project license was present at intake |
| 8B stability | Single-instance behavior, explicit recovery, restricted diagnostics and validated snapshots, pre-upgrade copy, functional Screen route, lazy UI, time-dependent clock and separate web client. Added Devices with limited, mutually approved sessions |
| 8C packaging | x64 NSIS, standalone launcher, portable profile separation, Windows helper hash, SVG source, seven ICO resolutions and PNG app assets |
| 8D release infrastructure | About metadata and manual release checks, artifact inspection, SHA-256, CycloneDX, read-only CI and controlled draft workflow. YAML parsed locally. Hosted Actions and a live GitHub release check were not executed |
| 8E QA | Automated results below. Gaps require target systems and a previous installer |
| 8F documentation | [User guide](user-guide.md), [developer guide](developer-guide.md), [privacy](privacy.md), [security](../SECURITY.md), [troubleshooting](troubleshooting.md), [contribution guidance](../CONTRIBUTING.md), [changelog](../CHANGELOG.md), [release notes](release-notes.md) and [notices](../THIRD_PARTY_NOTICES.md) |
| 8G acceptance | Pending owner review. No authorization inferred from earlier phases |

## Measurements

Windows x64 10.0.26300, AMD Ryzen 3 3250U with Radeon Graphics, about 21.94 GiB reported RAM. Node 24.12.0, npm 11.7.0, Electron 45.8.1. Same production-bundle harness with disposable profiles and hardware acceleration disabled. Timing runs from process launch to the Home clock. Fresh means an empty profile, without controlling OS caches. CPU and summed working sets include Electron processes and the native helper, sampled over five one-second intervals per visibility state. Shared memory may be counted more than once.

| Observation | Intake | Candidate |
| --- | ---: | ---: |
| Fresh Home | 46.86 s | 8.55 s |
| Repeat Home | 8.48 s | 5.31 s |
| Visible CPU | 0.20% | 0.29% |
| Visible working set | 536.12 MiB | 550.62 MiB |
| Hidden CPU | 0.21% | 0.16% |
| Hidden working set | 531.50 MiB | 543.09 MiB |
| Helper included in visible memory | 49.38 MiB | 49.43 MiB |
| First native response, two sample requests | 208.1 ms | 153.77 ms |
| First native response, two media requests | 623.86 ms | 516.37 ms |

A separate intermediate run took 31.36 seconds fresh and 6.66 seconds warm. Host load and caching vary substantially. These comparisons cannot establish a causal speedup. CPU met the initial goal. Fresh launch missed five seconds and memory exceeded 300 MB. Electron process overhead, the helper and loaded dashboard remain material. Optional panels are deferred. Hidden monitoring slows from 2 seconds in Balanced mode to 15 seconds, or 30 seconds in Lightweight. Further profiling should separate OS startup, native initialization and renderer allocation costs. A short hidden window test cannot demonstrate long-term stability or actual tray behavior.

## Test record

| Local command | Result |
| --- | --- |
| npm run typecheck, npm run build, npm run build:mobile | Passed. No lint script was configured |
| npm test | 63 passed, zero skipped. Includes IPC sender and arity, power and permission gates, workflow cancellation, credential isolation, shortcuts, timers, recovery, migration, backup and manual update state handling |
| npm run test:personal | 270 combinations across 15 routes, six themes and three viewports. Passed keyboard, contrast, clock boundaries, import, restart, recovery and corrupt preference checks. Theme median 27 ms and maximum 120 ms. Dashboard edit 20 ms and workspace change 29 ms |
| npm run test:assistant | Passed local commands, permission handling, scheduling and Windows credential round trip. Local plan and execution median 74.2 ms, maximum 155.2 ms. No live paid AI |
| npm run test:media | Passed isolated silent playback, import, seeking, privacy and mini player synchronization |
| npm run test:devices | Passed phone-sized browser layout, QR image import, real WebRTC, matching codes, denied and approved focus changes, task creation, file receipt and offline reload. One earlier run disconnected during compression. The test now reports more status and permits longer waits. Reruns passed. No physical-device claim |
| npm run test:performance | Completed fresh, repeat, visible and hidden runs |
| npm run pack:win and npm run verify:release | Passed x64 assembly and archive checks. Validated unsigned version resources, fuses, seven icon images, hashes, inclusion of the required native helper, absence of development server dependency and private file pattern checks |
| npm run test:packaged | Passed two real unpacked starts, single-instance handling, normal close, helper exit, persistence and a real portable start with separate database. These checks use a hidden Windows window, a fresh profile and no test IPC |
| Additional checks | Clean lockfile dry-run and HTTPS loopback serving with a test-only certificate passed. No system trust changes |

The large synthetic restore test seeded 3,000 tasks, 1,000 notes and 5,000 track metadata entries, restored a snapshot, checked the playlist and preferences and advanced the test clock four hours. This exercises storage and deadline logic. It does not measure navigation across that whole library or long-running playback. A disposable schema 3 fixture migrated with an intact pre-upgrade backup. Corrupt or incompatible snapshots were refused. The NSIS payload was inspected only. No clean Windows VM, previous installed edition, physical phone, macOS or Linux test host was available. Hardware writes, actual sleep, microphone, prolonged soak and uninstall remain manual.

## Security and distribution

Sandbox, context isolation, restricted IPC, native action checks and assistant policy remain enabled. The verifier checks embedded ASAR integrity settings and disables Node launch, environment and inspection fuses. Logs contain only bounded event metadata. Secret checks are pattern based and have limited coverage.

The production npm audit returned zero known findings. Development tools have 11 moderate findings, zero high or critical after targeted overrides. See [advisories and mitigations](../SECURITY.md). Older glob, rimraf, inflight and boolean remain in transitive tooling. Intake showed newer patch or tool versions. Existing runtime majors and the tested Electron pin were kept. Direct additions are sql.js, @types/sql.js, jsqr, uqr, electron-builder, @electron/asar and @electron/fuses as build-time packages. The web and desktop bundles include the required client libraries. No direct dependency was removed.

The verifier writes release/manifest.json and release/SHA256SUMS.txt with exact artifact names, bytes, hashes, source revision and signature status. The release directory is ignored by Git. Use [installation instructions](../README.md#install-and-connect). Windows downloads and installation are manual. The web ZIP is a static site, with desktop and mobile workspaces remaining independent. No public hosting is configured.

Local history starts at 9198fc0 with the separate clock change f1f32b4, followed by a3d3b12, f618a5f, f7e806f, ebf6ae8 and 3538448 for the audit through QA. Use `git diff --name-status 9198fc0 HEAD` for the complete added, renamed and modified file list. The final documentation revision is recorded in the release manifest.
