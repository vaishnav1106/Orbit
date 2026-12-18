import { useCallback, useEffect, useState } from 'react'
import { AppWindow, ExternalLink, RefreshCw, Speaker, Volume2, VolumeX } from 'lucide-react'
import type { MixerState, MixRequest } from '../../../shared/media'
import { Slider } from '../components/Slider'
import { IconButton } from '../components/IconButton'
import { useSystem } from '../store/system'
import { notify } from '../store/tasks'
import { Empty } from '../productivity/Common'

function Mute({ muted, label, toggle }: { muted: boolean; label: string; toggle: () => Promise<boolean> }) {
  return <IconButton icon={muted ? VolumeX : Volume2} label={(muted ? 'Unmute ' : 'Mute ') + label}
    aria-pressed={muted} onClick={() => void toggle().catch(() => false).then(ok => {
      if (!ok) notify('Audio session is unavailable or mute was denied.')
    })} />
}

export function MasterVolume() {
  const audio = useSystem(s => s.snapshot?.audio)
  return <Slider label="Windows volume" value={audio?.volume} onChange={window.orbit.setVolume} onError={notify}
    unavailable="No supported output" icon={audio && <Mute muted={audio.muted} label="Windows" toggle={() => window.orbit.setMute(!audio.muted)} />} />
}

export function AudioMixer() {
  const [data, set] = useState<MixerState | null>()
  const [device, select] = useState('')
  const request = useCallback(async (op: MixRequest) => {
    const next = await window.orbit.mixer(op).catch(() => null)
    set(next)
    if (op.type === 'read') return !!next
    const session = next?.sessions.find(s => s.id === op.id)
    return op.type === 'mute' ? session?.muted === op.muted : session?.volume === op.level
  }, [])
  useEffect(() => {
    let timer: number
    let closed = false
    async function read() {
      clearTimeout(timer)
      if (!document.hidden) await request({ type: 'read' })
      if (!closed) timer = window.setTimeout(read, 3000)
    }
    void read()
    return () => { closed = true; clearTimeout(timer) }
  }, [request])
  const current = data?.devices.find(d => d.current)
  const selected = data?.devices.find(d => d.id === device) ?? current ?? data?.devices[0]
  const sessions = data?.sessions.filter(s => s.endpoint === selected?.id) ?? []
  return <section className="music-panes">
    <section className="suite-card">
      <div className="suite-line"><h3><AppWindow size={17} />Application volume</h3>
        <IconButton label="Refresh devices" icon={RefreshCw} onClick={() => void request({ type: 'read' })} />
      </div>
      <label className="grid gap-2 my-4 text-secondary">Show sessions on
        <select className="field" value={selected?.id || ''} onChange={e => select(e.target.value)}>
          {data?.devices.map(d => <option value={d.id} key={d.id}>{d.name}{d.current ? ' · Default' : ''}</option>)}
        </select>
      </label>
      {sessions.map((s,i) => <div className="py-3 border-t border-line" key={s.id}>
        <Slider label={s.name + (sessions.filter(x => x.name === s.name).length > 1 ? ' · ' + (i + 1) : '') + (s.active ? '' : ' · Idle')}
          value={s.volume} unavailable="Volume unavailable" onError={notify}
          icon={<Mute muted={s.muted} label={s.name} toggle={() => request({ type: 'mute', id: s.id, muted: !s.muted })} />}
          onChange={level => request({ type: 'volume', id: s.id, level })} />
      </div>)}
      {!sessions.length && <Empty icon={Volume2}>{data === undefined ? 'Checking Windows audio…' :
        data ? 'No adjustable sessions on this device.' : 'Windows audio unavailable.'}</Empty>}
    </section>
    <div className="suite-card">
      <h3><Speaker size={17} />Default output</h3>
      <p className="font-semibold wrap-anywhere">{current?.name || 'Default device unavailable'}</p>
      <p className="subtle mb-4">{current?.kind}</p>
      <MasterVolume />
      <p className="subtle mt-6">To switch your default output, choose a device in Windows.</p>
      <button className="secondary-button text-accent mt-2" onClick={() => void window.orbit.soundSettings().then(ok => {
        if (!ok) notify('Unable to open Windows Sound Settings.')
      })}>Sound settings <ExternalLink size={15} /></button>
    </div>
  </section>
}
