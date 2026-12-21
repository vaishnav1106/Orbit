import {
  ArrowDown, ArrowUp, BatteryCharging, BatteryMedium, CircuitBoard, Cpu, HardDrive,
  MemoryStick, Network, type LucideIcon
} from 'lucide-react'
import type { Battery, Drive, SystemSnapshot } from '../../../shared/system'
import { QuickControlsWidget } from '../dashboard/QuickControlsWidget'
import { ProgressBar } from '../components/ProgressBar'
import { WidgetCard } from '../components/WidgetCard'
import { useSystem } from '../store/system'
import { ActivityChart } from './ActivityChart'
import { PowerControls } from './PowerControls'
import { bytes, duration, percent, rate } from './format'

function Summary({ icon: Icon, label, value, detail, tone }: {
  icon: LucideIcon; label: string; value?: number | null; detail: string; tone: string
}) {
  return (
    <section className={`widget summary ${tone}`}>
      <h2><Icon size={17} aria-hidden="true" />{label}</h2>
      <strong>{percent(value)}</strong>
      {value != null && <ProgressBar label={label} value={value} className="text-current" />}
      <p>{detail}</p>
    </section>
  )
}

function Details({ items }: { items: [string, string | null | undefined][] }) {
  return (
    <dl className="system-details">
      {items.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value || 'Unavailable'}</dd></div>
      ))}
    </dl>
  )
}

function batteryState(battery: Battery | null) {
  if (!battery) return 'Unavailable'
  if (!battery.present) return 'No battery detected'
  if (battery.charging) return 'Charging'
  if (battery.ac === false) return 'Discharging'
  if (battery.ac) return battery.percent === 100 ? 'Fully charged' : 'Plugged in'
  return 'Status unavailable'
}

function Storage({ drives }: { drives: Drive[] | null }) {
  return (
    <WidgetCard title="Local drives" icon={HardDrive}>
      {!drives?.length && <p className="mt-4 text-secondary">No accessible local drives</p>}
      {drives?.map(({ id, label, capacity }) => (
        <div className="mt-4" key={id}>
          <div className="mb-2 flex justify-between gap-3">
            <span className="truncate">{label || 'Local drive'} ({id})</span>
            <span className="text-secondary">{percent(capacity?.percent)}</span>
          </div>
          {capacity ? (
            <>
              <ProgressBar label={`Usage on ${id}`} value={capacity.percent}
                className={capacity.percent >= 90 ? 'text-warning' : 'text-accent'} />
              <p className="mt-1.5 text-xs text-secondary">
                {bytes(capacity.used)} of {bytes(capacity.total)} used · {bytes(capacity.available)} free
              </p>
            </>
          ) : <p className="text-xs text-muted">Drive unavailable</p>}
        </div>
      ))}
    </WidgetCard>
  )
}

function NetworkPanel({ snapshot }: { snapshot: SystemSnapshot }) {
  const { network, history } = snapshot
  const link = network?.connected ? network : null
  const status = !network ? 'Unavailable' : link ? 'Connected' : 'Disconnected'
  return (
    <WidgetCard title="Network activity" icon={Network} className="network-panel"
      action={<span className={`text-xs ${link ? 'text-success' : 'text-secondary'}`}>{status}</span>}>
      <div className="network-body">
        <div className="min-w-0">
          <div className="transfer-rates">
            <span><ArrowDown className="series-down" size={16} />Download <b>{rate(link?.down)}</b></span>
            <span><ArrowUp className="series-up" size={16} />Upload <b>{rate(link?.up)}</b></span>
          </div>
          <ActivityChart history={history} metric="network" />
        </div>
        <Details items={[
          ['Interface', link && (link.kind === link.name ? link.kind : `${link.name} · ${link.kind}`)],
          ['Local IP', link?.ip],
          ['Received', bytes(link?.received)],
          ['Sent', bytes(link?.sent)]
        ]} />
      </div>
    </WidgetCard>
  )
}

