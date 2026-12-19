# Phase 6 verification report

ORBIT Control Center now has an offline command assistant, optional Windows
speech, approved launch targets, reusable automation workflows, optional
model proposals and a Home summary. The [assistant guide](assistant.md)
lists commands, permission defaults, setup steps, backup guidance and limits.
Launch with `npm run dev` in the project directory.

## Milestones

| Milestone | Local commit or scope | Verification |
| --- | --- | --- |
| Baseline | `8901a78` | TypeScript, build, 32 tests and media smoke passed |
| 6A | `67b1db5` | Intent normalization, relative dates, registry and permission tests |
| 6B | `cafa214` | Assistant, command palette, isolated productivity writes and confirmation mocks |
| 6C | `93b7f1b` | Windows helper compiled, installed recognition and voice enumeration, mocked lifecycle and 36 tests |
| 6D | `a861d32` | Workflow order, cancellation, failure policies, disabled templates, launcher validation, trigger events, editor smoke and 39 tests |
| 6E | `8e9e0d1` | Mocked Ollama and OpenAI, strict proposal validation, cancellation, rate limits and 41 tests |
| 6F | `4f81a5f` | Preferences, bounded history, Home and suggestion permission checks, 43 tests |
| 6G | This report and accompanying code | Security review, transactional trigger claims, migration verification, prior-phase regression, documentation and 45 tests |

All changes were made on local main. Phase 6 introduces no npm dependencies,
new services, startup tasks or bundled models. The native helper and application
bundles were built on Windows. No GitHub push is part of this verification.

## Results

- `npm run typecheck` passed for main, preload, shared and renderer code.
- `npm run build` passed. It includes another type check and production builds
  of main, preload and renderer, plus compilation of the Windows helper.
- `npm test` passed 45 of 45, zero failures or skips. This covers system
  cleanup, mocked power prompts, productivity persistence, media, command
  security, speech lifecycle, suggestions, providers and workflows.
- `npm run test:assistant` passed in a temporary Electron profile. Checks
  included a synthetic Windows safeStorage round trip, task, note and reminder
  creation, clear history, Ctrl+K, Home, Settings, disabled AI, a template
  dry run, a manual time check and one scheduled time check over two ticks.
  Native approvals were simulated only for the permitted test operations.
- `npm run test:media` passed with silent local media, import, seeking,
  privacy checks and mini-player synchronization.
- An additional local QA harness exercised legacy task import, project and
  board operations, Markdown sanitization, notes, focus, calendar, reminders,
  routines, habits, insights, System, undo and flushing the last note on close.
  Navigation checks included Assistant and Settings while requesting narrower
  window sizes. No horizontal overflow was reported. The isolated Assistant
  and workflow screenshots were visually reviewed. QA files are ignored.
- A renderer startup timeout and a selector collision with the hidden Home
  input occurred during development. The isolated assistant smoke script
  disables hardware acceleration, uses explicit input selectors and logs
  startup. Subsequent runs passed. Production rendering settings are unchanged.

## Database checks

Seven closed synthetic Phase 5 databases were copied into separate QA
locations before opening the copies with the new database service. Every
copy moved from schema 2 to 3 and passed SQLite integrity_check. A fixed
clock excluded the pre-existing 24-hour trash cleanup from the comparison.
All 59 prior rows matched across the copies.

| Existing table | Rows compared |
| --- | ---: |
| records | 22 |
| imported | 2 |
| focus | 7 |
| recurrences | 2 |
| media_tracks | 6 |
| media_state | 11 |
| listening | 4 |
| media_playlists | 5 |

The migration adds four tables in the same transaction as the version
change. A conflict test verified rollback before a clean upgrade. No
destructive schema operation or migration of a live personal profile was
performed. The existing trash cleanup policy remains in effect.

## Measured performance

The isolated built app on the test PC was sampled with the Assistant page
visible, speech and providers off, no automation running and test-only
software rendering. Eight roughly one-second Electron app metrics samples
averaged **0.22% CPU** and **346.8 MiB** summed working set. These totals
cover Electron processes, exclude the Windows helper and can count shared
pages more than once. They do not isolate the incremental cost of Phase 6.

Fifteen sequential “What time is it?” requests in the same run took a
**74.1 ms median** and **149.3 ms maximum** from renderer preview request
through execution result, including local IPC and history writes. A separate
run with the schedule test measured 74.6 ms median and 195.3 ms maximum.
These are short, machine-specific observations. Native voice capture, live
inference and wake-word overhead were not measured.

## Security and privacy review

