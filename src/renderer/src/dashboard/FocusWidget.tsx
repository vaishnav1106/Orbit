import { memo, useState } from 'react'
import { ChevronDown, Pause, Pencil, Play, RotateCcw, Timer } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import { IconButton } from '../components/IconButton'
import { WidgetCard } from '../components/WidgetCard'
import { run, useWorkspace } from '../store/tasks'
import { isBreak } from '../../../shared/productivity'
import { useCountdown } from './useCountdown'

interface DurationEditorProps {
  minutes: number
  onSave: (duration: number) => void
  onClose: () => void
}

function DurationEditor({ minutes, onSave, onClose }: DurationEditorProps) {
  return (
    <Dialog label="Edit focus duration" onClose={onClose}>
      <form
        className="grid gap-5 p-6"
        onSubmit={(event) => {
          event.preventDefault()
          const value = Number(new FormData(event.currentTarget).get('minutes'))
          if (value !== minutes) onSave(value)
          onClose()
        }}
      >
        <h2 className="text-lg font-semibold">Focus duration</h2>
        <label className="grid gap-2">
          Minutes
          <input className="rounded-lg border border-line bg-base-bg px-3 py-2" type="number" name="minutes"
            min={1} max={180} step={1} defaultValue={minutes} required />
          <span className="text-[13px] text-secondary">Choose 1–180 minutes for this mode.</span>
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary-button">Save</button>
        </div>
      </form>
    </Dialog>
  )
}

const TaskChoice = memo(function TaskChoice() {
  const tasks = useWorkspace(s => s.tasks)
  const timer = useWorkspace(s => s.timer)
  const id = timer.taskId
  const available = tasks.filter(task => task.id === id || (!task.archived && task.status !== 'Completed'))
  const selected = available.find((task) => task.id === id)
  if (isBreak(timer.mode)) return <span className="text-secondary">{timer.mode}</span>

  return (
    <label className="grid min-w-0 gap-1">
      <span className="text-[13px] text-secondary">Current task</span>
      <span className="relative flex items-center">
        <select
          className="w-full cursor-pointer appearance-none truncate pr-5 font-medium"
          value={selected?.id ?? ''}
          disabled={timer.since !== null || !!timer.elapsed}
          onChange={event => void run({ type: 'configure', mode: timer.mode, minutes: timer.durations[timer.mode], taskId: event.target.value })}
          title={selected?.title ?? 'Deep work'}
        >
          <option value="">{timer.mode}</option>
          {available.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute right-0 text-muted" size={16} aria-hidden="true" />
      </span>
    </label>
  )
})

import type { WidgetConfiguration } from '../../../shared/personal/widgets'
import { useAssistant } from '../assistant/store'
export function FocusWidget({config={}}:{config?:WidgetConfiguration}) {
  const goal=useAssistant(s=>s.config.preferences.goal)
  const [editing, setEditing] = useState(false)
  const { minutes, seconds, running, paused, toggle, reset, changeDuration, mode } = useCountdown()
  const preset=config.duration && !running && !paused ? config.duration : undefined
  const total = (preset??minutes) * 60
  const shown=preset?total:seconds
  async function start(){
    if(preset && !await run({type:'configure',mode:'Custom',minutes:preset,taskId:useWorkspace.getState().timer.taskId})) return
    toggle()
  }
  const time = [Math.floor(shown / 60), shown % 60].map((n) => String(n).padStart(2, '0')).join(':')
  const label = running ? 'Pause' : paused ? 'Resume' : 'Start'

  return (
    <WidgetCard
      className="focus-widget"
      title="Focus session"
      icon={Timer}
      action={
        <button className="edit-duration" disabled={running || paused || !!preset} aria-label="Edit focus duration" title="Edit focus duration"
          onClick={() => setEditing(true)}>
          {preset??minutes} min <Pencil size={13} aria-hidden="true" />
        </button>
      }
    >
      <div className="focus-content">
        <div className="timer-dial">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="56" stroke="var(--track)" />
            <circle cx="60" cy="60" r="56" stroke="var(--color-accent)" pathLength={100}
              strokeDasharray={100} strokeDashoffset={100 * (1 - shown / total)} strokeLinecap="round" />
          </svg>
          <time role="timer" aria-label={`${time} remaining`}>{time}</time>
          <span role="status" className="text-xs text-secondary">
            {seconds === 0 ? 'Complete' : running ? isBreak(mode) ? 'Resting' : 'Focusing' : paused ? 'Paused' : 'Ready'}
          </span>
        </div>
        <div className="grid min-w-0 gap-5">
          {config.task!==false && <TaskChoice />}
          {config.goal && <p className="subtle">Daily goal · {goal} min</p>}
          <div className="flex gap-2">
            <button type="button" className="primary-button flex-1" onClick={()=>void start()}>
              {running ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
              {label}
            </button>
            <IconButton icon={RotateCcw} label="Reset focus session" className="reset-button" onClick={() => reset()} />
          </div>
        </div>
      </div>
      {editing && <DurationEditor minutes={minutes} onSave={changeDuration} onClose={() => setEditing(false)} />}
    </WidgetCard>
  )
}
