# Recovering ORBIT

| Symptom | Action |
| --- | --- |
| Window missing | Check the tray, open ORBIT again to focus the existing instance, then use window settings to restore normal bounds |
| Broken layout or renderer | Use the recovery dialog or run the executable with `--orbit-recovery`. Recovery bypasses stored appearance and device preferences. Reset only the affected settings after backing up |
| Database fails to open | Close all ORBIT processes normally. Check disk space, permissions and schema compatibility. Preserve the database and its matching sidecars. Review logs and use **Restore private backup** for your own validated schema 4 snapshot |
| Unsupported hardware | Check Windows device support first. Brightness depends on WMI or DDC/CI and the monitor. A missing helper or failed hash check disables native operations. Reinstall from a verified build |
| Media missing | Relink the original local files, reselect the player and check Windows audio output. A disconnected device may need reselection |
| Updates unavailable | Check connectivity, repository access and rate limits. A private repository can appear to have no public release. Retry or open the releases page. Never bypass Windows trust checks |
| Phone cannot install | Check HTTPS, browser support and free storage. A laptop’s loopback address is inaccessible from a phone. Wait for Offline ready. Close other tabs for the same site |
| Pairing stops | Use the same trusted network with peer traffic permitted. Check browser local network permission. Keep both pages visible, regenerate codes and use text if QR photos fail. Guest networks, VPNs and client isolation can prevent a direct session |

## Upgrade and rollback

1. Before upgrading, save a private snapshot and exit completely. With the app closed, copy the profile database and every matching WAL, journal and SHM file together to safe storage. Save original audio separately. Keep the previous verified program available.
2. Use the same Windows account and edition. Schema 1–3 upgrades create a private pre-migration copy before changing tables. A newer, unknown schema causes startup to stop. After upgrading, check projects, notes, playlists, workflows, permissions, themes and reminders.
3. If setup or a download is interrupted, discard the incomplete download and obtain a complete verified copy. Preserve any new data before rollback. Use the previous compatible application with its matching pre-upgrade backup. Older programs may reject a newer database.
4. For a failed restore, preserve any before-restore and restore-stage files. Do not merge them or overwrite originals. Use only a complete matching set while the app is fully closed. Keep an independent backup away from the profile.
5. Use **Settings → About → Save build diagnostics** for a minimal report. Never attach databases, private logs or screenshots with personal content to a public issue.
