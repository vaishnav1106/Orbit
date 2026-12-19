# Local productivity workspace

## Daily use

- **Tasks** opens All tasks. Inbox contains open work without a project. Today
  includes completed tasks due today. Upcoming contains future dates. An open
  task becomes overdue at its due time or at the end of its local due date.
  Search includes title, description, tags, subtasks and project name.
- **Manual order** enables dragging in the list and board. Use the up and down
  buttons for keyboard ordering and the status menu to move between columns.
  Choosing a different sort preserves your manual order. Select Projects and a
  project name to see that project's tasks. Progress excludes archived tasks.
  Archiving a project leaves its tasks accessible in All tasks.
- **Repeating tasks** create the next occurrence on completion, based on the
  previous due date. Monthly tasks use the original day when possible, so a
  January 31 task falls on February 28 or 29 and then March 31. A reopened task
  cannot generate another successor, even after the first successor is deleted.
- **Notes** uses a folder name and comma-separated tags. All notes prioritizes
  pinned items. Recently edited sorts only by modification time. Preview
  renders GitHub-flavored Markdown with Marked and a DOMPurify allowlist.
  Raw HTML and embedded images are disabled. Click an HTTP or HTTPS link to
  copy its address. Choose Markdown or plain text before copying or exporting.
  The save dialog determines the destination. Exports include the note title.
- **Focus** offers Pomodoro (25 min), Deep work (45 min), Extended focus
  (60 min), Custom (30 min initially), Short break (5 min) and Long break
  (15 min). Customize each from 1 to 180 minutes. A paused timer stays
  paused across restarts. A running timer counts time while the app is closed
  up to its deadline. Only finished work sessions add to task focus time.
- **Calendar** uses local dates. Blue dots mark tasks, green dots mark events
  and reminders. Check Remind me on an event to add it to Reminders. Due
  reminders can be snoozed for ten minutes. The in-app alert works offline.
  Background desktop alerts depend on Windows notification support and settings.
  ORBIT installs no background service.
- **Routines** is a reusable daily checklist. **Habits** also supports marking
  the last seven days. A streak continues through yesterday until today's
  check-in. **Insights** groups each finished session by its end date, excludes
  breaks and counts task completions with known dates and daily check-ins.

## Persistence and recovery

Electron 45.8.1's bundled Node runtime passed an in-memory SQLite probe and a
production window test. The main process uses `node:sqlite` directly. This
avoids an additional native addon, ABI rebuild and unpack rule. Synchronous
transactions suit the single-user workload. Keep bulk operations out of the
main event loop if the dataset grows substantially. For local tests use a
Node version with built-in SQLite enabled, such as Node 24.

The file is `app.getPath('userData')/productivity.sqlite`. It is local and
unencrypted. For a backup, fully quit ORBIT including the tray and copy the database and
any adjacent WAL and SHM files together. The schema uses SQLite user_version,
strict tables, validated JSON records, separate row identity and manual order,
an import ledger, a unique recurrence ledger and a single persisted timer.
Transactions cover related changes. A newer unsupported schema is left intact.

Version 4 adds [personalization](personalization.md) alongside these records.
Profiles share one productivity database. Calendar week start, the new-task
priority, notification settings and the routine alert time live in Settings.
Version 3 adds [assistant storage](assistant.md) alongside these tables.
Checklist routines stay in records. Executable workflows live separately.
Optional command history can contain personal task names and results. Use
Clear conversation in Assistant to remove saved messages. Keep backup copies
private and omit the separate encrypted credential file.

Phase 2 stored tasks in `orbit.tasks.v1`. The renderer reads only its own origin,
imports valid records using their original IDs, and retains the original key.
The import ledger prevents resurrection after deletion. Missing creation dates
use import time. Completed legacy items have an unknown completion date until
reopened and completed again. Invalid legacy records trigger a warning.

Deletes and archives show Undo for 12 seconds. Archived tasks and projects
remain accessible. Deleted records become eligible for cleanup on a subsequent
start after 24 hours. Notes save after a 320 ms typing pause and flush on
navigation and normal window closure. The renderer waits for pending writes
before closing. If saving fails, keep the app open and export a copy before
retrying. An abrupt process termination can lose edits still pending.

Version 2 includes [the media library, playback preferences and any saved
listening history](media.md). The same database backup contains both domains.
Keep a separate copy of original audio files.

## Process boundaries

The sandboxed preload exposes typed productivity commands, note output and due
updates. The main process verifies the sender, main frame, URL and argument
count, then validates fields with strict Zod schemas. SQL statements and
database paths stay in main. Note output requires the focused window. The
renderer cannot supply the destination path. The main process checks scheduled
items and deadlines while the app is open. The renderer only displays the
remaining time. The existing Windows monitoring and power APIs stay separate.

Run `npm test` for transaction rollback, migration, recurrence, ordering,
note version checks, focus accounting, reminders, check-ins and Windows mocks.
Run `npm run build` for both TypeScript checks and the three production bundles.