- Preload exposes typed operations. Main validates sender and frame, action
  envelopes, parameter bounds, permissions, capabilities and preview expiry.
  Action text is rendered as text. External content is never executed as code.
- Windows power actions require manual confirmation. Background workflows
  cannot trigger power or control focus. Triggers use atomic SQLite slot
  claims and cooldowns. Workflow steps cannot call another workflow.
- Signed installations or specifically protected Windows files are checked
  before launch. There are no shell arguments or elevated launch paths.
  Read-only Windows probes verified installed trust metadata without opening
  applications. Availability varies by installation and signature.
- The provider boundary allows only bounded, strict action proposals.
  Context sharing and cloud access default off. An OS dialog passes keys
  to main, which encrypts them separately from SQLite. Only synthetic
  values were tested. No cloud requests or model downloads were performed.
- Conversation storage is opt-in. The action log omits raw parameters.
  SQLite and local backup copies may contain personal information. The
  [guide](assistant.md) explains retention, reset and credential exclusions.
- The diff and tracked files were checked for whitespace problems, private
  workspace paths, credentials, local databases and QA outputs.

## Checks still requiring user-controlled devices or accounts

Windows exposed en-US and en-GB recognition and three voices. Live microphone
input, dictation accuracy, TTS playback, device privacy denials, voice pause
and resume, and recognition resource use need hands-on verification. There
is no always-on wake word, cloud speech or verified Malayalam recognizer.

Real application launches, actual device changes and power transitions were
not performed. Test the installed apps and signers you use, keyboard shortcut
conflicts, sleep/resume timing, battery and AC edges, physical displays,
active streaming sessions and hardware controls on the target PC. Existing
Windows permissions and hardware support still apply.

Verify a local Ollama model or an OpenAI API account only after opting in.
Live network behavior, provider model compatibility and the complete masked
credential dialog need manual testing. No installer or signed release was
built. Scheduling requires ORBIT running and a permission-approved trigger.

## File inventory

These paths are relative to the repository root and cover Phase 6 since
`8901a78`, including this report.

### Added (40)

- `docs/assistant.md`
- `docs/phase-6-report.md`
- `native/Secret.cs`
- `native/Speech.cs`
- `native/Trust.cs`
- `src/main/assistant/ai.ts`
- `src/main/assistant/automation.ts`
- `src/main/assistant/data.ts`
- `src/main/assistant/dates.ts`
- `src/main/assistant/launcher.ts`
- `src/main/assistant/memory.ts`
- `src/main/assistant/paths.ts`
- `src/main/assistant/productivity.ts`
- `src/main/assistant/provider.ts`
- `src/main/assistant/recognize.ts`
- `src/main/assistant/registry.ts`
- `src/main/assistant/service.ts`
- `src/main/assistant/speech.ts`
- `src/main/assistant/system.ts`
- `src/main/assistant/workflow.ts`
- `src/renderer/src/assistant/AssistantPage.tsx`
- `src/renderer/src/assistant/AssistantWidget.tsx`
- `src/renderer/src/assistant/Builder.tsx`
- `src/renderer/src/assistant/Destinations.tsx`
- `src/renderer/src/assistant/Preferences.tsx`
- `src/renderer/src/assistant/Providers.tsx`
- `src/renderer/src/assistant/Settings.tsx`
- `src/renderer/src/assistant/Speech.tsx`
- `src/renderer/src/assistant/assistant.css`
- `src/renderer/src/assistant/media.ts`
- `src/renderer/src/assistant/store.ts`
- `src/renderer/src/assistant/voice.ts`
- `src/shared/assistant/actions.ts`
- `src/shared/assistant/ai.ts`
- `src/shared/assistant/api.ts`
- `src/shared/assistant/context.ts`
- `src/shared/assistant/speech.ts`
- `src/shared/assistant/workflow.ts`
- `tests/assistant-smoke.cjs`
- `tests/assistant.test.ts`

### Modified (20)

- `README.md`
- `build/windows.ts`
- `docs/dashboard.md`
- `docs/media.md`
- `docs/productivity.md`
- `native/Host.cs`
- `package.json`
- `src/main/index.ts`
- `src/main/media/ipc.ts`
- `src/main/productivity/database.ts`
- `src/main/productivity/ipc.ts`
- `src/main/system/windows.ts`
- `src/preload/index.ts`
- `src/renderer/src/bootstrap.tsx`
- `src/renderer/src/layout/AppLayout.tsx`
- `src/renderer/src/layout/CommandPalette.tsx`
- `src/renderer/src/layout/TopBar.tsx`
- `src/renderer/src/layout/navigation.ts`
- `src/renderer/src/styles.css`
- `src/shared/ipc.ts`
