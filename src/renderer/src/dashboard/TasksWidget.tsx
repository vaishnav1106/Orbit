import { useRef, useState } from 'react'
import { Check, ListChecks, Plus, Trash2 } from 'lucide-react'
import { IconButton } from '../components/IconButton'
import { ProgressBar } from '../components/ProgressBar'
import { WidgetCard } from '../components/WidgetCard'
import { addToday, toggleTask, trash, useWorkspace } from '../store/tasks'
import { dayKey } from '../../../shared/productivity'
import { useNow } from '../productivity/Common'

import type { WidgetConfiguration } from '../../../shared/personal/widgets'

import { usePersonal } from '../personal/store'
function AddTask({project}:{project?:string}) {
  const priority=usePersonal(s=>s.options.priority)
  const [title, setTitle] = useState('')
  const ready = useWorkspace(s => s.ready)
  const input = useRef<HTMLInputElement>(null)

  return (
    <form
      className="task-form"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!title.trim()) return
        if (await addToday(title,project,priority)) setTitle(current => current === title ? '' : current)
        input.current?.focus()
      }}
    >
      <input
        ref={input}
        aria-label="New task"
        className="min-w-0 flex-1 px-3"
        type="text"
        placeholder="Add a task..."
        maxLength={180}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <IconButton type="submit" icon={Plus} label="Add task" disabled={!ready || !title.trim()} />
    </form>
  )
}

export function TasksWidget({config={},upcoming=false}:{config?:WidgetConfiguration;upcoming?:boolean}) {
  const today = dayKey(new Date(useNow()))
  const filter=config.filter??(upcoming?'Upcoming':'Today')
  const tasks = useWorkspace(s => s.tasks).filter(t => !t.archived && (!config.project || t.project===config.project) &&
    (config.completed!==false || t.status!=='Completed') && (filter==='Today' ? (t.date===today || (!t.date&&(!t.project||!!config.project))) :
      filter==='Priority'? ['High','Urgent'].includes(t.priority):filter==='Upcoming'? t.date>today:true))
  const completed = tasks.filter(task => task.status === 'Completed').length

  return (
    <WidgetCard
      title={filter==='Today'?'Today’s tasks':filter+' tasks'}
      icon={ListChecks}
      className="tasks-widget"
      action={
        <span className="text-[13px] text-secondary tabular-nums" aria-live="polite">
          {completed} of {tasks.length} done
        </span>
      }
    >
      <ProgressBar label="Task completion" max={tasks.length || 1} value={completed} className="mt-3 text-success" />
      {tasks.length > 0 ? (
        <ul className="task-list">
          {tasks.slice(0,config.limit).map((task) => (
            <li key={task.id} className="task-row">
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
                <span className="relative grid shrink-0 place-items-center">
                  <input type="checkbox" checked={task.status === 'Completed'} onChange={() => void toggleTask(task)} />
                  {task.status === 'Completed' && <Check size={13} strokeWidth={3} aria-hidden="true" className="pointer-events-none absolute text-base-bg" />}
                </span>
                <span className={`wrap-anywhere ${task.status === 'Completed' ? 'text-muted line-through' : ''}`}>{task.title}</span>
              </label>
              <IconButton icon={Trash2} label={`Delete ${task.title}`} size={15} onClick={() => void trash('task', task.id)} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty-tasks">
          <ListChecks size={24} aria-hidden="true" />
          <span>No tasks yet</span>
        </div>
      )}
      {filter==='Today' && <AddTask project={config.project}/>}
    </WidgetCard>
  )
}
