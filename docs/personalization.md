# Personalizing ORBIT

## Getting started

The optional welcome card appears on a new installation. You can enter a name,
pick a theme, select or create a workspace, adjust density and choose an assistant
style. Finish or skip to dismiss it. **Settings → General → Reopen setup** makes
the same choices available later. No accounts, cloud keys or downloads are
required. Windows login, voice capture and global keys have separate controls.

Use the search box in Settings to find a category. Press Enter to open the first
match or Escape to clear the search. The gear button remains available when the
sidebar is collapsed. Some settings take you to a dedicated editor such as the
workflow builder. The same productivity, media and assistant stores supply both
the original pages and the settings panels.

## Appearance and contrast

Orbit Dark is the default. Pure Light, AMOLED, Cyberpunk, Ocean and Forest are
also built in. Choose **Manual**, **Windows** or **Schedule**. Windows follows
[Electron nativeTheme](https://www.electronjs.org/docs/latest/api/native-theme). Schedule compares local time with
two distinct times every 30 seconds and on resume. Either period can cross midnight. A workspace override takes
priority. Clear that override under Dashboard to see the global selection.

The ten source colors in `src/shared/personal/theme.ts` retain the supplied
palette values. Missing secondary, border and status colors were filled in.
The token generator derives surfaces, hover and active states, readable text,
muted text, accent ink and foreground, information, chart series, focus rings,
track, spacing, control size, shadow, typography and radius. It adjusts ink
toward black or white to target the [4.5 to 1 text contrast threshold](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).
The Pure Light accent is adjusted from #4F63C9 to #4C5FC1 to maintain
contrast on the sidebar. The preview shows source values.

The Home clock follows local time. Its lake panorama changes to sunrise at
5 AM, daylight at noon, sunset at 5 PM and moonlight at 8 PM. These four
scenes work offline and need no location access. High contrast uses a solid
surface to keep the time legible.

Tailwind exposes fallback tokens in `styles.css`. The renderer applies CSS
properties to the root element before loading the workspace and changes them
in place. The mini player receives resolved properties through a private
preload listener. Windows owns the native frame, file dialogs and system toast
appearance. Switching app themes never changes Windows appearance.

Choose **Create theme** or **Duplicate theme**, then edit with the native color
picker or six-digit HEX fields. Review the preview and contrast warnings. Use
a unique name and readable primary text on each major surface. Save up to 32
themes. Select a custom theme to rename, export or delete it. This is an example
of the complete version 1 theme file.

```json
{
  "format": "orbit-theme",
  "version": 1,
  "theme": {
    "id": "Night sky",
    "name": "Night sky",
    "tokens": {
      "bg": "#0C1017", "sidebar": "#0F131C", "card": "#171D29",
      "accent": "#8B9DFF", "primary": "#F4F6FF", "secondary": "#A1AABA",
      "line": "#272E3B", "success": "#65CBA3", "warning": "#F5B971", "error": "#F87171"
    },
    "radius": 12,
    "density": "Comfortable"
  }
}
```

Every color is required. Radius runs from 0 to 28. Density is Compact,
Comfortable or Spacious. Use the global accent, widget gap, sidebar width,
system font, font size, text scale and animation controls to refine the
interface. No remote fonts, resources, CSS or scripts are loaded from a file.

## Home and workspaces

Choose **Edit dashboard**. Search or filter the widget catalog. Drag a card
onto another to move it, or use Earlier and Later. Resize at the lower corner
or expand Configure and use the labeled width and height sliders with the
arrow keys. Hide keeps the configuration. Restore brings it back. Removing
a card only changes the draft. Save commits the ordered layout, and Cancel
abandons it. Reset replaces the draft after confirmation.

The shared widget definitions and renderer registry pair each type with its
metadata, capability checks, configuration and renderer. An ordered layout
contains 1–32 items. Each has a UUID, kind, width in six-column units, height
from 1 to 3, hidden flag and a strict config object. Height sets minimum space
so content can grow. CSS grid places cards without overlap. At container widths
below 920 px narrow widgets expand to half width. Below 660 px they stack.
Hidden widgets stay unmounted. React Activity pauses dashboard effects while
other pages are active. Native polling, playback and focus sessions are shared.

| Group | Available widgets |
| --- | --- |
| Essentials | Clock and date, Greeting |
| System | Quick controls, System health, CPU, RAM, Battery, Storage, Network, Volume, Brightness |
| Productivity | Focus, Today’s tasks, Upcoming tasks, Agenda, Reminders, Quick notes, Habits, Routines, Productivity |
| Media | Now playing, Audio mixer, Listening, Music library, Sleep timer, Mini player |
| Assistant | Assistant, Quick commands, Applications, Workflows |

Each workspace has a unique name and ID, icon, description, optional theme
override, layout, navigation and optional app key overrides. Create up to
16. Set a default at launch or use the last workspace. Daily, Coding, Study,
Entertainment and Minimal are optional editable starting points. Select an
existing project or player in Configure to tailor the task and media cards.
Templates never create project records or start playback.

Pin, reorder, hide or restore pages in Navigation. Home and Settings remain
available. Add references to previously approved destinations or enabled
workflows. A reference without a matching local record cannot launch anything.
Switching workspace leaves the underlying data, history, playback and timer
intact. Finish any layout draft before switching.

## Keyboard, assistant and window

Use **Keyboard shortcuts** to record local keys, unbind with Backspace, cancel
with Escape and reset individual bindings or the draft. Save the draft to apply.
Use Ctrl with a letter or digit and optionally Shift. Reserved or duplicate keys
are rejected. Most shortcuts suspend in editable fields. Ctrl+K opens the
palette by default.

| Default | Action |
| --- | --- |
| Ctrl+1 through Ctrl+7 | Home, Tasks, Notes, Music, System, Assistant, Settings |
| Ctrl+Shift+F or P | Review start or pause focus |
| Ctrl+Shift+T or N | Create task or note |
| Ctrl+Shift+W | Cycle workspaces |
| Ctrl+Shift+B | Toggle sidebar |
| Ctrl+Shift+D | Open or close the layout editor |

Global keys are opt-in. Ctrl+Alt combinations cover show/hide, mini player,
playback, mute, volume, Assistant and push to talk. Ctrl+Alt+Shift workflow
bindings are configured in Routines and listed in Keyboard shortcuts. Conflicts
may also arise from other software. ORBIT reports registration failures and
releases owned keys during shutdown.

[Electron globalShortcut](https://www.electronjs.org/docs/latest/api/global-shortcut) handles activation. Voice brings
ORBIT forward to receive key release, subject to the existing microphone
permission. If Windows does not deliver release to the focused window, use
Finish listening. One command is bounded to 15 seconds. The Assistant page
also has a Hold to talk button. The assistant supports Orbital core, Minimal
pulse, Digital waveform and Static icon. Greeting, accent, suggestions,
display names, preferred voice, rate and style do not authorize actions.

Window settings cover restored bounds and maximization, compact mode, pinning,
opacity from 80 to 100 percent, and optional [tray integration](https://www.electronjs.org/docs/latest/api/tray).
Bounds are clamped to an available display. A missing tray falls back to
normal minimize or close. **Quit ORBIT** ends the session. Reminders and
workflows cannot run after quit. Tray commands for focus and pausing media
open a review. Login requires a packaged Windows build and a separate
[login item](https://www.electronjs.org/docs/latest/api/app) confirmation. ORBIT uses the native
[BrowserWindow frame](https://www.electronjs.org/docs/latest/api/browser-window) with standard window controls.
Custom title bars and optional Mica or acrylic effects are deferred. An
opaque fallback works without compositor support.

## Accessibility, localization and alerts

Use Tab, Shift+Tab, Enter, Space and Escape with labeled controls and modal
dialogs. Try high contrast, a stronger focus indicator, reduced motion and
90–150 percent text scaling. Windows high contrast and reduced-motion
preferences are respected where available. Screen reader and mixed-DPI
validation still require human review.

English is the only interface language. The shared message catalog supplies
English fallback and region-aware helpers for dates, times, numbers and
relative times. Choose US, UK or Indian English. Speech recognition is
configured separately. Existing strings are being moved to the catalog
incrementally. Malayalam and Hindi need script, font, wrapping and native
speaker review. German needs expansion and terminology review. None is
listed as translated or downloaded.

Notifications include opt-in categories, quiet hours, sound, snooze, recent
history and clearing. Quiet hours can cross midnight and silence matching
events. They never dismiss safety dialogs. Assistant suggestions are inline.
Media alerts cover sleep timer expiry. The device store bounds history at 80,
snoozes at 16 and deduplication IDs at 300. Alert content may include private
titles. Only the first three alerts in a 30-second batch receive immediate
delivery through the alert center. Time-based task, calendar and routine checks
use a 15-minute lookback. Existing explicit reminders use the productivity
scheduler.

Balanced targets two seconds per foreground system sample. Lightweight targets
six seconds and reduces animation, visualization and background monitoring.
Detailed targets 1.5 seconds and shows extra Home charts. Widget intervals
throttle the view of the shared sample. Reminder and automation schedules are
independent. Hardware availability and response times affect actual sampling.

## Storage, sharing and recovery

SQLite schema 4 adds a single validated JSON preferences row and a separate
device table in the existing migration transaction. The latter stores window
bounds, assistant accelerator assignments and recent alerts. A fresh database
offers onboarding. Earlier databases skip it, including recognized legacy
task storage. Older version 1 preference snapshots with a top-level layout
migrate into the first workspace. Additive fields have defaults. Unknown or
invalid snapshots fall back to safe defaults. UI preferences usually save
after 180 ms. Committed layouts and workspace switches save immediately.

Use **Backup and restore** for native JSON file dialogs. Themes use Appearance.
Personalization files have format `orbit-personal`, version `1`, a case-sensitive
`kind` and a matching `data` object or array.

| Kind | Scope on import |
| --- | --- |
| Workspace | Adds a new ID and switches to the imported profile. Edit the proposed name to resolve conflicts. |
| Layout | Replaces only the active layout. |
| Settings | Replaces global appearance including custom themes, options and local application keys. |
| Configuration | Replaces the full personalization record, including profiles, greetings, suggestions, window behavior and local keys. Setup stays complete. |

Review the preview before applying. Replacements require confirmation.
Theme imports open as editable drafts with fresh IDs. The main process checks
the sender, top frame, exact URL, argument count, extension, file size, schema,
version, value bounds and field allowlists. Theme files are limited to 32 KiB
and other files to 2 MiB. Unsupported fields are rejected. No SQL, arbitrary
paths, code, shell commands or general file API cross the preload bridge.

Exports exclude credentials, private records, microphone recordings, history,
native shortcut registrations, login, permission grants and actual approved
destinations. Names and descriptions may identify you. Configuration also
contains personal greeting and command text. Review it before sharing.
No filter can identify every secret someone types into a label.
Back up the full private database separately using [these steps](media.md).

Reset an individual category or reset all personalization after confirmation.
The latter removes custom profiles and themes, clears assistant global
assignments and restores the normal window. Media bindings, workflows,
permissions, Windows login and application records have independent controls.

For recovery run `.\node_modules\.bin\electron.cmd . --orbit-recovery`
after building, or set `ORBIT_RECOVERY=1` for a development launch. This skips
stored appearance, profiles, assistant key assignments and bounds on startup.
Saving personalization replaces the stored record. Quit without saving to
leave that record in place. Recovery does not repair a damaged SQLite file.
