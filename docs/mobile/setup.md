# Android build and signing

ORBIT Mobile is the separate React Native project in apps/mobile. Root npm run build:mobile still creates the earlier browser app. The Android app targets Android 16 (API 36) with a minimum of Android 10 (API 29), 64-bit ARM only. It has versionName 2.0.0-alpha.2 and versionCode 2000002. Increase the integer for every new installable build. The private package is com.orbit.controlcenter.mobile.alpha. Reserve a different owner-approved identity for any future public app.

## Windows development environment

1. Install Node 24.12 or another compatible 24.x, Git and a 64-bit [JDK 17](https://adoptium.net/temurin/releases/?version=17). Use the [Android SDK command-line tools](https://developer.android.com/studio#command-tools) or Android Studio's SDK Manager. Neither Android Studio nor an emulator needs to run. Install SDK Platform 36, Build Tools 35.0.0 and 36.0.0, Platform Tools, NDK 27.1.12297006 and CMake 3.22.1. Review and accept the SDK licenses. With the current Android CLI, invoke android sdk install with the quoted package IDs below. Earlier sdkmanager installations accept the same quoted package arguments and may require sdkmanager --licenses.
2. In a fresh shell, set JAVA_HOME and ANDROID_HOME for that process and add the JDK bin and SDK platform-tools folders to PATH. In this prepared workspace, use the first command below to load the ignored local tool cache instead. It does not change system settings. Use JDK 17 even if another Android Studio version bundles a different JDK.
3. Install independently at the desktop root and under apps/mobile using the committed lockfiles. The first Gradle build fetches the pinned wrapper and Android dependencies. Leave several GB free. On Windows, a short path is preferable if CMake reports object path issues.

```powershell
. ./apps/mobile/scripts/local-tools.ps1
# On a new machine with the current Android CLI and the SDK location configured
android --no-metrics sdk install 'platform-tools' 'platforms;android-36' 'build-tools;35.0.0' 'build-tools;36.0.0' 'cmake;3.22.1' 'ndk;27.1.12297006'
npm ci
npm --prefix apps/mobile ci --ignore-scripts
npm --prefix apps/mobile run typecheck
npm --prefix apps/mobile test
npm test
npm run build
npm run build:mobile
npm run test:devices
```

## Build variants

Run in apps/mobile/android using the [Android Gradle tasks](https://developer.android.com/build/building-cmdline).

```powershell
./gradlew.bat :app:checkDesktopInterop
./gradlew.bat :app:assembleDebug
./gradlew.bat :app:assembleRelease :app:bundleRelease
```

The interop task runs release unit tests first, then tests actual Kotlin proof signing, TLS, WebSocket consent, scoped telemetry and revocation against an isolated Node listener with simulated hardware. Run npm test in the repository root first. No phone is involved. From the root run node apps/mobile/scripts/check-release.cjs after assembly. Add --signed after creating the personal APK and AAB to verify the signature and bundle contents.

- Debug uses the debug key and .debug suffix. Output is app/build/outputs/apk/debug/app-debug.apk. Only this developer build uses Metro. Start npm --prefix apps/mobile start from the repository root, authorize USB debugging and run adb reverse tcp:8081 tcp:8081. Do not share the debug version.
- The release variant embeds the JavaScript and assets. The unsigned intermediate app/build/outputs/apk/release/app-release-unsigned.apk cannot be installed directly. From the repository root use the signing instructions below. A signed personal APK can launch with no Metro server, Expo Go, USB or Node on either phone.
- app/build/outputs/bundle/release/app-release.aab is intended for later store packaging. It is unsigned, is not a phone installer and must not be uploaded using the personal test key.

## Owner-controlled signing

From a Windows PowerShell session with the tool paths loaded, run these commands at the root.

```powershell
./apps/mobile/scripts/sign-personal.ps1 -PrepareOnly
./apps/mobile/scripts/sign-personal.ps1
```

PrepareOnly creates a private PKCS12 key once. The key is encrypted with a random password protected by Windows DPAPI for the current user under .orbit-signing. The second command signs the APK separately from Gradle and checks it with apksigner. The output is release/ORBIT-Mobile-2.0.0-alpha.2.apk. Do not send either signing file to anyone. Losing the key or the ability to recover its password prevents updating the installed app in place.

For an offline backup, use the original Windows account, a trusted local session and encrypted removable storage. Keep both ignored signing files and a recoverable backup of the DPAPI user profile. The DPAPI file alone will not work on a different Windows account. Before changing computers, use keytool with an owner-controlled secure password prompt and an encrypted backup destination to export a separately protected copy of the same signing key. Never put passwords in Git, terminal arguments, artifacts or build logs. Compare certificate fingerprints and test a restore before retiring the original machine.

Use the same certificate, application ID and a higher versionCode for updates. If Android reports a signature mismatch, stop and check the installed certificate. Uninstalling erases local trust. For any later public app, create a separate upload key in a restricted release environment, follow [Google Play App Signing](https://developer.android.com/studio/publish/app-signing), restrict distribution and retain recovery documentation. No public signing credentials are needed for this phase.
