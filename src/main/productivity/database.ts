import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import {
  defaultTimer, dueAt, isBreak, localDay, milliseconds, newTask, nextDay,
  type Appointment, type Command, type Entity, type Note, type Project, type Result,
  type Session, type Task, type Timer, type Tracker, type Workspace
} from '../../shared/productivity'
import { command } from './validation'
import { migrateMedia } from '../media/schema'
import { migrateAssistant } from '../assistant/data'

interface Records {
  task: Task
  project: Project
  note: Note
  appointment: Appointment
  tracker: Tracker
  session: Session
}

type Kind = keyof Records
type Notice = { title: string; body: string }

import { defaults } from '../../shared/personal/schema'

export class ProductivityDatabase {
  readonly db: DatabaseSync
  private nextReminder = 0

  constructor(path: string, private readonly clock = Date.now) {
    this.db = new DatabaseSync(path)
    this.db.exec('PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL')
    this.transaction(() => {
      const version = this.db.prepare('PRAGMA user_version').get()!.user_version
      if (version === 0) {
        this.db.exec(`
          CREATE TABLE records (
            kind TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)),
            position INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY(kind,id)
          ) STRICT;
          CREATE INDEX display_order ON records(kind,deleted,position);
          CREATE TABLE imported (id TEXT PRIMARY KEY) STRICT;
          CREATE TABLE recurrences (parent TEXT PRIMARY KEY, child TEXT UNIQUE NOT NULL) STRICT;
          CREATE TABLE focus (singleton INTEGER PRIMARY KEY CHECK(singleton=1), body TEXT NOT NULL) STRICT;
          PRAGMA user_version=1;
        `)
        this.setTimer(defaultTimer())
      } else if (version !== 1 && version !== 2 && version !== 3 && version !== 4) throw new Error('Unsupported ORBIT database version')
      if (version === 0 || version === 1) migrateMedia(this.db)
      if (Number(version) < 3) migrateAssistant(this.db)
      if (version !== 4) {
        this.db.exec(`CREATE TABLE personalization(id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL CHECK(json_valid(body))) STRICT;
          PRAGMA user_version=4`)
        this.db.prepare('INSERT INTO personalization VALUES (1,?)').run(JSON.stringify(defaults(version !== 0)))
      }
      this.db.exec('CREATE TABLE IF NOT EXISTS personalization_device(key TEXT PRIMARY KEY,body TEXT NOT NULL CHECK(json_valid(body))) STRICT')
      this.db.prepare('DELETE FROM records WHERE deleted > 0 AND deleted < ?').run(this.clock() - 86_400_000)
    })
  }

  close() { this.db.close() }

  private transaction<T>(fn: () => T) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  private all<K extends Kind>(kind: K): Records[K][] {
    return this.db.prepare('SELECT body FROM records WHERE kind=? AND deleted=0 ORDER BY position')
      .all(kind).map(row => JSON.parse(String(row.body)))
  }

  private find<K extends Kind>(kind: K, id: string, includeDeleted = false): Records[K] | undefined {
    const row = this.db.prepare('SELECT body FROM records WHERE kind=? AND id=? AND (deleted=0 OR ?)')
      .get(kind, id, Number(includeDeleted))
    return row && JSON.parse(String(row.body))
  }

  private get<K extends Kind>(kind: K, id: string): Records[K] {
    const row = this.find(kind, id)
    if (!row) throw new Error('Record unavailable')
    return row
  }

  private put<K extends Kind>(kind: K, row: Records[K]) {
    if (kind === 'appointment') this.nextReminder = 0
    this.db.prepare(`INSERT INTO records(kind,id,body,position)
      VALUES (?,?,?,(SELECT COALESCE(MAX(position),0)+1 FROM records WHERE kind=? AND deleted=0))
      ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body`).run(kind, row.id, JSON.stringify(row), kind)
  }

  timer(): Timer {
    return JSON.parse(String(this.db.prepare('SELECT body FROM focus WHERE singleton=1').get()!.body))
  }

  private setTimer(value: Timer) {
    if (value.taskId && value.since === null && !value.elapsed) {
      const task = this.find('task', value.taskId)
      if (!task || task.archived || task.status === 'Completed') value = { ...value, taskId: '' }
    }
    this.db.prepare('INSERT OR REPLACE INTO focus(singleton,body) VALUES(1,?)').run(JSON.stringify(value))
  }

