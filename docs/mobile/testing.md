# Personal mobile testing

## Install on both phones

1. Back up the desktop workspace. Check the provenance and hashes of the Windows setup or portable file and the signed **ORBIT-Mobile-2.0.0-alpha.3.apk** against the owner's release inventory. On Windows use Get-FileHash -Algorithm SHA256. Do not install unknown or altered files. Use one desktop profile consistently. Installed and portable builds store separate identities.
2. Check Android 10 or newer and 64-bit ARM support on both phones. Copy the same APK privately to each compatible test phone. Open it in Files, grant temporary installation permission to that source only if Android asks, tap Install, then turn the source permission off. Keep system protection enabled. No Expo Go, USB connection, Metro or cloud account is needed to use the personal release.
3. Alternatively, temporarily enable Developer options and USB debugging on your own phone. Accept only your laptop's authorization prompt. With one authorized phone at a time run the following from the root. Use adb -s followed by the intended serial before the subcommand if more than one device is connected. Do not include device identifiers in shared test reports.

```powershell
. ./apps/mobile/scripts/local-tools.ps1
adb devices
adb shell getprop ro.product.cpu.abilist
adb install -r ./release/ORBIT-Mobile-2.0.0-alpha.3.apk
```

For compatible phones with wireless debugging, use the Android Developer options pairing-code flow. Run adb pair with the pairing address and enter the displayed code in the prompt. Run adb connect with the separate debugging address if discovery fails. Disable debugging when done. This developer link is independent of ORBIT pairing.

## Pair on Wi-Fi

1. Connect the laptop and phone to the same trusted network without client isolation. Open ORBIT Desktop → Devices. Select the laptop's **Local network** adapter. Under Network & privacy settings check **Allow local network**. Leave QR discovery on. Click **Enable access**, check the address and port, and confirm. This computer is only for developer loopback tests.
2. Click **Pair new device**. Keep the code private. Open ORBIT Mobile and name the phone. Choose Remote or Panel on each device. Select Pair a computer, then Scan QR code. Grant camera permission only for scanning. If unavailable, privately transfer the entire short-lived manual invitation, paste it and clear clipboard history. Never send it to an external decoder.
3. Compare both groups of characters on both screens. Reject mismatches. In the desktop approval dialog select **View device & capabilities** and **Read system metrics** for monitoring. Optionally grant **Read playback state**, **Control playback**, **Change volume & mute** and **Change brightness** for the features you want. Confirm the local desktop prompt. Pair each phone separately with a fresh code. Do not reuse the first invitation.
4. Check the card on the desktop and laptop readings on Home. An unavailable metric shows a dash. Use Devices on the phone to change active computers. The current desktop is the preferred one. The phone can request a change. Only the desktop owner grants it.
5. Stop access when finished. Sleep, lock or quitting the Windows agent stops the listener. Re-enable access on the same adapter and port and reconnect. If a saved endpoint changes, remove the phone entry on the desktop and pair again.

## Private network

Use an existing approved private network only. On the desktop verify the adapter in the VPN UI, select that private address in Devices and enable **Allow private network**. The supported private IPv4 range is 100.64.0.0/10 and also includes carrier addresses. A matching prefix is not proof of VPN membership. Verify the network policy allows both peers, then repeat the normal approval flow. Test with phone Wi-Fi disabled and mobile data enabled. No VPN, firewall or router is configured by ORBIT. Avoid public port forwarding. For a blocked local test the owner can restrict Windows Firewall inbound TCP to the application, chosen private profile, adapter, port and known peer. Remove temporary exceptions after testing.

## Desk Panel

Open Panel from the bottom navigation. The system, performance, entertainment and minimal layouts use data from the selected computer and local clock. In Settings → Desk Panel, edit Custom using add, remove, move up or down, wide and graph controls, then save. Choose whether a disconnected panel shows the dashboard or clock, or exits. Touch the idle clock to return, use the exit button or Android Back to leave. The display can dim only for this window. Optional keep-awake lasts only in Panel. Follow the manufacturer's charging and temperature guidance, allow cooling and screen-off breaks, and stop if the device reports heat issues. Low power slows monitoring. No thermal or locking protections are disabled.

## Acceptance record

Record a separate pass, failure or unavailable result on each actual device. All rows require physical verification until recorded.

| Test | Expected |
| --- | --- |
| 1–3 Desktop install, APK install and activation | Correct profile, compatible APK launches independently, agent off by default |
| 4–6 QR, approval and registration | Both codes match, zero initial grants, one trusted card. Denial, expiry and invalid manual input create no trust |
| 7 Telemetry | Initial readings and updates match the desktop with timestamps. No stale value marked live |
| 8–10 Audio, display and media | Check low safe volume, mute, supported brightness and available media session controls. Restore original levels. Unsupported operations remain unavailable |
| 11–12 Panel and customization | Landscape, readable at device font scale, exit restores rotation and brightness. Saved custom order survives restart |
| 13–16 Wi-Fi interruption and recovery | Data clears, offline state displayed, bounded reauthentication on return, no repeated action. Repeat with background and automatic reconnect disabled |
| 17–18 Revoke | Desktop revoke immediately ends access and denies reconnection |
| 19–20 Second device | Both phones pair independently and update concurrently. Changing one device's grants leaves the other unaffected |
| Private mobile data | Only if a private route already exists. Verify connections and revocation with mobile data active |
| Real-device performance | Measure the sessions below and check manufacturer power saving, accessibility, heating and rotation |

Use the same network and screen brightness for each run. Record Android build, app version, charging state and measurement window locally. Measure five cold and five warm launches using adb shell am start -W with the package and activity. Use adb shell dumpsys meminfo for process PSS, Android Studio profiler for CPU and traffic, and dumpsys gfxinfo framestats for frame pacing. Compare idle Home, live Home and Panel for 15 minutes each. Compare battery level and OS battery usage over separate 60-minute unplugged sessions at the same brightness. Measure command acknowledgement and completion separately from a reconnect to the first fresh sample. Keep identifiers, system logs, real addresses, keys and scanned codes private.
For advanced monitoring, per-source grants, phone sharing and simulator setup see [Mobile monitoring](monitoring.md).
