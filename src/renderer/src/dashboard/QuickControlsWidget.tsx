import { useState } from 'react'
import { SlidersHorizontal, Sun, Volume1, Volume2, VolumeX } from 'lucide-react'
import { IconButton } from '../components/IconButton'
import { Slider } from '../components/Slider'
import { Badge, WidgetCard } from '../components/WidgetCard'
import { useSystem } from '../store/system'

export function QuickControlsWidget({ detailed = false, only }: { detailed?: boolean; only?:string }) {
  const { snapshot, disconnected, displayId, selectDisplay } = useSystem()
  const [error, setError] = useState('')
  const audio = snapshot?.nativeAvailable ? snapshot.audio : null
  const displays = snapshot?.nativeAvailable ? snapshot.displays : null
  const screen = displays?.find((entry) => entry.id === displayId) ?? displays?.[0]
  const volumeIcon = !audio || audio.muted || !audio.volume ? VolumeX : audio.volume < 50 ? Volume1 : Volume2
  const unavailable = disconnected ? 'Connection lost' : !snapshot ? 'Checking hardware…' :
    !snapshot.nativeAvailable ? 'Windows service unavailable' : null

  async function toggleMute() {
    if (!audio) return
    setError('')
    const success = await window.orbit.setMute(!audio.muted).catch(() => false)
    if (!success) setError('Could not change mute. Check the default audio device.')
  }

  return (
    <WidgetCard
      title={only??(detailed ? 'System controls' : 'Quick controls')}
      icon={SlidersHorizontal}
      action={<Badge label={unavailable ? 'Unavailable' : 'Windows'} detail="Controls affect Windows and connected displays." />}
    >
      <div className="flex flex-1 flex-col justify-evenly gap-3 pt-3">
        {only!=='Brightness' && <Slider
          label="Volume"
          icon={<IconButton icon={volumeIcon} size={17} className="mute-control"
            aria-pressed={audio?.muted} disabled={!audio} label={audio?.muted ? 'Unmute' : 'Mute'}
            onClick={toggleMute} />}
          value={audio?.volume}
          unavailable={unavailable ?? 'No available playback device'}
          onChange={(value) => window.orbit.setVolume(value)}
          onError={setError}
        />}
        {only!=='Volume' && displays && displays.length > 1 && (
          <select value={screen?.id} aria-label="Display to control"
            className="w-full min-w-0 truncate rounded-md bg-hover p-1 text-xs"
            onChange={(event) => selectDisplay(event.target.value)}>
            {displays.map((item, index) =>
              <option key={item.id} value={item.id}>{index + 1} · {item.name} ({item.method})</option>)}
          </select>
        )}
        {only!=='Volume' && <Slider
          key={screen?.id}
          label="Brightness"
          icon={<Sun size={17} className="text-secondary" aria-hidden="true" />}
          value={screen?.brightness}
          unavailable={unavailable ?? (displays ? 'No supported WMI or DDC/CI display' : 'Display unavailable')}
          onChange={(value) => screen ? window.orbit.setBrightness(screen.id, value) : Promise.resolve(false)}
          onError={setError}
        />}
        {detailed && (
          <p className="text-xs text-secondary">
            {audio ? `Core Audio${audio.muted ? ' (muted)' : ''}` : 'Audio unavailable'}
            {screen && ` · ${screen.name} via ${screen.method}`}
          </p>
        )}
        {error && <p role="alert" className="text-xs text-warning">{error}</p>}
      </div>
    </WidgetCard>
  )
}
