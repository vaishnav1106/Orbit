# Release checklist

Candidate series 1.0.0-rc.N. Keep package.json and the lockfile version aligned. Reserve 1.0.0 and the matching v1.0.0 tag until all acceptance checks and owner approval. Build from the exact clean reviewed commit.

## Local verification

- [x] Audit source, trust boundaries, workflows, migrations and dependencies. See [readiness](readiness.md) and [security](../SECURITY.md).
- [x] Type check, build, run unit tests, desktop smoke tests, WebRTC, offline and packaged lifecycle checks.
- [x] Produce Windows x64 setup and portable files, web ZIP, SBOM, manifest, notices and SHA-256 checksums.
- [ ] Recheck development advisories, install on a clean runner and verify the GitHub Actions result for this exact tree.
- [ ] Meet or explicitly accept measured startup and memory budgets and verify extended runtime stability.

## Manual acceptance on clean Windows x64

Use a disposable VM or spare computer as a standard user, with no developer tools. Record OS build, account type, hardware and results. Test offline without optional AI services.

- [ ] Check signature status and hashes independently. Test the per-user location picker, shortcut targets and icons, launch, setup, tray, explicit quit, optional sign-in and restart.
- [ ] Create tasks and notes. Verify focus, reminders, real sleep and resume, battery, network, storage, safe volume and supported brightness changes. Keep disruptive power actions on mocks.
- [ ] Import trusted audio, check seek, queue, playlist, mini player, external media and audio device disconnection. Soak playback and focus for several hours and record memory, CPU and leftover processes.
- [ ] Verify text and supported microphone and voice features, permission denials, workflow cancellation, high contrast, keyboard and screen reader use, themes and multiple displays.
- [ ] Upgrade from a previous compatible installation with a verified offline backup. Compare records, history, settings, workflows, themes, profiles and playlists. Exercise an interrupted download and a rollback on copies. Uninstall and confirm data survives.
- [ ] Verify Android and iOS web installation over a trusted HTTPS origin. Test QR photos, cross-browser pairing with Windows, Linux and macOS, file acceptance, loss of connectivity, offline relaunch and a site update. Verify independent local data on each device.

## Signing and updates

No certificate or signing service has been provisioned. A trusted Windows release needs a validated publisher, protected signing keys, timestamping and verification of the chain. Evaluate [electron-builder Windows signing](https://www.electron.build/v26/docs/features/code-signing/code-signing-win/) through SignTool and a suitable certificate or an approved managed signing service. Microsoft lists [Artifact Signing Basic and Premium](https://learn.microsoft.com/en-us/azure/artifact-signing/how-to-change-sku) at USD 9.99 and 99.99 per month before applicable overages. Verify eligibility and local pricing first. Other providers require quotes. Do not buy anything without owner approval. Reputation warnings can still occur. Sign the helper before generating its digest, then sign the application and installer before computing distribution hashes.

[Electron-updater](https://www.electron.build/docs/features/auto-update/) was evaluated for NSIS. Automatic installation is disabled because the candidate has no trusted publisher. No executable is fetched or launched by the check. Downloads, progress, cancellation and retry are handled by the browser. Before automating, require an authenticated feed, [signed update manifests](https://www.electron.build/docs/features/signed-update-manifests/), publisher verification, downgrade protection, interrupted-download tests, an explicit installation decision and a safe quit. Keep portable replacement manual.

## Owner controls

- [ ] Approve an ORBIT distribution license. Third-party notices alone grant no rights to ORBIT.
- [ ] Review signing, testing, [release notes](release-notes.md), privacy and the exact approved SHA-256 values. Obtain approval for a push independently from any tag or publication.
- [ ] Configure repository tag rules and required reviewers for the release-approval environment. Verify permissions and selected Actions versions. Do not assume review rules are configured by the workflow file.
- [ ] Run Windows checks. Main and pull requests use read-only permissions. A version tag runs packaging only. An optional manual dispatch on an existing matching tag can prepare a draft. The draft job verifies checksums and revision without checking out project code, then uses [gh release create](https://cli.github.com/manual/gh_release_create) with draft and tag-verification flags.
- [ ] Obtain separate approval for the exact tag and every publication step. Review the draft before any public release. Approve HTTPS hosting independently. No workflow publishes automatically.
