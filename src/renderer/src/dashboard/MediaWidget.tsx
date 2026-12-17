import { useEffect, useState } from 'react'
import { Music2, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { IconButton } from '../components/IconButton'
import { ProgressBar } from '../components/ProgressBar'
import { Badge, WidgetCard } from '../components/WidgetCard'
import artwork from '../assets/album.svg'

const tracks = [
  { title: 'Midnight Drive', artist: 'Lunar Echo', duration: 222 },
  { title: 'Slow Motion', artist: 'Afterglow', duration: 197 },
  { title: 'Signals', artist: 'Parallel Lines', duration: 248 }
]

function timestamp(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function MediaWidget() {
  const [playing, setPlaying] = useState(false)
  const [{ index, elapsed }, setPosition] = useState({ index: 0, elapsed: 84 })
  const track = tracks[index]

  function skip(direction: number) {
    setPosition(({ index }) => ({ index: (index + direction + tracks.length) % tracks.length, elapsed: 0 }))
  }

  useEffect(() => {
    if (!playing) return
    const interval = window.setInterval(() => {
      setPosition(({ index, elapsed }) => elapsed + 1 >= tracks[index].duration
        ? { index: (index + 1) % tracks.length, elapsed: 0 }
        : { index, elapsed: elapsed + 1 })
    }, 1000)
    return () => window.clearInterval(interval)
  }, [playing])

  return (
    <WidgetCard
      title="Now playing"
      icon={Music2}
      action={<Badge label="Preview" detail="Simulated playback only. No audio or Windows media connection." />}
    >
      <div className="media-content">
        <div className="flex items-center gap-3.5">
          <img alt="" src={artwork} className="album-art" />
          <div aria-live="polite">
            <p className="font-semibold">{track.title}</p>
            <p className="mt-1 text-[13px] text-secondary">{track.artist}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 text-xs text-secondary tabular-nums">
          {timestamp(elapsed)}
          <ProgressBar label="Playback" value={elapsed} max={track.duration} />
          {timestamp(track.duration)}
        </div>
        <div className="transport">
          <IconButton icon={SkipBack} label="Previous track" onClick={() => skip(-1)} />
          <IconButton icon={playing ? Pause : Play} className="play-button"
            label={playing ? 'Pause preview' : 'Play preview'} size={16}
            onClick={() => setPlaying(!playing)} />
          <IconButton icon={SkipForward} label="Next track" onClick={() => skip(1)} />
        </div>
      </div>
    </WidgetCard>
  )
}
