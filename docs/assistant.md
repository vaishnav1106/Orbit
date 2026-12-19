# Using ORBIT Assistant

Type one command in Assistant, Home or Ctrl+K. Check the proposed action,
resolved target and parameters. **Run action** authorizes the preview for
one use within 90 seconds. A separate Windows prompt may follow. Cancel
discards the preview. A new command replaces the pending preview. Read the
result in the conversation before relying on a change.

## Command examples

| Area | Examples |
| --- | --- |
| Audio | “Read volume”, “Set volume to 50”, “Increase volume by 10%”, “Mute my computer”, “Unmute” |
| Display | “Read brightness”, “Decrease brightness by 10”, “Set brightness to 60” |
| Health | “Check CPU usage”, “Check RAM usage”, “Is my battery running low?”, “Free storage”, “Network activity”, “Hardware information”, “System uptime” |
| Power | “Lock Windows”, “Sleep Windows”, “Restart Windows”, “Shut down Windows”. Save work before approving. |
| Tasks | “Create a task File report tomorrow”, “Show today's tasks”, “List upcoming tasks”, “Search tasks for report”, “Complete task File report”, “Create a project Studio” |
| Notes | “Create a note Agenda: Discuss next steps”, “Search notes for Agenda” |
| Time | “Start a 25 minute focus session”, “Pause focus”, “Resume focus”, “End focus”, “What time is it?” |
| Calendar | “Create an event Planning next Monday at 6 PM”, “List upcoming events”, “Show calendar tomorrow”, “Remind me to stretch in 30 minutes” |
| Activity | “Routine progress”, “Complete habit Read”, “How much focus time have I completed?”, “What should I work on today?”, “What is my next deadline?”, “Give me today's summary” |
| Music | “Play music”, “Pause music”, “Resume playback”, “Next track”, “Previous track”, “What music is playing?”, “Select session Player”, “Play playlist Study”, “Search music for piano” |
| Mixer and player | “Set Player volume to 30”, “Mute Player”, “Open mini player”, “Start sleep timer for 30 minutes”, “Cancel sleep timer” |
| Approved targets | “Open Calculator”, “Open Visual Studio Code”, “Open Chrome”, “Open File Explorer”, “Open my coding workspace”, “Run workflow Morning Routine” |

English intent matching runs locally. The parser accepts common aliases,
polite prefixes and equivalent volume phrases. An adjustment is in percentage
points, clamped to 0–100. “Turn down the volume” needs an amount. Dates
resolve in the local time zone. Next week means seven days later. Tomorrow
morning needs an exact time. Use an unambiguous name and restate the complete
command after clarification. Duplicate task or session names need resolution.
Multiple displays can be targeted by name in the workflow editor.

Recommendations and counts come from existing records. An empty session list,
missing hardware support or an unavailable endpoint may prevent an action.
Playback controls use the selected player's advertised capabilities.

## Permissions and history

Settings has 16 permission categories. Disabled denies access. Ask every time
requires a native prompt. Allow low risk permits supported low-risk operations.
Power operations require a foreground request, an assistant confirmation and
the existing power dialog. Voice alone never authorizes one. There are no
registry tools for general shell commands, script execution, bulk deletion,
backup restoration or permission changes.

Home shows permitted daily counts and at most one current suggestion. Dismiss
suppresses its category for 24 hours. Snooze lasts 30 minutes. Disable hides
the category until restored. No settings are adjusted automatically. Calendar
focus suggestions use a nearby event with the word “focus”. They do not start
a timer. Task and system suggestions require corresponding low-risk read access.

Personal preferences control nicknames, English date/time format, concise or
expanded results, default focus duration and shortcuts for a registered editor,
folder, workflow and local playlist. Clear a field and save to remove it.
Reset restores personal defaults. Speech, destinations, AI and permission
rules are managed separately.

Conversations normally remain in memory, capped at 80 entries. Enabling
history retains recent recognized commands and results locally. Note commands,
model inputs and workflow results are excluded from saved messages. Other
results may include private names. Never enter secrets in commands, workflows
or preference fields. Clear conversation deletes saved messages. Clear action
history clears action and workflow logs. Activity entries store time, action,
origin and status. Run summaries also retain workflow names. Limits are 200
actions, 40 workflow runs and 80 messages. The latest 50 actions appear in
Assistant. Retention is 1–90 days, initially 30, pruned on load and changes.
Existing backups and database sidecars may still contain deleted data.

