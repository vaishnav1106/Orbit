# Developer guide

Use Windows x64, Git, Node 24.12 and npm 11 with the Windows .NET Framework 4.x C# compiler. Use a fresh checkout, run `npm ci` and `npm run dev`. The Electron runtime and NSIS tooling need a network connection on the first build. No external AI runtime is required.

## Boundaries and packaging

| Area | Responsibility |
| --- | --- |
| src/main and native | Lifecycle, authorization, native measurements, playback integration, Windows speech and system actions, SQLite, recovery and manual release checks |
| src/preload and src/shared | Narrow command contracts, schemas, shared productivity engine, preference migration and validated device messages |
| src/renderer/src | Dashboard, Zustand stores, settings, productivity, assistant, media and Devices |
| mobile and renderer mobile | Standalone Vite entry. Web Locks limits writers, sql.js uses WebAssembly, IndexedDB holds the image and a service worker caches versioned static files |
| build and scripts | Build the C# helper, derive PNG and ICO from SVG, collect dependency notices, package and inspect artifacts |
| tests | Node tests, Electron renderer smoke tests, Windows executable lifecycle and resource samples |

Desktop uses Electron’s built-in node:sqlite. The browser engine has no access to desktop SQLite. There is no third-party SQLite binary to rebuild. The packaging configuration uses the installed, pinned Electron distribution and keeps the verified C# host outside ASAR. Electron-builder [NSIS](https://www.electron.build/docs/nsis/) supports the selected per-user installer and standalone launcher. x64 is the tested target. Portable also bundles the builder’s standard elevation utility but requests user execution and has no sign-in registration.

The desktop and web preload boundaries differ. Web pages use a local adapter, never Electron IPC. The service worker assumes a dedicated origin. Asset updates wait for existing clients to close. Deploy a complete build atomically and preserve the origin across upgrades.

## Reproduce and verify

```powershell
npm ci
npm run typecheck
npm test
npm run pack:win
npm run test:assistant
npm run test:media
npm run test:personal
npm run test:devices
npm run test:performance
npm run test:packaged
npm run verify:release
```

Run UI suites sequentially. Use an interactive Windows session. No lint script is configured. Playwright’s Electron driver was considered. The existing isolated Electron harness can exercise the real preload, file and loopback pages and WebRTC without opening a remote debugging port. A separate Windows test locates the packaged process, posts an ordinary close event to its own window, checks helper exit and reopens the database.

The package script regenerates notices, type checks, builds both clients and creates Windows files under `release/`. Regenerate icons only after changing the SVG with `npm run icons`. Run the verifier from the same commit. It validates archive membership, versions, native digest, fuses, icon resources, signing status and obvious private file patterns. It produces a web ZIP, npm CycloneDX JSON from the lockfile including build tools, SHA256SUMS.txt and manifest.json. The lockfile inventory spans more than the shipped Windows modules. The manifest records the source revision, build time, environment and tracked workspace status. Rebuild after source changes. Time, host and compiler inputs can change artifact hashes.

## Host the mobile files

Use a dedicated HTTPS site that you control. Serve the extracted ZIP with the index at its root, correct JavaScript, webmanifest and WebAssembly MIME types, no public writes or directory listing, and revalidation for sw.js. Keep keys outside this root. Alternatively, after `npm run build:mobile`, use the bundled read-only server.

```powershell
npm run serve:mobile -- <interface-IP> <certificate-chain.pem> <private-key.pem>
```

Replace the placeholders with your specific trusted network address and existing TLS files. Visit the matching DNS name on HTTPS port 8443. The phone must trust the certificate. Stop with Ctrl+C. No network settings change automatically. `npm run preview:mobile` is for loopback only. A private hosting test used loopback and a test-specific CA trust setting on the test client. No OS root was installed.

## Dependency maintenance

Review `npm outdated`, `npm audit` and `npm audit --omit=dev` together. The builder's transitive tar and semver dependencies are pinned to 8.1.10 and 7.8.6 to address advisories. Re-evaluate these overrides with each builder update. The local toolchain passed actual packaging, including archive creation. See [security notes](../SECURITY.md) for residual risk.
