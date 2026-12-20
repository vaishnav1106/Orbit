import { useState } from 'react'
import { Check, Flame, ListChecks, Pencil, Plus, Repeat2, Timer, Trash2, type LucideIcon } from 'lucide-react'
import { dayKey, isBreak, localDay, shiftDay, type Tracker } from '../../../shared/productivity'
import { IconButton } from '../components/IconButton'
import { ProgressBar } from '../components/ProgressBar'
import { run, trash, useWorkspace } from '../store/tasks'
import { duration, Editor, Empty, useNow } from './Common'
import { Listening } from '../media/Listening'

function streak(tracker: Tracker, today: string) {
  const days = new Set(tracker.days)
  let current = days.has(today) ? today : shiftDay(today, -1)
  let count = 0
  while (days.has(current)) { count++; current = shiftDay(current, -1) }
  return count
}

const week = (today: string) => Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6))
const weekday = (key: string) => localDay(key).toLocaleDateString(undefined, { weekday: 'short' })

export function TrackerPage({ habit = false }: { habit?: boolean }) {
  const today = dayKey(new Date(useNow()))
  const entries = useWorkspace(s => s.trackers).filter(t => t.habit === habit)
  const done = entries.filter(t => t.days.includes(today)).length
  const [editor, edit] = useState<Tracker | 'new'>()
  const [title, setTitle] = useState('')
  const noun = habit ? 'habit' : 'step'
  const Icon = habit ? Flame : Repeat2
  return <section className="suite">
    <div className="suite-line">
      <div><h2>{habit ? 'Daily habits' : 'Daily routine'}</h2>
        <p className="subtle">{done} of {entries.length} complete today</p>
      </div>
      <button className="primary-button" onClick={() => { edit('new'); setTitle('') }}><Plus size={16} />Add {noun}</button>
    </div>
    <div className="suite-card">
      <h3><Icon size={16} />{habit ? 'Last seven days' : 'Today’s checklist'}</h3>
      <ProgressBar value={done} max={entries.length || 1} label="Today’s progress" className="my-4 text-success" />
      {!entries.length && <Empty icon={Icon}>{habit ? 'Add a habit to build a daily streak.' :
        'Add the steps you want to repeat each day.'}</Empty>}
      {entries.map(item => <div className="log-row tracker" key={item.id}>
        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
          <input type="checkbox" checked={item.days.includes(today)}
            onChange={() => void run({ type: 'check', id: item.id, day: today })} />
          <span className="min-w-0 wrap-anywhere">
            <strong>{item.title}</strong>
            {habit && <span className="item-meta text-warning"><Flame size={13} />{streak(item, today)} day streak</span>}
          </span>
        </label>
        {habit && <div className="habit-week">{week(today).map(day => <button key={day} title={day}
          aria-label={item.title + ' ' + day} aria-pressed={item.days.includes(day)}
          onClick={() => void run({ type: 'check', id: item.id, day })}>
          {weekday(day)}<span>{item.days.includes(day) ? <Check size={15} /> : localDay(day).getDate()}</span>
        </button>)}</div>}
        <IconButton icon={Pencil} label={'Edit ' + item.title} onClick={() => { edit(item); setTitle(item.title) }} />
        <IconButton icon={Trash2} label={'Delete ' + item.title} onClick={() => void trash('tracker', item.id)} />
      </div>)}
    </div>
    {editor && <Editor name={(editor === 'new' ? 'New ' : 'Edit ') + noun} close={() => edit(undefined)}
      submit={() => run({ type: 'tracker', id: editor === 'new' ? undefined : editor.id, title, habit })}>
      <label>Name<input className="field" value={title} onChange={e => setTitle(e.target.value)} required maxLength={180} /></label>
    </Editor>}
  </section>
}

function Metric({ icon: Icon, name, value }: { icon: LucideIcon; name: string; value: string | number }) {
  return <section className="suite-card"><h3><Icon size={17} />{name}</h3><p className="metric">{value}</p></section>
}

export function InsightsPage({web=false}:{web?:boolean}) {
  const today = dayKey(new Date(useNow()))
  const { tasks, trackers, sessions } = useWorkspace()
  const days = week(today).map(day => ({
    day,
    focus: sessions.filter(s => !isBreak(s.mode) && dayKey(new Date(s.end)) === day).reduce((sum, s) => sum + s.duration, 0),
    done: tasks.filter(t => t.completed && dayKey(new Date(t.completed)) === day).length,
    checks: trackers.filter(t => t.days.includes(day)).length
  }))
  const peak = Math.max(1, ...days.map(d => d.focus))
  return <section className="suite">
    <div><h2>Last seven days</h2><p className="subtle">Finished focus sessions, completed tasks and daily check-ins</p></div>
    <div className="metrics">
      <Metric icon={Timer} name="Focus time" value={duration(days.reduce((total, d) => total + d.focus, 0))} />
      <Metric icon={ListChecks} name="Tasks done" value={days.reduce((total, d) => total + d.done, 0)} />
      <Metric icon={Flame} name="Habits & routine steps" value={days.reduce((total, d) => total + d.checks, 0)} />
    </div>
    <section className="suite-card">
      <h3><Timer size={16} />Daily activity</h3>
      <table className="insights-table">
        <thead><tr><th>Day</th><th>Focus</th><th>Tasks</th><th>Check-ins</th></tr></thead>
        <tbody>{days.map(d => <tr key={d.day}>
          <th scope="row">{d.day === today ? 'Today' : weekday(d.day)}</th>
          <td><div className="flex items-center gap-3"><ProgressBar label={d.day + ' focus'} value={d.focus} max={peak} />{duration(d.focus)}</div></td>
          <td>{d.done}</td><td>{d.checks}</td>
        </tr>)}</tbody>
      </table>
    </section>
    {!web&&<Listening compact />}
  </section>
}
