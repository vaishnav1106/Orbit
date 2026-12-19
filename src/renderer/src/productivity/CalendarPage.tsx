import { useState } from 'react'
import { Bell, CalendarDays, ChevronLeft, ChevronRight, Clock3, ListChecks, Pencil, Plus, Trash2 } from 'lucide-react'
import { dayKey, dueAt, localDay, shiftDay, type Appointment, type Task } from '../../../shared/productivity'
import { IconButton } from '../components/IconButton'
import { run, toggleTask, trash, useWorkspace } from '../store/tasks'
import { displayDay, Editor, Empty, useNow } from './Common'
import { TaskEditor } from './TaskEditor'

function slot(date: Date) {
  return { date: dayKey(date), time: date.toTimeString().slice(0, 5) }
}

function AppointmentEditor({ item, date, reminder, close }: {
  item?: Appointment; date: string; reminder: boolean; close: () => void
}) {
  const next = slot(new Date(Date.now() + 10 * 60_000))
  const [fields, set] = useState({
    title: item?.title ?? '', date: item?.date ?? (date === dayKey() ? next.date : date),
    time: item?.time ?? next.time, reminder: item?.reminder ?? reminder, done: item?.done ?? false
  })
  return <Editor name={(item ? 'Edit ' : 'New ') + (fields.reminder ? 'reminder' : 'event')} close={close}
    submit={() => run({ type: 'appointment', id: item?.id, fields })}
    actions={item && <IconButton icon={Trash2} label="Delete entry"
      onClick={async () => { if (await trash('appointment', item.id)) close() }} />}>
    <label>Title<input className="field" required value={fields.title} maxLength={180}
      onChange={e => set({ ...fields, title: e.target.value })} /></label>
    <div className="field-pair">
      <label>Date<input className="field" type="date" max="9999-12-31" required value={fields.date}
        onChange={e => set({ ...fields, date: e.target.value })} /></label>
      <label>Time<input className="field" type="time" required value={fields.time}
        onChange={e => set({ ...fields, time: e.target.value })} /></label>
    </div>
    <label className="inline-check"><input type="checkbox" checked={fields.reminder}
      onChange={e => set({ ...fields, reminder: e.target.checked })} />Remind me at this time</label>
    <p className="subtle">ORBIT checks reminders while open and catches up when you next launch it.</p>
  </Editor>
}

