import { Activity, BatteryMedium, Cpu, MemoryStick } from 'lucide-react'
import { ProgressBar } from '../components/ProgressBar'
import { Badge, WidgetCard } from '../components/WidgetCard'

const examples = [
  { label: 'CPU', icon: Cpu, value: 32, color: 'text-accent' },
  { label: 'RAM', icon: MemoryStick, value: 58, color: 'text-[#B19BFA]' },
  { label: 'Battery', icon: BatteryMedium, value: 76, color: 'text-success' }
]

export function SystemHealthWidget() {
  return (
    <WidgetCard
      title="System health"
      icon={Activity}
      action={<Badge label="Demo" detail="Example values only. Windows telemetry is not connected." />}
    >
      <div className="health-metrics">
        {examples.map(({ label, icon: Icon, value, color }) => (
          <div className="health-reading" key={label}>
            <Icon className="text-secondary" size={17} aria-hidden="true" />
            <span>{label}</span>
            <ProgressBar label={`Demo ${label}`} value={value} className={color} />
            <span className="text-right text-secondary tabular-nums">{value}%</span>
          </div>
        ))}
      </div>
    </WidgetCard>
  )
}
