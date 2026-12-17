interface ProgressBarProps {
  label: string
  value: number
  max?: number
  className?: string
}

export function ProgressBar({ label, value, max = 100, className = '' }: ProgressBarProps) {
  return (
    <progress
      aria-label={label}
      value={value}
      max={max}
      className={`progress-bar ${className}`}
    />
  )
}
