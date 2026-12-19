# Dashboard design and verification

## Component boundaries

All UI paths below are relative to `src/renderer/src/`.

| Path | Responsibility |
| --- | --- |
| `layout/navigation.ts` | Single list of destinations and icons for the sidebar and palette |
| `layout/AppLayout.tsx` | Active page, sidebar state, Ctrl+K and scrolling |
| `layout/CommandPalette.tsx` | Search, keyboard selection and navigation in a native modal dialog |
| `components/` | Card, badge, buttons, slider, progress bar and dialog primitives |
| `dashboard/` | Widget registry, layout editor, countdown hook and responsive grid |
| `assistant/AssistantWidget.tsx` | Quick commands, daily counts, one permitted suggestion and latest workflow in the grid |
| `assistant/` | Conversation, voice controls, workflow editor and assistant settings |
| `store/tasks.ts` | Shared productivity state, legacy import, undo, note autosave and write errors |
| `productivity/` | Tasks, projects, notes, Focus, scheduling, daily tracking and insights |
| `store/system.ts` | One subscription for Home and System, including display selection |
| `system/` | System page, performance charts and power controls |
| `assets/` | Bundled dashboard artwork |
| `media/` | Shared player, Music, mini-player UI and listening insights |

React Activity preserves dashboard state while another page is visible. It pauses
the hidden widgets' effects. The focus timer keeps a deadline and recalculates the
remaining time when Home becomes visible again. The clock refreshes on minute
boundaries and visibility changes. The [media controller](media.md) lives outside
the Home widgets. Local playback continues when navigating to other pages.

The main process persists [productivity data](productivity.md) in SQLite.
Home, Tasks and the focus selector share a Zustand store. The selector offers
incomplete tasks. Completing a task during a session retains its association
until the session ends.

## Customizing Home

The [personalization guide](personalization.md) covers profiles, widget types,
dimensions, keyboard controls, JSON validation and resets. The default profile
starts with seven widgets. Hidden entries stay in the layout without rendering.

## Design system

`styles.css` defines CSS variables with Tailwind's `@theme static`. Use utilities
such as `bg-card`, `text-secondary`, `border-line` and `rounded-card` in components.
Layout and dashboard styles use the same tokens. The system font stack starts
with Segoe UI Variable and Segoe UI. Cards default to a 12 px radius. The personalization store overrides these tokens on the root element. Hover transitions
respect reduced motion and interactive controls have keyboard focus indicators.

The Electron window requests 1280 × 800 and uses the native title bar. The sidebar
collapses automatically at 1100 px or less. Container queries measure the actual
width inside the scrollable main area, so opening the sidebar can also reflow
cards. At 920 px and above, media, quick controls and system health sit in one
row. Narrower layouts use two columns, then one below 660 px.

## Electron boundaries

The main process owns the window and denies permission requests, redirects and
pop-ups. Context isolation and sandboxing are enabled. Node integration is off.
The preload exposes the version, [Windows APIs](windows.md) and validated
productivity commands.
Handlers check the sender's window, frame, URL, argument count and inputs. The
development server binds to loopback. Production loads bundled files and the
content security policy blocks network connections.

## Manual verification

1. Run `npm run typecheck` and `npm run build`. Check both `npm run dev` and
   `npm run preview`. Use the same mode and origin when checking persistence.
2. Resize to 1280 × 800 and 1024 × 640. Toggle the sidebar and verify vertical
   scrolling, no horizontal overflow, readable labels and visible keyboard focus.
3. Open all destinations. Open Ctrl+K, filter pages, use the arrow keys and
   Enter, then reopen it and dismiss with Escape. Try an unmatched query.
4. Add tasks with Enter and the plus button. Toggle completion, check progress
   and verify the same tasks on the Tasks page. Relaunch and delete a test task.
5. Assign a task to a focus session. Check the 45-minute default, edit it to one
   minute, start, pause, resume, switch pages and return. Check completion at
   zero and reset. Try an invalid duration.
6. Check Home and Music for the same playback state. Compare Home and System
   readings. Test slider writes and power commands only during an explicitly
   authorized manual session or against mocks.
