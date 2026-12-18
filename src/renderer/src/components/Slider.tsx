import { useEffect, useRef, useState, type ReactNode } from 'react'

interface SliderProps {
  label: string
  icon: ReactNode
  value: number | undefined
  unavailable: string
  onChange: (value: number) => Promise<boolean>
  onError: (message: string) => void
}

export function Slider({ label, icon, value, unavailable, onChange, onError }: SliderProps) {
  const [draft, setDraft] = useState<number | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const revision = useRef(0)
  const writes = useRef(Promise.resolve())
  const shown = draft ?? value

  useEffect(() => () => {
    revision.current++
    clearTimeout(timer.current)
  }, [])

  function change(level: number) {
    setDraft(level)
    onError('')
    const token = ++revision.current
    clearTimeout(timer.current)
    // Coalesce a drag and serialize writes even on slow monitor firmware.
    timer.current = window.setTimeout(() => {
      writes.current = writes.current.then(async () => {
        if (token !== revision.current) return
        const success = await onChange(level).catch(() => false)
        if (token !== revision.current) return
        setDraft(null)
        if (!success) onError(`Could not change ${label.toLowerCase()}. Check the device or its permissions.`)
      })
    }, 150)
  }

  return (
    <div className="slider">
      <div className="flex items-center gap-2.5">
        {icon}
        {label}
        <span className="ml-auto text-secondary tabular-nums">{value == null ? '—' : `${shown}%`}</span>
      </div>
      {value == null ? (
        <span className="text-xs text-secondary">{unavailable}</span>
      ) : (
        <input
          type="range"
          min={0}
          max={100}
          aria-label={label}
          value={shown}
          aria-valuetext={`${shown}%`}
          style={{ backgroundSize: `${shown}% 5px` }}
          onChange={(event) => change(event.target.valueAsNumber)}
        />
      )}
    </div>
  )
}
