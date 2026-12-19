import { Activity, BatteryMedium, BatteryCharging, Cpu, MemoryStick } from 'lucide-react'
import { ProgressBar } from '../components/ProgressBar'
import { WidgetCard } from '../components/WidgetCard'
import { useSystem } from '../store/system'
import { percent } from '../system/format'

import { useEffect,useState } from 'react'
import type { WidgetConfiguration } from '../../../shared/personal/widgets'
import {usePersonal} from '../personal/store'
export function SystemHealthWidget({config={}}:{config?:WidgetConfiguration}) {
  const [snapshot,set]=useState(useSystem.getState().snapshot)
  useEffect(()=>{
    set(useSystem.getState().snapshot)
    if (!config.refresh || config.refresh==='Live') return useSystem.subscribe(s=>set(s.snapshot))
    const timer=setInterval(()=>set(useSystem.getState().snapshot),parseInt(config.refresh)*1000)
    return ()=>clearInterval(timer)
  },[config.refresh])
  const detailed=usePersonal(s=>s.options.performance==='Detailed')
  const chart=(config.chart??detailed) && snapshot?.history.slice(-30)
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
        {readings.filter((_,i)=>!config.metrics || config.metrics.includes((['CPU','RAM','Battery'] as const)[i])).map(({ label, icon: Icon, value, color }) => (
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
      {chart && chart.length>1 && <svg viewBox="0 0 150 30" className="mt-3 max-h-16" role="img" aria-label="Recent processor and memory usage, latest values above">
        {(['cpu','memory'] as const).map((key,i)=><polyline key={key} stroke={i?'var(--chart-alt)':'var(--color-accent)'} fill="none"
          points={chart.map((p,x)=>p[key]==null?'':(x*149/(chart.length-1))+','+(29-p[key]*.28)).join(' ')} />)}
      </svg>}
    </WidgetCard>
  )
}
