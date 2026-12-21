# ORBIT Mobile monitoring and Desk Panel

## Private installation and pairing

1. Use the private Windows x64 alpha.3 setup or portable file with its own profile. Back up existing data and verify trusted hashes. Use the signed **ORBIT-Mobile-2.0.0-alpha.3.apk** for Android 10 or later on ARM64. The unsigned .aab is for a future signing and distribution workflow. It cannot be installed directly. Copy the verified APK privately to Files, approve the installer only for that source and remove the temporary permission afterwards. Upgrades require the same package ID and signing identity. Do not uninstall to resolve a signature mismatch without preserving the original profile.
2. In desktop **Devices**, select the trusted local or private interface. Enable that route and start Connect. Do not expose the port to the public internet. Pair each phone separately through its QR scanner or by pasting the temporary manual invitation. Confirm that both comparison codes match before approval.
3. Grant device.read and telemetry.read to use **Home → System monitor**. Check additional grants individually. Existing grants are preserved. Desktop **Settings → System** has separate local privacy switches for processes, remote process access, hardware information and history. Network throughput requires network.read for older clients too.
4. Use **Devices → Details → Permissions** to request a review. Changes need approval on the source. Use the desktop registry to disconnect, revoke or forget. End a paired session before moving to an untrusted network.

| Permission | Data allowed |
| --- | --- |
| device.read | Host identity, software version and supported controls |
| telemetry.read | Basic snapshots and ordinary monitoring measurements |
| hardware.read | Hardware inventory and model fields when enabled locally |
| network.read | Network category and throughput |
| process.read | Running applications when both process switches are enabled |
| history.read | Selected source aggregates where the corresponding category is authorized |
| alerts.read | Authorized incident details for visible source metrics |
| phone.share | Receive selected foreground phone data on this desktop only after the user enables sharing on the phone |

Audio, display and media access remain separate. Never approve an invitation on the basis of a name alone.

## Live use

Use the computer selector to change the active source. The current computer is the only control target. On the Monitor screen enable **Show this computer alongside others** to include it as a secondary card when viewing another desktop. Up to three extra read-only streams can show CPU, memory, battery and last sample alongside the primary connection. Remembered profiles have independent refresh and sharing preferences. Each source owns its database and rules. Devices do not exchange each other's history.

The monitor tabs show capability, units, quality and the selected page of measurements. Choose History, a time window and a specific reading. The computer returns at most 48 aggregate display points. There is no unlimited download. Alert delivery is available on an authorized live monitor or Alerts panel widget. Mobile notices require the phone notification preference and a rule with notifications enabled. The mobile quiet interval is 22:00–08:00 local time. OS delivery varies. Backgrounding closes sessions, including extra cards. There is no push service.

The optional phone switch shares the current device's software and model, charge, network type and thermal state. Android also supplies available memory, free storage, battery temperature, supported traffic totals and uptime. No process list is requested from a phone. On iOS the storage reading stays on the phone. Phone sharing ends on disconnect, revocation or manual opt-out. Desktop phone cards expire after 45 s without updates. The peer must enable sharing again after a new pairing.

In **Settings → Desk Panel** choose Performance or edit Custom. Add, reorder and remove tiles. The advanced tiles focus on the first reported GPU and disk, and up to four logical processors. Use the Monitor tabs for the full list. CPU history requests the last hour. Top processes requires process access. Computers shows opted-in secondary sources. Keep screen awake, dimming, night colors, low power and idle clock are optional. Static panels need careful brightness and timeout settings. Moving content cannot guarantee prevention of burn-in.

## Protocol and mobile builds

Connect v1 adds strict monitor.subscribe, monitor.cancel, monitor.snapshot, monitor.update, monitor.range, monitor.history, phone.update and phone.stop frames. Authenticated sessions retain target validation, sequence, expiry, TLS pinning, response size bounds and revocation. Subscription and history budgets limit bursts. A client gets a filtered initial page and then incremental readings. An inventory or scope change refreshes the page or cancels it. Queries use validated metric keys and time bounds. Older decoders receive their original grant vocabulary. The advanced UI currently requires a matching alpha.3 computer.

Run npm ci at the root and npm ci in apps/mobile. Use the steps in [Android setup](setup.md) with the existing SDK and Gradle versions. The [Android battery](https://developer.android.com/reference/android/os/BatteryManager), [thermal](https://developer.android.com/reference/android/os/PowerManager) and [network counters](https://developer.android.com/reference/android/net/TrafficStats) use platform APIs. There is no root requirement.

For iPhone and iPad, the shared React Native 0.86.3 project targets iOS 15.1 or later. Available scanning requires a compatible iOS 16+ camera and VisionKit support. Use manual pairing on other devices. [UIDevice](https://developer.apple.com/documentation/uikit/uidevice), Network and ProcessInfo supply public readings. The profile uses device-only Keychain material and authenticated encryption. URLSession validates the invitation CA, orbit.local identity and leaf fingerprint. The [Apple required reason declarations](https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacyaccessedapitypes/nsprivacyaccessedapitypereasons) need a final review before distribution.

On an approved Mac with Xcode, Ruby and Bundler, run the following inside apps/mobile.

```sh
npm ci
npm run typecheck
npm test
npm run bundle:ios
bundle install
cd ios
bundle exec pod install
xcodebuild -workspace OrbitMobile.xcworkspace -scheme OrbitMobile -configuration Debug -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

For interactive debugging run npm start from apps/mobile, select an iPhone and an iPad simulator in Xcode and launch the OrbitMobile workspace. A physical build needs an authorized team, bundle identifier and provisioning. Validate the Swift bridge, ATS handshake to a private IP with a pinned certificate, QR fallback, permissions, encrypted storage, orientations and background cleanup on the Mac and devices. Metro only validates the JS dependency graph. Windows produced no Xcode or signed iOS build.