  notes() { return this.all('note') }

  snapshot(): Workspace {
    return {
      tasks: this.all('task'), projects: this.all('project'), trackers: this.all('tracker'),
      appointments: this.all('appointment'), sessions: this.all('session'), timer: this.timer()
    }
  }

  private move(action: Extract<Command, { type: 'move' }>, now: number) {
    const task = this.get('task', action.id)
    if (action.status && action.status !== task.status) {
      task.status = action.status
      task.completed = task.status === 'Completed' ? now : null
      this.put('task', task)
      if (task.status === 'Completed') this.setTimer(this.timer())
      if (task.status === 'Completed' && task.repeat !== 'Never') {
        const child = randomUUID()
        // Remember even a subsequently deleted child. Reopening cannot spawn a second successor.
        if (this.db.prepare('INSERT OR IGNORE INTO recurrences VALUES(?,?)').run(task.id, child).changes) {
          const date = nextDay(task.date, task.repeat, task.anchor)
          if (date.length !== 10) throw new Error('Recurrence outside the calendar')
          this.copyTask(task, child, now, date)
        }
      }
    }
    if (action.target && action.target !== task.id) {
      const order = this.all('task').map(t => t.id).filter(id => id !== task.id)
      const index = order.indexOf(action.target)
      if (index < 0) throw new Error('Missing destination')
      order.splice(index + Number(!!action.after), 0, task.id)
      const reorder = this.db.prepare("UPDATE records SET position=? WHERE kind='task' AND id=?")
      order.forEach((id, i) => reorder.run(i + 1, id))
    }
  }

  private copyTask(task: Task, id: string, now: number, date?: string) {
    this.put('task', {
      ...task, id, date: date ?? task.date, title: date ? task.title : ('Copy of ' + task.title).slice(0, 180),
      status: 'To do', archived: false, created: now, completed: null, focus: 0,
      subtasks: task.subtasks.map(item => ({ ...item, done: false }))
    })
  }

  private trash(kind: Entity, id: string, deleted: boolean, now: number) {
    if (kind === 'appointment') this.nextReminder = 0
    const updated = this.db.prepare('UPDATE records SET deleted=? WHERE kind=? AND id=? AND (deleted=0)=?')
      .run(deleted ? now : 0, kind, id, Number(deleted))
    if (!updated.changes) throw new Error('Record unavailable')
    const timer = this.timer()
    if (kind === 'task' && deleted && timer.taskId === id) {
      if (timer.since !== null || timer.elapsed) this.finish(timer, now)
      this.setTimer({ ...timer, taskId: '', since: null, elapsed: 0, finished: false })
    }
  }

  private finish(timer: Timer, now: number) {
    const { spent, left, duration } = milliseconds(timer, now)
    const end = left || timer.since === null ? now : timer.since + duration - timer.elapsed
    const task = timer.taskId ? this.find('task', timer.taskId, true) : undefined
    if (spent > 0 && !timer.finished) {
      this.put('session', {
        id: randomUUID(), taskId: timer.taskId, title: task?.title ?? '', mode: timer.mode,
        duration: spent, end, complete: !left
      })
      if (task && !isBreak(timer.mode)) this.put('task', { ...task, focus: task.focus + spent })
    }
    this.setTimer({ ...timer, elapsed: 0, since: null, finished: true })
  }

  private control(action: Extract<Command, { type: 'timer' | 'configure' }>, now: number) {
    const timer = this.timer()
    if (action.type === 'configure') {
      if (timer.since !== null || timer.elapsed) throw new Error('Session in progress')
      const taskId = isBreak(action.mode) ? '' : action.taskId
      if (taskId) this.get('task', taskId)
      timer.durations[action.mode] = action.minutes
      this.setTimer({ ...timer, taskId, mode: action.mode, finished: false })
    } else if (action.action === 'start') {
      if (timer.since === null) this.setTimer({ ...timer, since: now, finished: false })
    } else if (action.action === 'reset') {
      this.setTimer({ ...timer, since: null, elapsed: 0, finished: false })
    } else if (!timer.finished) {
      const { left, spent } = milliseconds(timer, now)
      if (!left || action.action === 'finish') this.finish(timer, now)
      else this.setTimer({ ...timer, elapsed: spent, since: null })
    }
  }

