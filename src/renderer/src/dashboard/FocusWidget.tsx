import { memo, useState } from 'react'
import { ChevronDown, Pause, Pencil, Play, RotateCcw, Timer } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import { IconButton } from '../components/IconButton'
import { WidgetCard } from '../components/WidgetCard'
import { useTasks } from '../store/tasks'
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
          <span className="text-[13px] text-secondary">Choose 1–180 minutes. Changing the duration resets the session.</span>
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
  const tasks = useTasks((state) => state.tasks)
  const [id, setId] = useState('')
  const available = tasks.filter((task) => !task.done)
  const selected = available.find((task) => task.id === id)

  return (
    <label className="grid min-w-0 gap-1">
      <span className="text-[13px] text-secondary">Current task</span>
      <span className="relative flex items-center">
        <select
          className="w-full cursor-pointer appearance-none truncate pr-5 font-medium"
          value={selected?.id ?? ''}
          onChange={(event) => setId(event.target.value)}
          title={selected?.title ?? 'Deep work'}
        >
          <option value="">Deep work</option>
          {available.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute right-0 text-muted" size={16} aria-hidden="true" />
      </span>
    </label>
  )
})

export function FocusWidget() {
  const [editing, setEditing] = useState(false)
  const { minutes, seconds, running, paused, toggle, reset } = useCountdown()
  const total = minutes * 60
  const time = [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
  const label = running ? 'Pause' : paused ? 'Resume' : 'Start'

  return (
    <WidgetCard
      className="focus-widget"
      title="Focus session"
      icon={Timer}
      action={
        <button className="edit-duration" aria-label="Edit focus duration" title="Edit focus duration"
          onClick={() => setEditing(true)}>
          {minutes} min <Pencil size={13} aria-hidden="true" />
        </button>
      }
    >
      <div className="focus-content">
        <div className="timer-dial">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="56" stroke="var(--track)" />
            <circle cx="60" cy="60" r="56" stroke="var(--color-accent)" pathLength={100}
              strokeDasharray={100} strokeDashoffset={100 * (1 - seconds / total)} strokeLinecap="round" />
          </svg>
          <time role="timer" aria-label={`${time} remaining`}>{time}</time>
          <span role="status" className="text-xs text-secondary">
            {seconds === 0 ? 'Complete' : running ? 'Focusing' : paused ? 'Paused' : 'Ready'}
          </span>
        </div>
        <div className="grid min-w-0 gap-5">
          <TaskChoice />
          <div className="flex gap-2">
            <button type="button" className="primary-button flex-1" onClick={toggle}>
              {running ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
              {label}
            </button>
            <IconButton icon={RotateCcw} label="Reset focus session" className="reset-button" onClick={() => reset()} />
          </div>
        </div>
      </div>
      {editing && <DurationEditor minutes={minutes} onSave={reset} onClose={() => setEditing(false)} />}
    </WidgetCard>
  )
}
