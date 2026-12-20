# Using ORBIT

## Windows desktop

Use the [installation steps](../README.md#install-and-connect). Run the portable file from a trusted local directory. It extracts an application to temporary storage, needs no routine elevation and saves data in your Windows profile, away from the executable. Moving the EXE to a second computer leaves your data behind. Quit before replacing the file. Launch at sign-in is unavailable for the portable edition.

Use setup on Home to choose a look. Ctrl+K opens the command palette. The clock uses local time and bundled landscapes at 05:00, noon, 17:00 and 20:00. High contrast suppresses the photo. Select **Edit dashboard** to change widgets. The [personalization guide](personalization.md) covers layouts, keyboard controls, alerts and the tray.

- Use **Tasks** to plan work, switch between list and board and manage projects. Add a note in **Notes**, check the save indication and export important writing. Start or pause a timed session under **Focus**. Use **Calendar** for events and **Reminders** for alerts. See [productivity](productivity.md).
- Use **Music** to import files and choose a player. Keep original audio files. Volume, brightness and power controls affect the real computer. See [device limits](windows.md) and [media controls](media.md).
- Try “Show today’s tasks” in **Assistant**. Review the proposed operation. [Voice, automation and model access](assistant.md) are optional.
- Closing can hide ORBIT if you enabled the tray option. Select **Quit ORBIT** from the tray to stop all services.

## Install the web workspace

The web package requires an owner-operated site. The ZIP contains static files. Do not open index.html directly. The [developer guide](developer-guide.md) explains private hosting.

1. Use a current browser and visit the exact trusted HTTPS address. Avoid private browsing. Install before entering important data. Home-screen apps and browsers can have separate storage.
2. On iPhone or iPad, open Safari, select **Share → Add to Home Screen**, enable **Open as Web App** if offered and tap **Add**. See [Apple’s instructions](https://support.apple.com/guide/iphone/turn-a-website-into-an-app-iph42ab2f3a7/ios).
3. On Android, use **More → Install on this device** when available, or the browser’s **Install app** or **Add to Home screen** option. For a Windows, Linux or Mac laptop, use the site in a compatible browser or its install command. [Installation support varies by browser](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).
4. Open the installed app online and wait for **Offline ready**. Keep the app open for reminders. Data lives locally for that site and browser profile. Clearing browser storage or uninstalling may remove it. Export important notes separately.
5. **More** contains Focus, Calendar, Reminders, Habits, Routines, Insights, a local audio picker, Appearance and a small offline command set. Try “Open Focus” or “Task summary”. Browser audio uses a file you select. Windows hardware, native voice, external player integrations and desktop automations require Windows.

## Quick share on a trusted LAN

For the separate Windows Connect agent, use the [Connect testing guide](connect/testing.md).

1. Connect both devices to the same private Wi-Fi. Open **Devices → Quick share** on desktop and **Devices** on the web app and keep both pages visible. Use **Create invitation** on the device whose workspace you want to share.
2. On the second device, choose a clear QR photo or paste the invitation text. Select **Join device**. Return its reply by QR image or private text and select **Connect reply** on the first device. Transfer the text through a trusted channel if a camera creates an unsupported image format. Treat both codes as private.
3. Compare the eight characters directly on both screens and approve on both only when they match. Invitations expire after three minutes. If anything looks wrong, disconnect and start over.
4. The host shares focus status, current media title and up to 12 open tasks. Windows also shares CPU and memory percentages when available. The guest can request a new task, complete a listed task, start or pause focus, or operate the selected player. The host chooses **Allow once** or **Decline** per request. Web hosts offer play and pause only.
5. Either side can offer one file at a time, up to 8 MiB. Accept explicitly and select **Save**. Use simple filenames and the listed extensions. Treat files as untrusted even after pairing. No file is automatically opened. There is no background synchronization, screen sharing, remote shell or remote power control.
6. Choose **Disconnect** or leave Devices. Sessions expire after 30 minutes. Pair again after interruption. A new pairing does not merge the two databases.

## Back up and recover

Save notes and dashboard edits first. In **Settings → Backup and restore**, choose **Save private snapshot** and a new filename. Store the unencrypted SQLite copy privately. Include separate backups of audio files. A personalization JSON is only a subset of settings.

To restore your own trusted schema 4 copy, choose **Restore private snapshot** and confirm the replacement and restart. It restores permissions, registered destinations and enabled workflows, which can run at startup. The old database is retained under a unique before-restore name. Review restored settings immediately. Earlier schemas need a compatible migration path. Never mix database sidecars between copies. See [recovery and rollback](troubleshooting.md).

For installed updates, check **Settings → About**, examine the release notes, back up, verify the build and quit before installing. Windows **Settings → Apps → Installed apps** manages removal. The installer is configured to retain app data. Back it up first and disable any opt-in startup registration before uninstalling. Earlier build behavior and removal still require a clean machine test.
