import { useState } from 'react'
import { LockKeyhole, Moon, Power, RotateCw } from 'lucide-react'
import { WidgetCard } from '../components/WidgetCard'
import type { PowerAction } from '../../../shared/system'

const actions = [
  { id: 'lock', label: 'Lock', icon: LockKeyhole },
  { id: 'sleep', label: 'Sleep', icon: Moon },
  { id: 'restart', label: 'Restart', icon: RotateCw },
  { id: 'shutdown', label: 'Shut down', icon: Power }
] as const

export function PowerControls() {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function request(id: PowerAction) {
    setBusy(true)
    setFailed(false)
    try {
      setFailed(await window.orbit.requestPower(id) === 'failed')
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <WidgetCard title="Power controls" icon={Power}>
      <div className="power-grid">
        {actions.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" disabled={busy} onClick={() => request(id)} aria-haspopup="dialog">
            <Icon size={17} className={id === 'shutdown' ? 'text-error' : 'text-secondary'} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      {failed && <p role="alert" className="mt-3 text-sm text-warning">Windows could not complete this request. Check power settings and permissions.</p>}
    </WidgetCard>
  )
}
