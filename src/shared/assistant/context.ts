import { dayKey, dueAt, isBreak, type Workspace } from '../productivity'
import type { PermissionRule } from './actions'

export const categories = ['Battery','Memory','Deadline','Routine','Reminder','Focus goal','Focus due'] as const
export type Category = typeof categories[number]
export interface AssistantPreferences {
  name: string
  display: string
  language: 'en-US' | 'en-GB' | 'en-IN'
  style: 'Concise' | 'Detailed'
  focus: number
  editor: string
  workspace: string
  playlist: string
  routine: string
  history: boolean
  retention: number
  battery: number
  goal: number
  disabled: Category[]
  snoozed: Partial<Record<Category,number>>
}
export const defaults: AssistantPreferences = {
  name: '', display: 'ORBIT', language: 'en-US', style: 'Detailed', focus: 45,
  editor: '', workspace: '', playlist: '', routine: '', history: false, retention: 30,
  battery: 20, goal: 90, disabled: [], snoozed: {}
}
export type ContextRequest = { type: 'preferences'; value: AssistantPreferences } | { type: 'clearChat' | 'resetPreferences' }
export function stats(w: Workspace, today = dayKey()) {
  const focus = w.sessions.filter(s => !isBreak(s.mode) && dayKey(new Date(s.end)) === today)
  return {
    focus: Math.floor(focus.reduce((sum, s) => sum + s.duration, 0) / 60000),
    done: w.tasks.filter(t => t.completed && dayKey(new Date(t.completed)) === today).length,
    habits: w.trackers.filter(t => t.habit && t.days.includes(today)).length
  }
}
export interface AssistantContext {
  workspace?: Workspace
  rules: PermissionRule
  preferences: AssistantPreferences
  now: number
  memory?: number | null
  battery?: number | null
}
export interface Suggestion {
  category: Category
  page: 'System' | 'Tasks' | 'Reminders' | 'Routines' | 'Focus' | 'Calendar'
  text: string
}
export function todayContext({ workspace: w, rules, preferences: p, now, memory, battery }: AssistantContext) {
  const today = dayKey(new Date(now))
  const suggestions: Suggestion[] = []
  const summary: string[] = []
  const add = (category: Category,page: Suggestion['page'],text: string) => {
    if (!p.disabled.includes(category) && (p.snoozed[category] ?? 0) <= now) suggestions.push({ category,page,text })
  }
  if (rules.system === 'Allow low risk') {
    if (battery != null && battery <= p.battery) add('Battery','System','Battery at ' + battery + '%. Consider connecting power.')
    if (memory != null && memory >= 90) add('Memory','System','Memory usage is ' + Math.round(memory) + '%.')
  }
  if (w && rules.calendar === 'Allow low risk') {
    const pending = w.appointments.filter(a => !a.done)
    summary.push(pending.filter(a => a.date === today).length + ' scheduled today')
    if (pending.some(a => a.reminder && dueAt(a) <= now)) add('Reminder','Reminders','An outstanding reminder is overdue.')
    if (pending.some(a => !a.reminder && /\bfocus\b/i.test(a.title) && Math.abs(dueAt(a)-now) <= 900000))
      add('Focus due','Calendar','A calendar item mentioning focus is due within 15 minutes.')
  }
  if (w && rules.tasks === 'Allow low risk') {
    const s = stats(w,today)
    summary.push(s.done + ' tasks done',s.focus + ' focus min')
    if (w.tasks.some(t => !t.archived && t.status !== 'Completed' && dueAt(t) >= now && dueAt(t) - now <= 3600000))
      add('Deadline','Tasks','An open task is due in the next hour.')
    if (s.focus >= p.goal) add('Focus goal','Focus','Daily focus goal reached · ' + s.focus + ' min.')
    if (w.trackers.some(t => !t.habit && !t.days.includes(today))) add('Routine','Routines','Your daily checklist still has open items.')
  }
  return { summary: summary.join(' · '), suggestion: suggestions[0] }
}
