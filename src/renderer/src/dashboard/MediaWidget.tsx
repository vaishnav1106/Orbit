import { ArrowUpRight, Music2, PictureInPicture2 } from 'lucide-react'
import { IconButton } from '../components/IconButton'
import { WidgetCard } from '../components/WidgetCard'
import { selectedSession, useMedia, useMusicTab } from '../media/store'
import { center } from '../media/center'
import { Artwork, Progress, Transport } from '../media/MusicPage'

export function MediaWidget({ openMusic }: { openMusic: () => void }) {
  const s = useMedia(selectedSession)
  function open(library: boolean) {
    useMusicTab.setState({ tab: library ? 'Library' : 'Now playing' })
    openMusic()
  }
  return <WidgetCard title="Now playing" icon={Music2} action={<div className="flex media-actions">
    <IconButton icon={PictureInPicture2} label="Open mini player" size={16} onClick={() => void center({ type: 'open' })} />
    <IconButton icon={ArrowUpRight} label="Open Music" size={16} onClick={() => open(false)} />
  </div>}>
    <div className="media-content">
      {s ? <>
        <div className="flex items-center gap-3 min-w-0">
          <Artwork src={s.art} />
          <div className="min-w-0">
            <p className="font-semibold truncate">{s.title || 'Title unavailable'}</p>
            <p className="text-[13px] text-secondary truncate">{[s.artist,s.name].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        <Progress session={s} key={s.id} />
        <Transport session={s} compact />
      </> : <div className="grid place-items-center gap-2 text-secondary my-auto">
        <Music2 className="text-accent" size={22} /><p>No active media</p>
        <button className="secondary-button text-accent" onClick={() => open(true)}>Open music library</button>
      </div>}
    </div>
  </WidgetCard>
}