import {Monitoring} from './Monitoring'
export function SystemPage(){return <Monitoring><Overview/></Monitoring>}
function Overview() {
  const { snapshot: s, disconnected } = useSystem()
  if (!s) return (
    <div className="widget" role="status">
      {disconnected ? 'System connection lost. Reconnecting…' : 'Reading system information…'}
    </div>
  )
  const { hardware: hw, battery, memory, drives, commit } = s
  const space = drives?.reduce((sum, drive) => {
    if (drive.capacity) {
      sum.total += drive.capacity.total
      sum.available += drive.capacity.available
    }
    return sum
  }, { total: 0, available: 0 })
  const speed = s.frequency ? (s.frequency / 1000).toFixed(2) + ' GHz' : null

  return (
    <div className="system-page">
      {!s.nativeAvailable && <p role="status" className="text-warning">Windows services unavailable. Showing local processor and memory data.</p>}
      <div className="overview">
        <Summary label="CPU" icon={Cpu} value={s.cpu} tone="series-cpu"
          detail={speed ?? (s.logical ? `${s.logical} logical processors` : 'Unavailable')} />
        <Summary label="Memory" icon={MemoryStick} value={memory?.percent} tone="series-memory"
          detail={memory ? `${bytes(memory.used)} / ${bytes(memory.total)}` : 'Unavailable'} />
        <Summary label="Battery" icon={battery?.charging ? BatteryCharging : BatteryMedium}
          value={battery?.percent} tone="text-success" detail={batteryState(battery)} />
        <Summary label="Storage" icon={HardDrive} tone="text-warning"
          value={space?.total ? Math.round((space.total - space.available) / space.total * 100) : null}
          detail={space?.total ? bytes(space.available) + ' free' : 'Unavailable'} />
      </div>
      <div className="system-grid">
        <WidgetCard title="CPU activity" icon={Cpu} action={<b className="series-cpu">{percent(s.cpu)}</b>}>
          <ActivityChart history={s.history} metric="cpu" />
          <div className="chart-note">
            <span>{hw?.cores ?? '—'} physical · {s.logical || '—'} logical</span>
            <span>{speed ?? 'Frequency unavailable'}</span>
          </div>
          {!!s.cores.length && (
            <details className="mt-3">
              <summary className="cursor-pointer text-[13px] text-accent">Logical processor usage</summary>
              <div className="logical-list">
                {s.cores.map((value, index) => (
                  <div key={index} className="flex items-center justify-between gap-2">
                    <span>CPU {index}</span>
                    {value != null && <ProgressBar label={`CPU ${index}`} value={value} />}
                    <span>{percent(value)}</span>
                  </div>
                ))}
              </div>
            </details>
          )}
        </WidgetCard>
        <WidgetCard title="Memory activity" icon={MemoryStick} action={<b className="series-memory">{percent(memory?.percent)}</b>}>
          <ActivityChart history={s.history} metric="memory" />
          <div className="chart-note">
            <span>{bytes(memory?.used)} used</span><span>{bytes(memory?.available)} available</span>
          </div>
          <p className="mt-3 text-[13px] text-secondary">
            Committed memory · {commit ? `${bytes(commit.used)} / ${bytes(commit.limit)}` : 'Unavailable'}
          </p>
        </WidgetCard>
        <NetworkPanel snapshot={s} />
        <QuickControlsWidget detailed />
        <WidgetCard title="Battery & power" icon={BatteryMedium}>
          <Details items={[
            ['Status', batteryState(battery)],
            ['AC power', battery?.ac == null ? null : battery.ac ? 'Connected' : 'Disconnected'],
            ['Estimated time left', duration(battery?.seconds)],
            ['Battery health', battery?.present && hw?.health != null ? percent(hw.health) : null]
          ]} />
        </WidgetCard>
        <WidgetCard title="Hardware information" icon={CircuitBoard}>
          <Details items={[
            ['Manufacturer', hw?.manufacturer],
            ['Model', hw?.model],
            ['Operating system', hw?.windows],
            ['Architecture', hw?.architecture],
            ['CPU manufacturer', hw?.vendor],
            ['Processor', hw?.processor],
            ['CPU temperature', 'Unavailable'],
            ['Graphics', hw?.gpu.join(', ')],
            ['Installed RAM', bytes(hw?.installed)],
            ['Available storage', bytes(space?.total ? space.available : null)],
            ['System uptime', duration(s.uptime)]
          ]} />
        </WidgetCard>
        <Storage drives={drives} />
      </div>
      <PowerControls />
    </div>
  )
}
