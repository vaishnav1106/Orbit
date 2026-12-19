import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Disc3, Maximize2, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX, X } from 'lucide-react'
import type { MiniRequest, MiniState } from '../../../shared/controls'
import { IconButton } from '../components/IconButton'
import { Slider } from '../components/Slider'

function MiniPlayer() {
  const [state, set] = useState<MiniState | null>(null)
  useEffect(() => {
    const off = window.orbit.onMini(set)
    void window.orbit.mini({ type: 'read' }).then(set)
    return off
  }, [])
  function control(action: Extract<MiniRequest, { type: 'control' }>['action'], value?: number) {
    if (!state?.id) return
    return window.orbit.mini({ type: 'control', id: state.id, action, value })
  }
  return <div className="mini-player">
    <div className="suite-line">
      {state?.art ? <img className="cover" src={state.art} alt="" /> : <Disc3 className="text-accent" size={34} />}
      <div className="min-w-0 flex-1"><strong className="block truncate">{state?.title || 'ORBIT'}</strong>
        <p className="subtle truncate">{state?.artist}</p></div>
      <IconButton icon={Maximize2} label="Expand ORBIT" onClick={() => void window.orbit.mini({ type: 'expand' })} />
      <IconButton icon={X} label="Close mini player" onClick={() => void window.orbit.mini({ type: 'close' })} />
    </div>
    <div className="music-buttons">
      <IconButton icon={SkipBack} label="Previous track" disabled={!state?.previous} onClick={() => void control('Previous track')} />
      <IconButton icon={state?.playing ? Pause : Play} label={state?.playing ? 'Pause' : 'Play'} disabled={!state?.toggle}
        onClick={() => void control('Toggle playback')} />
      <IconButton icon={SkipForward} label="Next track" disabled={!state?.next} onClick={() => void control('Next track')} />
    </div>
    {state?.id && <Slider label={state.id === 'local' ? 'Local volume' : 'Windows volume'} value={state.volume ?? undefined}
      icon={<IconButton icon={state.muted ? VolumeX : Volume2} label="Toggle mute" onClick={() => void control('Toggle mute')} />}
      unavailable="Unavailable" onError={() => {}} onChange={async value => { await control('volume', value); return true }} />}
  </div>
}

createRoot(document.getElementById('root')!).render(<MiniPlayer />)
