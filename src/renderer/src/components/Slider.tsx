import type { LucideIcon } from 'lucide-react'

interface SliderProps {
  label: string
  icon: LucideIcon
  value: number
  onChange: (value: number) => void
}

export function Slider({ label, icon: Icon, value, onChange }: SliderProps) {
  return (
    <label className="slider">
      <span className="flex items-center gap-2.5">
        <Icon size={17} className="text-secondary" aria-hidden="true" />
        {label}
        <span className="ml-auto text-secondary tabular-nums" aria-hidden="true">{value}%</span>
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={value}
        aria-valuetext={`${value}%`}
        style={{ backgroundSize: `${value}% 5px` }}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </label>
  )
}