import {usePersonal} from '../personal/store'
export function CalendarPage({ reminders = false }: { reminders?: boolean }) {
  const now = useNow()
  const today = dayKey(new Date(now))
  const [selected, select] = useState(today)
  const [editor, edit] = useState<Appointment | 'new'>()
  const [taskEditor, editTask] = useState<Task | 'new'>()
  const { tasks, appointments } = useWorkspace()
  const first = selected.slice(0, 8) + '01'
  const options=usePersonal(s=>s.options)
  const sunday=options.week==='Sunday'
  const start = shiftDay(first, -(localDay(first).getDay() + (sunday?0:6)) % 7)
  const scheduled = tasks.filter(t => t.date && !t.archived)
  const items = appointments.filter(a => reminders ? a.reminder : a.date === selected)
    .sort((a, b) => Number(a.done) - Number(b.done) || dueAt(a) - dueAt(b))
  const due = reminders ? [] : scheduled.filter(t => t.date === selected).sort((a, b) => dueAt(a) - dueAt(b))
  const title = localDay(first).toLocaleDateString(options.locale, { month: 'long', year: 'numeric' })
  function month(offset: number) {
    const date = localDay(first)
    date.setMonth(date.getMonth() + offset)
    if (date.getFullYear() > 0 && date.getFullYear() <= 9999) select(dayKey(date))
  }
  function change(item: Appointment, snooze = false) {
    const { title, date, time, reminder, done } = item
    const when = snooze ? slot(new Date(Date.now() + 10 * 60_000)) : { date, time }
    void run({ type: 'appointment', id: item.id, fields: { ...when, title, reminder, done: snooze ? false : !done } })
  }
  return <section className="suite">
    <div className="suite-line">
      {reminders ? <div><h2>Reminders</h2><p className="subtle">{items.filter(i => !i.done).length} pending · Alerts while ORBIT is open</p></div> :
        <div className="suite-tools">
          <h2>{title}</h2><IconButton label="Previous month" icon={ChevronLeft} onClick={() => month(-1)} />
          <IconButton label="Next month" icon={ChevronRight} onClick={() => month(1)} />
          <button className="secondary-button" onClick={() => select(today)}>Today</button>
        </div>}
      <button className="primary-button" onClick={() => edit('new')}><Plus size={16} />{reminders ? 'New reminder' : 'New event'}</button>
    </div>
    <div className={reminders ? '' : 'calendar-layout'}>
      {!reminders && <div className="suite-card month">
        {(sunday?['Sun','Mon','Tue','Wed','Thu','Fri','Sat']:['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']).map(label => <span key={label}>{label}</span>)}
        {Array.from({ length: 42 }, (_, i) => {
          const date = shiftDay(start, i)
          const count = scheduled.filter(t => t.date === date).length
          const events = appointments.filter(a => a.date === date).length
          return <button key={date} disabled={date.length !== 10 || date < '0001-01-01'} data-out={date.slice(0, 7) !== first.slice(0, 7)}
            aria-current={date === today ? 'date' : undefined} aria-pressed={date === selected}
            aria-label={date + ', ' + count + ' tasks, ' + events + ' events'} onClick={() => select(date)}>
            <span>{localDay(date).getDate()}</span>
            <span className="day-dots">{!!count && <i />}{!!events && <i className="event-dot" />}</span>
          </button>
        })}
      </div>}
      <section className="suite-card">
        <div className="suite-line"><h3>{reminders ? <Bell size={16} /> : <CalendarDays size={16} />}
          {reminders ? 'Schedule' : displayDay(selected)}</h3>
          {!reminders && <button className="secondary-button" onClick={() => editTask('new')}><Plus size={14} />Task</button>}
        </div>
        {!items.length && !due.length && <Empty icon={reminders ? Bell : CalendarDays}>
          {reminders ? 'No reminders yet.' : 'Nothing scheduled for this day.'}
        </Empty>}
        {items.map(a => <div className="log-row" key={a.id}>
          <input type="checkbox" checked={a.done} aria-label={'Complete ' + a.title} onChange={() => change(a)} />
          <button className="min-w-0 flex-1 text-left wrap-anywhere" onClick={() => edit(a)}>
            <strong className={a.done ? 'text-muted line-through' : ''}>{a.title}</strong>
            <span className={'item-meta ' + (!a.done && dueAt(a) <= now ? 'text-warning' : '')}>
              {a.reminder && <Bell size={13} />}{displayDay(a.date)} · {a.time}
            </span>
          </button>
          {a.reminder && !a.done && dueAt(a) <= now && <IconButton icon={Clock3} label="Snooze 10 minutes" onClick={() => change(a, true)} />}
          <IconButton icon={Pencil} size={15} label={'Edit ' + a.title} onClick={() => edit(a)} />
        </div>)}
        {due.map(task => <div className="log-row" key={task.id}>
          <input type="checkbox" checked={task.status === 'Completed'} aria-label={'Complete ' + task.title}
            onChange={() => void toggleTask(task)} />
          <button className="min-w-0 flex-1 text-left wrap-anywhere" onClick={() => editTask(task)}>
            <strong className={task.status === 'Completed' ? 'text-muted line-through' : ''}>{task.title}</strong>
            <span className="item-meta"><ListChecks size={14} />{task.time || 'All day'} · {task.priority}</span>
          </button>
        </div>)}
      </section>
    </div>
    {editor && <AppointmentEditor item={editor === 'new' ? undefined : editor} date={reminders ? today : selected}
      reminder={reminders} close={() => edit(undefined)} />}
    {taskEditor && <TaskEditor task={taskEditor === 'new' ? undefined : taskEditor} date={selected} close={() => editTask(undefined)} />}
  </section>
}
