import { milliseconds } from '../../../shared/productivity'
import { run, useWorkspace } from '../store/tasks'
import { useNow } from '../productivity/Common'

export function useCountdown() {
  const timer = useWorkspace(s => s.timer)
  const running = timer.since !== null
  const now = useNow(running ? 250 : 60000)
  const { left } = milliseconds(timer, Math.max(now, timer.since ?? 0))
  return {
    minutes: timer.durations[timer.mode], seconds: timer.finished ? 0 : Math.ceil(left / 1000),
    running, paused: !running && !!timer.elapsed, mode: timer.mode,
    toggle: () => void run({ type: 'timer', action: running ? 'pause' : 'start' }),
    reset: () => void run({ type: 'timer', action: 'reset' }),
    changeDuration: (minutes: number) => void run({ type: 'configure', mode: timer.mode, minutes, taskId: timer.taskId })
  }
}