  // Runs in main even with a minimized window. Only publish when something became due.
  tick(): { notices: Notice[]; workspace: Workspace } | undefined {
    const now = this.clock()
    const due = (item: Appointment) => item.reminder && !item.done && !item.notified && dueAt(item) <= now
    const expired = (timer: Timer) => timer.since !== null && milliseconds(timer, now).left === 0
    if (now >= this.nextReminder) {
      // Re-evaluate at least once a minute for local clock / time zone changes.
      this.nextReminder = this.all('appointment').reduce((next, item) =>
        item.reminder && !item.notified && !item.done ? Math.min(next, dueAt(item)) : next, now + 60_000)
    }
    if (!expired(this.timer()) && now < this.nextReminder) return
    return this.transaction(() => {
      const notices: Notice[] = []
      const timer = this.timer()
      if (expired(timer)) {
        this.finish(timer, now)
        notices.push({ title: timer.mode + ' complete', body: isBreak(timer.mode) ? 'Ready for your next session?' : 'Time for a break.' })
      }
      for (const item of this.all('appointment').filter(due)) {
        this.put('appointment', { ...item, notified: true })
        notices.push({ title: 'Reminder', body: item.title })
      }
      return { notices, workspace: this.snapshot() }
    })
  }

  execute(input: unknown): Result {
    const parsed = command.safeParse(input)
    if (!parsed.success) throw new Error('Invalid workspace command')
    const action = parsed.data
    return this.transaction(() => {
      const now = this.clock()
      switch (action.type) {
        case 'load': {
          const imported = this.db.prepare('INSERT OR IGNORE INTO imported VALUES(?)')
          for (const item of action.legacy) {
            if (!imported.run(item.id).changes || this.find('task', item.id, true)) continue
            this.put('task', {
              ...newTask(item.title), id: item.id, created: now, completed: null,
              status: item.done ? 'Completed' : 'To do', focus: 0, archived: false, anchor: 0
            })
          }
          return { workspace: this.snapshot(), notes: this.all('note') }
        }
        case 'note': {
          const old = this.find('note', action.note.id, true)
          if ((old?.modified ?? 0) !== action.version || (old && !this.find('note', old.id))) {
            throw new Error('Note changed in another window')
          }
          const saved = { created: old?.created ?? now, modified: Math.max(now, action.version + 1) }
          this.put('note', { ...action.note, ...saved })
          return { saved }
        }
        case 'task': {
          const old = action.id ? this.get('task', action.id) : undefined
          const { date, project } = action.fields
          if (project) this.get('project', project)
          const anchor = old && old.date === date && old.repeat === action.fields.repeat
            ? old.anchor : date ? localDay(date).getDate() : 0
          this.put('task', {
            id: action.id ?? randomUUID(), created: now, status: 'To do', completed: null,
            focus: 0, archived: false, ...old, ...action.fields, anchor
          })
          break
        }
        case 'project': {
          const old = action.id ? this.get('project', action.id) : undefined
          this.put('project', { id: action.id ?? randomUUID(), created: now, archived: false, ...old, ...action.fields })
          break
        }
        case 'move': this.move(action, now); break
        case 'duplicate': this.copyTask(this.get('task', action.id), randomUUID(), now); break
        case 'archive': {
          const { kind, id, archived } = action
          this.put(kind, { ...this.get(kind, id), archived })
          if (kind === 'task' && archived) this.setTimer(this.timer())
          break
        }
        case 'trash': {
          this.trash(action.kind, action.id, action.deleted, now)
          if (action.kind === 'note') return { notes: this.all('note') }
          break
        }
        case 'configure':
        case 'timer': this.control(action, now); break
        case 'appointment': {
          if (action.id) this.get('appointment', action.id)
          this.put('appointment', { id: action.id ?? randomUUID(), notified: false, ...action.fields })
          break
        }
        case 'tracker': {
          const days = action.id ? this.get('tracker', action.id).days : []
          this.put('tracker', { id: action.id ?? randomUUID(), habit: action.habit, title: action.title, days })
          break
        }
        case 'check': {
          const tracker = this.get('tracker', action.id)
          const days = new Set(tracker.days)
          if (!days.delete(action.day)) days.add(action.day)
          this.put('tracker', { ...tracker, days: [...days] })
          break
        }
      }
      return { workspace: this.snapshot() }
    })
  }
}