## Windows voice

In Settings, grant microphone access, select an installed English recognition
language and allow desktop microphone access in Windows. Hold **Hold to talk**
with a pointer or Space, or use the mic button to start and finish one command.
For Ask every time, use the toggle so you can answer the prompt. Recognition
stops on cancellation, loss of window focus, completion or the 15-second limit.
Check partial text and review low-confidence transcripts before submitting.

The shared Windows helper uses [System.Speech recognition](https://learn.microsoft.com/en-us/dotnet/api/system.speech.recognition.speechrecognitionengine)
and [speech synthesis](https://learn.microsoft.com/en-us/dotnet/api/system.speech.synthesis.speechsynthesizer)
when the .NET Framework assembly is installed. TTS can be off, voice-only or
enabled for responses. Select an installed voice and its rate and volume.
Pause, resume and stop are available during playback. Listening silences
speech first. TTS volume is independent of Windows master volume. ORBIT saves
no audio and sends no microphone stream to a provider. A transcript is text
and may be saved if command history is enabled.

Text works without a recognizer. Windows voice packs vary by PC. Chromium
speech was unsuitable as a guaranteed offline dependency. Bundled offline
models and cloud speech would add model distribution, runtime or consent
requirements. An always-on recognizer has no validated low-overhead wake-word
profile here, so wake-word monitoring is deferred. Malayalam is unverified.

## Approved destinations

Open Settings → Approved destinations. Select a discovered application, pick
a local folder or enter a public-form HTTPS URL. Give it a unique name and
optional comma-separated aliases. Review the actual location in the native
prompt. Keep confirmation on for each launch when appropriate. Forget and
re-register to change a target. Verify websites yourself, including redirects.

Discovery checks specific installation paths for Calculator, File Explorer,
Notepad, Visual Studio Code, Chrome, Edge, Firefox and Zoom. Availability
depends on path, version and signer. It does not crawl the disk. Main checks
the canonical path and expected publisher with offline
[WinVerifyTrust](https://learn.microsoft.com/en-us/windows/win32/api/wintrust/nf-wintrust-winverifytrust).
System32 Calculator and Notepad can also be confirmed as
[Windows protected files](https://learn.microsoft.com/en-us/windows/win32/api/sfc/nf-sfc-sfcisfileprotected).
Offline checks omit online revocation checks. Unsupported installations,
elevated sessions, executable arguments, scripts, UNC paths and arbitrary
downloads are refused. HTTPS targets exclude credentials, IP literals and
nonstandard ports. Windows accepting a launch does not prove a window opened.

## Workflows

1. Go to Routines → Automation workflows below your daily checklist.
2. Choose New workflow or edit a disabled template. Coding, Study, Morning,
   Night, Meeting and End-of-Day templates are starting points. Register
   aliases, select your own amounts and change example names first. Add
   playlist or pause steps if desired.
3. Add registry actions, fill required fields, choose conditions and per-step
   delays. Use arrow buttons to reorder. Conditions run or skip one step.
   Choose Stop or Continue for failures.
4. Dry run validates inputs and lists the plan, permission gates and known
   capability problems without dispatching actions. It cannot guarantee
   future device availability. Review the saved configuration and enable it.
5. Use the play button, Save and review run, a text command or voice command.
   Pause applies between actions and during delays. Cancellation prevents
   subsequent steps. Changes already made cannot always be reversed.

Limits are 48 destinations, 48 workflows, one run at a time, 12 steps, 60
seconds per delay, 180 seconds total delay and a five-minute cancellation
deadline. A native operation already underway or an open dialog may outlast
that deadline. Nested workflow actions are rejected.

Additional triggers require explicit enablement and native approval when
saving. Choose local time and weekdays, Ctrl+Alt+Shift plus a letter, focus
start/completion, a downward battery threshold crossing or AC connection
changes. Keyboard conflicts are shown in Routines. The scheduler checks the
shared monitor and timer every ten seconds only when needed. A resumed focus
session counts as a start. Brief state changes between samples may be missed.

Scheduled runs require ORBIT open. On resume or launch the scheduler can
catch up for 15 minutes. Older slots are skipped. A persisted slot and
cooldown prevent repeat firing. Busy or blocked firings are logged and
consumed. Background workflows require low-risk permission for workflows and
each individual action. They cannot answer prompts or control focus or power.
There is no Windows service, startup task or arbitrary scripting.

## Optional AI

The normal send button always uses deterministic recognition. In Settings,
choose a provider, save, test the connection, select a JSON-capable chat model
and save again. Use **Ask AI** explicitly for an alternative interpretation.
Review the provider, exact prompt and optional counts in the native dialog.
The application also sends a static action schema. No chat history, note
bodies, media history, screenshots or clipboard data are included. Text you
type may itself contain sensitive information.

- **Ollama** requires an existing trusted service at 127.0.0.1, port 11434 by
  default. [List models](https://docs.ollama.com/api/tags) checks availability.
  [Chat](https://docs.ollama.com/api/chat) requests JSON with zero keep-alive.
  Use local models only. ORBIT excludes identified remote models but cannot
  inspect what a third-party server does with a prompt. Verify the server's
  offline configuration. Model weights, runtime and context need RAM. For
  example, four billion parameters at four bits alone take about 2 GB before
  overhead. CPU inference can occupy multiple cores. Check the model license
  and machine requirements separately. ORBIT downloads and starts no runtime.
- **OpenAI** requires enabling cloud permission and providing your own API key
  through the masked Windows dialog. API calls can incur charges. A ChatGPT
  subscription does not guarantee API access or credits. The adapter uses
  the fixed HTTPS models and [Chat Completions](https://platform.openai.com/docs/api-reference/chat/create)
  endpoints. Only compatible models work. Remove the key in Settings when done.
  Turning the provider off leaves the encrypted key available for reuse.

The optional extra context is numeric productivity counts or battery percent.
It requires context-sharing permission and allowed read access for that
category. Only confirmed requests leave main. Connections reject redirects,
limit replies to 512,000 bytes and time out after 30 seconds. Cancel aborts
the request. Rate limiting is surfaced with no automatic retries. Reported
token counts appear with valid proposals. If a request fails, use the normal
send button. Model text is parsed only as one strict registry action. Unknown
fields and tools, workflows, launches and power actions are refused. Valid
proposals require another explicit review and confirmation.

## Implementation and packaging

- Shared assistant types include 57 action definitions. Main combines field
  schemas, permissions, capabilities and dispatch in a typed registry. The
  renderer sends bounded requests through isolated preload IPC. Main checks
  sender, URL, top frame, argument count, schema and one-use preview token.
  Productivity and Windows writes reuse existing services. Playback requests
  use the existing renderer player with typed result callbacks and timeouts.
- [Personalization](personalization.md) in schema 4 controls greetings, visual
  presets and suggested prompts. Settings reuses existing assistant services for
  identity, rules, speech, AI and history. Profile switching never starts a workflow.
- SQLite schema 3 adds assistant_settings, assistant_items, assistant_log and
  assistant_messages in the existing migration transaction. No earlier tables
  are replaced. Existing 24-hour trash cleanup still applies. SQLite remains
  local and unencrypted. Follow the [backup procedure](media.md).
- API keys use [Electron safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage)
  in main. The encrypted file is separate from the database. The renderer
  receives only a presence flag. Protect your Windows account and exclude
  credential files from backups. Encryption cannot defend against all
  malicious software running under the same account.
- No new npm dependency or bundled model was added. Existing Zod, Node SQLite,
  fetch, timers and Electron APIs cover validation, persistence, providers
  and scheduling. The Windows build compiles included C# against installed
  Framework assemblies. Ship the matching hashed helper alongside main,
  outside ASAR. Speech is optional at compile time. The key dialog uses an
  on-demand instance of that helper. A packaged installer is unverified.

See [the verification report](phase-6-report.md) for measurements and outstanding
device checks.
