import { randomUUID } from 'node:crypto'
import { dayKey, dueAt, isBreak, newTask, priorities, type Command, type Note, type Workspace } from '../../shared/productivity'
import { clarify, failure, success, type ActionProposal, type ActionResult } from '../../shared/assistant/actions'
import type { AssistantEvent } from '../../shared/assistant/api'
import type { ProductivityDatabase } from '../productivity/database'

export function unique<T>(list: T[], label: (item: T) => string, target: string): T | undefined {
  const matches = list.filter(item => label(item).trim().toLowerCase() === target.trim().toLowerCase())
  return matches.length === 1 ? matches[0] : undefined
}

export function stats(w: Workspace, today = dayKey()) {
  const focus = w.sessions.filter(s => !isBreak(s.mode) && dayKey(new Date(s.end)) === today)
  return {
    focus: Math.floor(focus.reduce((sum, s) => sum + s.duration, 0) / 60000),
    done: w.tasks.filter(t => t.completed && dayKey(new Date(t.completed)) === today).length,
    habits: w.trackers.filter(t => t.habit && t.days.includes(today)).length
  }
}

export function productivity(action: ActionProposal, db: ProductivityDatabase, send: (event: AssistantEvent) => void, defaultMinutes: number): ActionResult {
  const { id, params: p } = action
  const today = dayKey()
  const title = String(p.title ?? '')
  const target = String(p.target ?? '')
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate()+1)
  const date = id === 'calendar.tomorrow' ? dayKey(tomorrow) : String(p.date ?? '')
  const time = String(p.time ?? '')
  const search = String(p.query ?? '').toLowerCase()
  const state = db.snapshot()
  const tasks = state.tasks.filter(t => !t.archived)
  const open = tasks.filter(t => t.status !== 'Completed')
  const matches = (items: string[]) => success(items.length ? items.slice(0,15).join('\n') +
    (items.length > 15 ? '\nAnd ' + (items.length - 15) + ' more.' : '') : 'No matches.')
  const write = (command: Command, message: string) => {
    const result = db.execute(command)
    send({ type: 'workspace', workspace: result.workspace })
    return success(message)
  }
  switch (id) {
    case 'tasks.create': return write({ type: 'task', fields: { ...newTask(title,date), time } }, 'Created “' + title + '”' +
      (date ? ' · ' + date + ' ' + time : ' in Inbox.'))
    case 'tasks.list':
    case 'tasks.search': {
      const list = tasks.filter(t => {
        if (id === 'tasks.search') return [t.title,t.description,...t.tags].join(' ').toLowerCase().includes(search)
        switch (p.view) {
          case 'today': return t.date === today
          case 'completed': return t.status === 'Completed'
          case 'unfinished': return t.status !== 'Completed'
          case 'priority': return t.date === today && t.status !== 'Completed' && priorities.indexOf(t.priority) >= 2
          case 'upcoming': return t.date > today && t.status !== 'Completed'
          default: return true
        }
      }).sort((a,b) => dueAt(a) - dueAt(b))
      return matches(list.map(t => [t.title,t.date,t.time,t.priority,t.status].filter(Boolean).join(' · ')))
    }
    case 'tasks.complete': {
      const task = unique(open,t => t.title,target)
      if (!task) return clarify('I need one exact, unique open task title. Search tasks or rename duplicates first.')
      return write({ type: 'move', id: task.id, status: 'Completed' }, 'Completed “' + task.title + '”.')
    }
    case 'tasks.next': {
      const task = open.filter(t => t.date).sort((a,b) => dueAt(a) - dueAt(b))[0]
      return success(task ? [task.title,task.date,task.time].join(' · ').trim() : 'No open tasks have deadlines.')
    }
    case 'tasks.recommend': {
      const task = open.filter(t => !t.date || t.date <= today).sort((a,b) =>
        priorities.indexOf(b.priority) - priorities.indexOf(a.priority) || dueAt(a) - dueAt(b))[0]
      return success(task ? 'Recommendation — ' + task.title + '. It ranks first by priority and due date among open work due by today or undated.' : 'No open work due today or earlier.')
    }
    case 'projects.create': return write({ type: 'project', fields: { name: title, color: 'Iris', icon: 'Folder', description: '' } }, 'Created project “' + title + '”.')
    case 'notes.create': {
      const note = { id: randomUUID(), title, body: String(p.body ?? ''), pinned: false, favorite: false, folder: '', tags: '' }
      const { saved } = db.execute({ type: 'note', note, version: 0 })
      if (!saved) return failure('Could not save the note.')
      send({ type: 'workspace', note: { ...note, ...saved } })
      return success('Created note “' + title + '”.')
    }
    case 'notes.search': {
      const notes: Note[] = db.notes()
      return matches(notes.filter(n => [n.title,n.tags,n.body].join(' ').toLowerCase().includes(search))
        .map(n => (n.title || 'Untitled') + (n.folder ? ' · ' + n.folder : '')))
    }
    case 'reminders.create':
    case 'calendar.create': {
      const reminder = id === 'reminders.create'
      if (reminder && dueAt({ date, time }) <= Date.now()) return clarify('Choose a future time for this reminder.')
      return write({ type: 'appointment', fields: { title, date, time, reminder, done: false } },
        (reminder ? 'Reminder set' : 'Event added') + ' · ' + title + ' · ' + date + ' ' + time)
    }
    case 'calendar.tomorrow':
    case 'calendar.list': return matches(state.appointments.filter(a => !a.done && (date ? a.date === date : dueAt(a) >= Date.now()))
      .sort((a,b) => dueAt(a) - dueAt(b)).map(a => [a.date,a.time,a.title].join(' · ')))
    case 'routines.progress': {
      const steps = state.trackers.filter(t => !t.habit)
      return success(steps.filter(t => t.days.includes(today)).length + ' of ' + steps.length + ' routine steps completed today.')
    }
    case 'habits.complete': {
      const habit = unique(state.trackers.filter(t => t.habit),t => t.title,target)
      if (!habit) return clarify('Which habit? Use a unique exact name.')
      if (habit.days.includes(today)) return success('That habit is already complete today.')
      return write({ type: 'check', id: habit.id, day: today }, 'Checked off “' + habit.title + '” for today.')
    }
    case 'activity.stats':
    case 'daily.summary': {
      const s = stats(state)
      const events = id === 'daily.summary' ? ' · ' + state.appointments.filter(a => a.date === today && !a.done).length + ' scheduled items' : ''
      return success(today + ' · ' + s.done + ' tasks completed · ' + open.filter(t => t.date === today).length + ' open today · ' +
        s.focus + ' min of finished focus · ' + s.habits + ' habits completed' + events)
    }
  }
  const timer = state.timer
  if (id === 'focus.start') {
    if (timer.since !== null || timer.elapsed) return clarify('A timer is already active. Resume or finish it first.')
    const minutes = Number(p.minutes ?? defaultMinutes)
    db.execute({ type: 'configure', mode: 'Custom', minutes, taskId: timer.taskId })
    return write({ type: 'timer', action: 'start' }, 'Started a ' + minutes + '-minute focus session.')
  }
  if (id === 'focus.pause' && timer.since !== null) return write({ type: 'timer', action: 'pause' },'Timer paused.')
  if (id === 'focus.resume' && timer.since === null && timer.elapsed) return write({ type: 'timer', action: 'start' },'Timer resumed.')
  if (id === 'focus.stop' && (timer.since !== null || timer.elapsed)) return write({ type: 'timer', action: 'finish' },'Timer finished.')
  return failure('No active timer supports that action.')
}
