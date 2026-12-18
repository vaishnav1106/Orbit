export const priorities = ['Low', 'Medium', 'High', 'Urgent'] as const
export const repeats = ['Never', 'Daily', 'Weekly', 'Monthly'] as const
export const statuses = ['To do', 'In progress', 'Completed'] as const
export const colors = ['Iris', 'Mint', 'Gold', 'Rose', 'Sky'] as const
export const icons = ['Folder', 'Briefcase', 'BookOpen', 'Rocket', 'Heart', 'House'] as const
export const modes = ['Pomodoro', 'Deep work', 'Extended focus', 'Custom', 'Short break', 'Long break'] as const
export type Mode = typeof modes[number]
export type Status = typeof statuses[number]
export const isBreak = (mode: Mode) => mode === 'Short break' || mode === 'Long break'

export interface Timer {
  mode: Mode
  durations: Record<Mode, number>
  taskId: string
  elapsed: number
  since: number | null
  finished: boolean
}

export function defaultTimer(): Timer {
  return {
    mode: 'Deep work', durations: {
      Pomodoro: 25, 'Deep work': 45, 'Extended focus': 60, Custom: 30, 'Short break': 5, 'Long break': 15
    },
    taskId: '', elapsed: 0, since: null, finished: false
  }
}

export function milliseconds(timer: Timer, now: number) {
  const duration = timer.durations[timer.mode] * 60_000
  const spent = timer.elapsed + (timer.since === null ? 0 : Math.max(0, now - timer.since))
  return { duration, spent: Math.min(duration, spent), left: Math.max(0, duration - spent) }
}

export interface Session {
  id: string
  taskId: string
  title: string
  mode: Mode
  duration: number
  end: number
  complete: boolean
}

export interface Task {
  id: string
  title: string
  description: string
  status: Status
  priority: typeof priorities[number]
  date: string
  time: string
  project: string
  tags: string[]
  subtasks: { title: string; done: boolean }[]
  estimate: number
  focus: number
  created: number
  completed: number | null
  repeat: typeof repeats[number]
  anchor: number
  archived: boolean
}

export type TaskFields = Omit<Task, 'id' | 'status' | 'created' | 'completed' | 'focus' | 'archived' | 'anchor'>

export function newTask(title = '', date = '', project = ''): TaskFields {
  return {
    title, date, project, time: '', description: '', tags: [], subtasks: [], estimate: 0,
    priority: 'Medium', repeat: 'Never'
  }
}

export interface Project {
  id: string
  name: string
  description: string
  color: typeof colors[number]
  icon: typeof icons[number]
  created: number
  archived: boolean
}

export interface Note {
  id: string
  title: string
  body: string
  folder: string
  tags: string
  pinned: boolean
  favorite: boolean
  created: number
  modified: number
}

export interface Appointment {
  id: string
  title: string
  date: string
  time: string
  reminder: boolean
  done: boolean
  notified: boolean
}

export interface Tracker {
  id: string
  title: string
  habit: boolean
  days: string[]
}

export interface Workspace {
  tasks: Task[]
  projects: Project[]
  appointments: Appointment[]
  trackers: Tracker[]
  timer: Timer
  sessions: Session[]
}

export type LegacyTask = { id: string; title: string; done: boolean }
export type Entity = 'task' | 'project' | 'note' | 'appointment' | 'tracker'
export type Command =
  | { type: 'load'; legacy: LegacyTask[] }
  | { type: 'task'; id?: string; fields: TaskFields }
  | { type: 'move'; id: string; status?: Status; target?: string; after?: boolean }
  | { type: 'duplicate'; id: string }
  | { type: 'archive'; kind: 'task' | 'project'; id: string; archived: boolean }
  | { type: 'trash'; kind: Exclude<Entity, 'project'>; id: string; deleted: boolean }
  | { type: 'project'; id?: string; fields: Omit<Project, 'id' | 'created' | 'archived'> }
  | { type: 'note'; note: Omit<Note, 'created' | 'modified'>; version: number }
  | { type: 'timer'; action: 'start' | 'pause' | 'reset' | 'finish' }
  | { type: 'configure'; mode: Mode; minutes: number; taskId: string }
  | { type: 'appointment'; id?: string; fields: Omit<Appointment, 'id' | 'notified'> }
  | { type: 'tracker'; id?: string; title: string; habit: boolean }
  | { type: 'check'; id: string; day: string }

export interface Result {
  workspace?: Workspace
  notes?: Note[]
  saved?: Pick<Note, 'modified' | 'created'>
}

export type NoteOutput = { action: 'export' | 'copy'; format: 'md' | 'txt'; title: string; content: string }

// Calendar dates stay in local time. Parse at noon to avoid midnight offset changes.
const pad = (n: number) => String(n).padStart(2, '0')
export function dayKey(date = new Date()) {
  return [String(date.getFullYear()).padStart(4, '0'), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
}
export const localDay = (day: string) => new Date(day + 'T12:00:00')
export function shiftDay(day: string, delta: number) {
  const date = localDay(day)
  date.setDate(date.getDate() + delta)
  return dayKey(date)
}

export function nextDay(day: string, repeat: Task['repeat'], anchor: number) {
  if (repeat === 'Never') return day
  if (repeat !== 'Monthly') return shiftDay(day, repeat === 'Daily' ? 1 : 7)
  const date = localDay(day)
  date.setMonth(date.getMonth() + 2, 0)
  date.setDate(Math.min(anchor || localDay(day).getDate(), date.getDate()))
  return dayKey(date)
}

export const dueAt = ({ date, time }: Pick<Task, 'date' | 'time'>) =>
  date ? new Date(date + 'T' + (time || '23:59:59.999')).getTime() : Infinity
