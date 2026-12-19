import { FilePlus2, FolderPlus, Heart, Volume2, VolumeX } from 'lucide-react'
import type { LocalTrack } from '../../../shared/library'
import { IconButton } from '../components/IconButton'
import { Slider } from '../components/Slider'
import { notify } from '../store/tasks'
import { library, settings, useLibrary } from './player'

export function LocalVolume() {
  const q = useLibrary(s => s.queue)
  return <Slider label="Local volume" value={q.volume} unavailable="Unavailable" onError={notify}
    icon={<IconButton label={q.muted ? 'Unmute local player' : 'Mute local player'} icon={q.muted ? VolumeX : Volume2}
      onClick={() => settings({ muted: !q.muted })} />}
    onChange={async volume => { settings({ volume }); return true }} />
}

export function Favorite({ track }: { track: LocalTrack }) {
  return <IconButton icon={Heart} size={16} label={'Favorite ' + track.title} aria-pressed={track.favorite}
    onClick={() => void library({ type: 'favorite', id: track.id })} />
}

export function Imports() {
  const busy = useLibrary(s => s.busy)
  return <div className="suite-tools">
    <button className="primary-button" disabled={busy} onClick={() => void library({ type: 'files' })}>
      <FilePlus2 size={16} />{busy ? 'Working…' : 'Add files'}</button>
    <button className="secondary-button" disabled={busy} onClick={() => void library({ type: 'folder' })}>
      <FolderPlus size={16} />Add folder</button>
  </div>
}
