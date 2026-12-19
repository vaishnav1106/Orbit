import { Activity, BatteryMedium, BatteryCharging, Cpu, MemoryStick } from 'lucide-react'
import { ProgressBar } from '../components/ProgressBar'
import { WidgetCard } from '../components/WidgetCard'
import { useSystem } from '../store/system'
import { percent } from '../system/format'

export function SystemHealthWidget() {
  const snapshot = useSystem((state) => state.snapshot)
  const battery = snapshot?.battery
  const readings = [
    { label: 'CPU', icon: Cpu, value: snapshot?.cpu, color: 'text-accent' },
    { label: 'RAM', icon: MemoryStick, value: snapshot?.memory?.percent, color: 'text-[var(--chart-alt)]' },
    { label: 'Battery', icon: battery?.charging ? BatteryCharging : BatteryMedium,
      value: battery?.percent, color: 'text-success' }
  ]
  return (
    <WidgetCard title="System health" icon={Activity}>
      <div className="health-metrics">
        {readings.map(({ label, icon: Icon, value, color }) => (
          <div className="health-reading" key={label}>
            <Icon className="text-secondary" size={17} aria-hidden="true" />
            <span>{label}</span>
            {value == null ? (
              <span className="col-span-2 text-right text-xs text-secondary">
                {label === 'Battery' && battery?.present === false ? 'No battery' : 'Unavailable'}
              </span>
            ) : (
              <>
                <ProgressBar label={label} value={value} className={color} />
                <span className="text-right text-secondary tabular-nums">{percent(value)}</span>
              </>
            )}
          </div>
        ))}
      </div>
    </WidgetCard>
  )
}
