import { useEffect, useRef, useState } from 'react'
import { Keyboard, Moon, PictureInPicture2, Pin } from 'lucide-react'
import { shortcuts, visuals, type Shortcut } from '../../../shared/controls'
import type { MediaSession } from '../../../shared/media'
import { Select, useNow } from '../productivity/Common'
import { center, prefer, useCenter } from './center'
import { audio } from './player'
import { notify } from '../store/tasks'

export function MiniButton() {
  return <button className="secondary-button text-accent" onClick={() => void center({ type: 'open' })}>
    <PictureInPicture2 size={17} />Mini player</button>
}

export function Sleep({ session }: { session?: MediaSession }) {
  const timer = useCenter(s => s.sleep)
  const now = useNow(timer ? 1000 : 60000)
  const [preset, choose] = useState('30')
  const [custom, value] = useState('20')
  const minutes = Number(preset || custom)
  const canPause = session?.id === 'local' || session?.capabilities.includes('pause')
  const left = Math.max(0, Math.ceil(((timer?.deadline ?? 0) - now) / 1000))
  return <section className="suite-card">
    <h3><Moon size={17} />Sleep timer</h3>
    <div className="suite-tools">
      <span className="flex-1 min-w-32 wrap-anywhere">{timer ?
        timer.name + ' · ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') :
        canPause ? 'Pause ' + session?.name : 'Choose a source with pause support.'}</span>
      <select className="field" aria-label="Sleep timer duration" value={preset} onChange={e => choose(e.target.value)}>
        {[15,30,45,60,90].map(n => <option value={n} key={n}>{n} minutes</option>)}<option value="">Custom</option>
      </select>
      {!preset && <input className="field w-24" aria-label="Custom minutes" type="number" min={1} max={1440} value={custom} onChange={e => value(e.target.value)} />}
      <button className="primary-button" disabled={(!timer && !canPause) || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440}
        onClick={() => void center(timer ? { type: 'extend', minutes } :
          { type: 'sleep', name: session!.name, target: session!.id, minutes })}>{timer ? 'Extend' : 'Start timer'}</button>
      {timer && <button className="secondary-button" onClick={() => void center({ type: 'cancel' })}>Cancel timer</button>}
    </div>
  </section>
}

import {useDesktop} from '../personal/store'
export function MediaSettings() {
  const { prefs, conflicts } = useCenter()
  const [draft, set] = useState(prefs.keys)
  const desktop=useDesktop(s=>s.keys)
  const values=Object.values(draft)
  const repeated=new Set(values).size!==values.length||Object.values(desktop).some(k=>k&&values.includes('CommandOrControl+Alt+'+k))
  function change(action: Shortcut, value: string) {
    const next = { ...draft }
    if (value) next[action] = 'CommandOrControl+Alt+' + value
    else delete next[action]
    set(next)
  }
  return <>
    <section className="suite-card">
      <h3><Pin size={16} />Player preferences</h3>
      <label className="suite-tools"><input type="checkbox" checked={prefs.pinned}
        onChange={e => void prefer({ pinned: e.target.checked })} />Keep the mini player on top</label>
    </section>
    <section className="suite-card">
      <h3><Keyboard size={17} />Global shortcuts</h3>
      <p className="subtle">Choose a key for each optional Ctrl + Alt shortcut. Save to enable it across Windows.</p>
      <div className="key-grid my-4">{shortcuts.map(action => <label key={action} className="suite-line">
        {action}<select className="field" value={draft[action]?.split('+').at(-1) ?? ''} onChange={e => change(action, e.target.value)}>
          <option value="">Off</option>
          {'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').map(key => <option key={key}>{key}</option>)}
        </select>
      </label>)}</div>
      {!!conflicts.length && <p className="suite-warning" role="alert">Shortcut conflict or unavailable · {conflicts.join(', ')}</p>}
      {repeated&&<p className="suite-warning" role="alert">Resolve repeated media or assistant shortcuts before saving.</p>}
      <div className="suite-tools"><button className="primary-button" disabled={repeated} onClick={() => void prefer({ keys: draft })}>Save shortcuts</button>
        <button className="secondary-button" onClick={()=>set({})}>Clear assignments in editor</button></div>
    </section>
  </>
}

let context: AudioContext | undefined
let analyser: AnalyserNode | undefined
let source: MediaElementAudioSourceNode | undefined
async function analyse() {
  if (!context) {
    context = new AudioContext()
    source = context.createMediaElementSource(audio)
    source.connect(context.destination)
    analyser = context.createAnalyser()
    analyser.fftSize = 512
    audio.addEventListener('play', () => void context?.resume())
  }
  if (context.state !== 'running') await context.resume()
  return analyser!
}

import {usePersonal} from '../personal/store'
export function Visualization({ playing }: { playing: boolean }) {
  const visual = useCenter(s => s.prefs.visual)
  const low=usePersonal(s=>s.options.performance==='Lightweight'||s.look.motion==='Off')
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (low || !playing || visual === 'Off' || !canvas.current) return
    const ctx = canvas.current.getContext('2d')
    if (!ctx) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let attached = false
    let active = true
    let previous = 0
    const samples = new Uint8Array(512)
    function schedule() {
      cancelAnimationFrame(frame)
      if (attached && analyser) { source?.disconnect(analyser); attached = false }
      if (!active || document.hidden) return
      void analyse().then(node => {
        if (!active || document.hidden) return
        if (!attached) { source?.connect(node); attached = true }
        function draw(time: number) {
          if (!ctx || !active || document.hidden) return
          if (!reduced.matches) frame = requestAnimationFrame(draw)
          if (!reduced.matches && time - previous < 55) return
          previous = time
          ctx.clearRect(0, 0, 640, 66)
          ctx.strokeStyle = ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim()
          if (visual === 'Waveform') {
            node.getByteTimeDomainData(samples)
            ctx.beginPath()
            samples.forEach((v,i) => ctx.lineTo(i * 1.25, v / 256 * 66))
            ctx.stroke()
          } else {
            node.getByteFrequencyData(samples)
            const count = visual === 'Minimal' ? 12 : 64
            for (let i = 0; i < count; i++) {
              const height = samples[Math.floor(i * 180 / count)] / 255 * 64
              ctx.fillRect(i * 640 / count, 65 - height, 640 / count - 3, height)
            }
          }
        }
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(draw)
      }).catch(() => notify('Audio analysis unavailable.'))
    }
    schedule()
    document.addEventListener('visibilitychange', schedule)
    reduced.addEventListener('change', schedule)
    return () => {
      active = false
      if (attached && analyser) source?.disconnect(analyser)
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', schedule)
      reduced.removeEventListener('change', schedule)
      ctx.clearRect(0, 0, 640, 66)
    }
  }, [playing, visual,low])
  return <div className="mt-4">
    <label className="suite-line subtle">Local visualization
      <Select label="Visualization mode" value={visual} options={visuals} set={mode => void prefer({ visual: mode })} />
    </label>
    {visual !== 'Off' && <canvas width={640} height={66} className="w-full" ref={canvas} aria-hidden="true" />}
  </div>
}
