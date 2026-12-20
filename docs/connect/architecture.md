# ORBIT Connect architecture and inventory

Phase 9 starts at 9d71b39. The existing npm lockfile is v3. No AGENTS.md was present. The checkout had no local edits. Windows x64 uses Electron 45.8.1, React, Vite, TypeScript, Tailwind, Zustand and Zod. Both production builds, type checks and 64 Node tests passed locally before implementation. The baseline [Windows job](https://github.com/vaishnav1106/Orbit/actions/runs/50636503177) also passed packaging, assistant, media, personalization, WebRTC and packaged launch checks.

| Existing component | Reuse and boundary |
| --- | --- |
| src/main/index.ts and preload | One process per profile, sandboxed windows, isolated context and typed main-frame-only IPC. Agent lifetime follows the main window |
| SystemMonitor and native/*.cs | Existing cached sample, independently refreshed drives and display state, verified native helper and validated writes. No second hardware poller |
| MediaSessions and Mixer | Windows session status and transport already have a main-process service. Renderer audio and assistant permissions remain independent |
| Assistant registry and automation | Borrow typed allowlists and explicit decisions. No remote route to workflow execution, AI, launcher or power |
| Personalization, productivity.sqlite | Keep schema 4 and its snapshot table checks intact. An independent Connect database prevents importing device trust from a productivity backup |
| Devices and mobile | Existing WebRTC page exchanges temporary invitations and files. It has no Connect authority. Keep this compatibility path and existing smoke tests |
| Packaging and tests | Keep root npm scripts, electron-vite entry points, NSIS, portable, ASAR fuses, Windows Actions and existing tests. Recheck the shipped dependency set |

Remaining release gates include signing, a distribution license, a clean machine upgrade and physical device coverage. The existing PWA is not a React Native agent. No prior persistent trust, Internet coordination service or Android system adapter was found.

## ADR 009 · Incremental modules

Use packages/protocol for transport-neutral Zod contracts and packages/sdk for client state and transport ports. Keep Node implementations in packages/sdk/node and the owner-controlled agent under src/main/connect. Desktop IPC types live in src/shared. The existing root lockfile, bundled renderer and production dependency collector stay authoritative. npm workspaces can become useful with a second independently built native app. Moving the desktop and mobile roots now risks resource paths and installer filters without enabling another actual app. TypeScript source imports enforce the same build checks without publishing private packages. No placeholder services.

## ADR 010 · Network and trust

Use built-in HTTPS with a small explicit route map, plus ws for WSS. Fastify has useful schema hooks but would duplicate a small fixed dispatcher and its Zod checks. No distributed data stores, separate service or additional runtime. The desktop explicitly selects an interface. Loopback is the initial selection. QR and manual exchange avoid unsolicited discovery and mDNS multicast. Existing private-network addresses can be selected without changing VPN, router or firewall settings. Separate peer reachability from application authorization.

A pinned public TLS certificate identifies the host. An Ed25519 challenge proves client key possession. Signed challenges bind to a specific pairing attempt or reconnect. No long-lived API bearer credential. Use the Windows secret store and a private, independently migrated registry. Peer metadata and capability claims alone never grant access. Grant individual approved scopes at the target. Default to no scopes and keep high-risk operations unavailable. See the protocol and threat model for limits.
