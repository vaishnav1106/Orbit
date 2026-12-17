import { useEffect, useState } from 'react'

export function useCountdown() {
  const [minutes, setMinutes] = useState(45)
  const [remaining, setRemaining] = useState(minutes * 60000)
  const [deadline, setDeadline] = useState<number | null>(null)

  useEffect(() => {
    if (deadline === null) return
    let timeout: number
    function tick(end: number) {
      const left = Math.max(0, end - Date.now())
      setRemaining(left)
      if (left === 0) {
        setDeadline(null)
      } else {
        timeout = window.setTimeout(() => tick(end), left % 1000 || 1000)
      }
    }
    tick(deadline)
    return () => window.clearTimeout(timeout)
  }, [deadline])

  function toggle() {
    if (deadline !== null) {
      setRemaining(Math.max(0, deadline - Date.now()))
      setDeadline(null)
    } else {
      setDeadline(Date.now() + (remaining || minutes * 60000))
    }
  }

  function reset(duration = minutes) {
    setDeadline(null)
    setMinutes(duration)
    setRemaining(duration * 60000)
  }

  const running = deadline !== null
  const paused = !running && remaining > 0 && remaining < minutes * 60000
  return { minutes, seconds: Math.ceil(remaining / 1000), running, paused, toggle, reset }
}
