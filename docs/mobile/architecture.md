# ORBIT Mobile architecture

For the alpha.3 monitoring extensions, shared UI, device-specific preferences, secondary read-only streams and native Apple target, see [mobile monitoring](monitoring.md). The original Phase 9 audit and Phase 10 design follow.

## Phase 9 audit

At 46f4049 the checkout was clean. No AGENTS.md, 2.0 branch, existing Android project or release tag was present locally. The remote had main and phase-9/connect. Work branches from the latter to preserve the Windows 1.0 history. Baseline TypeScript, desktop and web builds, 73 tests, encrypted desktop pairing and the legacy WebRTC smoke passed. The existing root app uses npm, Electron, a private SQLite trust database with Windows protected keys and a small TLS 1.3 WebSocket server. Authentication and authorization live under src/main/connect. There is no independent security package. Desktop CI and the release workflow build Windows and the PWA.

The v1 envelopes, consent checks, session deadlines, command IDs and SDK lifecycle are reusable. Node's socket, private key and file adapters cannot run on the phone. The client needs injected secure UUIDs and a portable UTF-8 byte check. Media reports opaque session IDs and status only. Master audio and display controls need permission-scoped current levels. The server cannot open a reverse channel to request Android controls. No inbound phone server is required.

## Mobile decisions

Use a separate npm lockfile in apps/mobile, shared TypeScript source from packages, Kotlin platform adapters and the ordinary [React Native Android build](https://reactnative.dev/docs/integration-with-existing-apps). The 0.86.3 template matches React 19.2.3, Gradle 9.3.1, Kotlin 2.1.20, SDK 36, NDK 27.1.12297006 and JDK 17. We chose a matched stable set to target Android 16. Compile only arm64-v8a for personal testing with minimum Android 10 and system TLS 1.3. Recheck [the support table](https://reactnative.dev/versions) and Android requirements before distribution.

An [Expo development build](https://docs.expo.dev/develop/development-builds/introduction/) can include native modules. Expo Go cannot include this custom trust bridge. Expo Router, Camera, SQLite and SecureStore would introduce another native build layer here. The Android project already needs custom TLS, window control and identity signing. Prefer direct Android APIs, an embedded QR decoder and small versioned atomic records over a relational database for the bounded registry. Keep the existing desktop and web npm scripts unchanged.

React Native, React, Zustand, safe-area-context, Slider and SVG use MIT licenses. Lucide React Native uses ISC. Zod validates shared messages. Use TypeScript navigation and explicit back destinations without public intent routes. Theme tokens and StyleSheet are adequate without NativeWind. Avoid Reanimated and Gesture Handler for always-on charts. Button-based move controls keep layouts usable with TalkBack and avoid long-press conflicts. Sketches and product art derive from build/orbit.svg.

Review each included dependency and bundled notices again before public distribution. Desktop and mobile communicate directly. There is no Expo account, paid service, cloud registration, notification listener, remote shell, input service or file server.

## Dependency and test review

The Android lockfile uses React Native 0.86.3 and its matching Gradle and Metro plugins, React 19.2.3, TypeScript 5.9.3, CLI 20.2.0, Zustand 5.1.0, Zod 4.6.7, Lucide 1.94.0, SVG 15.16.2, safe-area-context 5.11.1 and Slider 5.2.2. The Babel namespace transform is needed by Zod. Native integration uses OkHttp 4.12.0, ZXing embedded 4.3.0 with core 3.5.4 and Bouncy Castle 1.84. Review MIT, ISC, Apache 2.0 and Bouncy Castle notices and all transitive licenses before distribution. The Windows notices cover the desktop build only.

The CLI update removed the XML parser audit findings. npm audit still flags four moderate entries in one mobile dependency chain through SVG, css-select and css-what. The SVG release requires css-select 5, which expects css-what 6. The [patched selector parser](https://github.com/advisories/GHSA-4x64-245j-54h4) crosses major versions. Avoid an incompatible override. Mobile uses only bundled icon components and no CSS or SVG input from users, QR codes, desktop peers or the network. Recheck the production source map and audit before adding SVG artwork or distributing builds.

Node's test runner with tsx covers isolated state and contracts. Android unit tests use JUnit. The Kotlin JVM fixture and desktop harness exercise real TLS and the mobile signing implementation with ephemeral identities. React Native Testing Library is suitable for later component tests with mocked bridges. Real Android camera, system dialogs, orientation and Keystore behavior need instrumentation or physical tests. Keep the physical acceptance matrix separate from automated results.
