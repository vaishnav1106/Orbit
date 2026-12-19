import { lazy, Suspense, useState } from 'react'
import { AudioLines, Disc3, Music2, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Square, Star } from 'lucide-react'
import { positionAt, resolveAction, type MediaSession } from '../../../shared/media'
import { IconButton } from '../components/IconButton'
import { Empty, useNow } from '../productivity/Common'
import { selectedSession, transport, useMedia, useMusicTab, tabs } from './store'
import { Listening } from './Listening'
import { AudioMixer, MasterVolume } from './AudioMixer'
import { useLibrary } from './player'
import { LocalVolume, Favorite, Imports } from './PlayerControls'
import { MediaSettings, MiniButton, Sleep, Visualization } from './Extras'
import { prefer } from './center'

const LibraryPanel = lazy(() => import('./Library').then(m => ({ default: m.LibraryPanel })))
const Collections = lazy(() => import('./Library').then(m => ({ default: m.Collections })))

export function timestamp(seconds: number | null) {
  if (seconds === null) return '–:––'
  const whole = Math.max(0, Math.floor(seconds))
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0')
}

export function Artwork({ src }: { src?: string }) {
  const [failed, set] = useState('')
  return src && failed !== src ? <img className="cover" alt="" src={src} onError={() => set(src)} /> :
    <span className="cover vinyl"><Disc3 size="55%" strokeWidth={1} /></span>
}

export function Transport({ session: s, compact = false }: { session: MediaSession; compact?: boolean }) {
  const can = s.capabilities
  const playing = s.status === 'Playing'
  const main = s.status === 'Changing' ? undefined : resolveAction(s, playing ? 'pause' : 'play') ??
    (can.includes('toggle') ? 'toggle' : undefined)
  return <div className="transport music-buttons">
    {!compact && can.includes('shuffle') && <IconButton icon={Shuffle} label="Shuffle" aria-pressed={!!s.shuffle} onClick={() => void transport('shuffle', undefined, s)} />}
    <IconButton icon={SkipBack} label="Previous track" disabled={!can.includes('previous')} onClick={() => void transport('previous', undefined, s)} />
    <IconButton icon={playing ? Pause : Play} className="play-button" label={playing ? 'Pause media' : 'Play media'}
      disabled={!main} onClick={() => main && void transport(main, undefined, s)} />
    <IconButton icon={SkipForward} label="Next track" disabled={!can.includes('next')} onClick={() => void transport('next', undefined, s)} />
    {!compact && can.includes('repeat') && <IconButton icon={s.repeat === 'Track' ? Repeat1 : Repeat}
      label={'Repeat · ' + s.repeat} aria-pressed={s.repeat !== 'None'} onClick={() => void transport('repeat', undefined, s)} />}
    {!compact && can.includes('stop') && <IconButton icon={Square} label="Stop media" size={15} onClick={() => void transport('stop', undefined, s)} />}
  </div>
}

export function Progress({ session: s }: { session: MediaSession }) {
  const now = useNow(500)
  const [draft, set] = useState<number>()
  const current = draft ?? positionAt(s, now)
  const canSeek = !!s.duration && s.capabilities.includes('seek')
  function seek() {
    if (draft !== undefined) void transport('seek', draft, s)
    set(undefined)
  }
  return <div className="music-progress">
    {timestamp(current)}
    <input type="range" aria-label="Playback position" min={0} max={s.duration || 1} step={0.1}
      disabled={!canSeek} value={current ?? 0} onChange={e => set(e.target.valueAsNumber)}
      onPointerUp={seek} onKeyUp={seek} onBlur={seek} onPointerCancel={() => set(undefined)} />
    {current !== null && s.duration ? '−' + timestamp(s.duration - current) : timestamp(s.duration)}
  </div>
}

function NowPlaying() {
  const state = useMedia()
  const s = selectedSession(state)
  const track = useLibrary(l => l.tracks.find(t => t.id === l.queue.current))
  return <div className="music-panes">
    <section className="suite-card now-card">
      <h3><AudioLines size={17} />Now playing</h3>
      {s ? <>
        <div className="record-face"><Artwork src={s.art} />
          <div className="min-w-0">
            <p className="text-accent text-xs">{s.name} · {s.status}</p>
            <h2>{s.title || 'Title unavailable'}</h2>
            <p>{s.artist}</p><p className="subtle">{s.album}</p>
            {s.id === 'local' && track && <Favorite track={track} />}
          </div>
        </div>
        <Progress key={s.id} session={s} />
        <Transport session={s} />
        {s.id === 'local' ? <LocalVolume /> : <MasterVolume />}
        {s.id === 'local' && <Visualization playing={s.status === 'Playing'} />}
      </> : <Empty icon={Music2}>Start playback in a Windows media app or add local music.<Imports /></Empty>}
    </section>
    <section className="suite-card sources">
      <h3><Disc3 size={17} />Media sessions</h3>
      {[...(state.local ? [state.local] : []), ...state.sessions ?? []].map(item => <div key={item.id} className="source">
        <button aria-pressed={item.id === s?.id} onClick={() => useMedia.setState({ selected: item.id })} title={item.app}>
          <Artwork src={item.icon || item.art} />
          <span><strong>{item.name}</strong><span className="subtle">{item.title || item.status}</span>
            <small>{item.status} · {item.capabilities.join(', ') || 'No controls'}</small></span>
        </button>
        <IconButton label={'Prefer ' + item.name} icon={Star} aria-pressed={!!item.app && state.preferred === item.app}
          onClick={() => { useMedia.setState({ selected: item.id }); void prefer({ preferred: state.preferred === item.app ? '' : item.app }) }} />
      </div>)}
      {!state.sessions?.length && <p className="subtle">{state.sessions ? 'No Windows sessions available.' : 'Windows media service unavailable.'}</p>}
    </section>
  </div>
}

export function MusicPage() {
  const tab = useMusicTab(s => s.tab)
  const error = useLibrary(s => s.error)
  const session = useMedia(selectedSession)
  return <section className="suite music-page">
    <nav className="suite-tabs" aria-label="Music views">{tabs.map(t =>
      <button key={t} aria-pressed={t === tab} onClick={() => useMusicTab.setState({ tab: t })}>{t}</button>)}<MiniButton /></nav>
    {tab === 'Now playing' && <><NowPlaying /><Sleep session={session} /></>}
    {tab === 'Preferences' && <MediaSettings />}
    {tab === 'History' && <Listening />}
    {session && tab !== 'Now playing' && <section className="suite-card suite-line">
      <div className="flex items-center gap-3 min-w-0 flex-1"><Artwork src={session.art} /><div className="min-w-0">
        <strong className="block truncate">{session.title || session.name}</strong><p className="subtle truncate">{session.name} · {session.status}</p>
      </div></div>
      <Transport session={session} compact />
    </section>}
    {tab === 'Audio mixer' && <AudioMixer />}
    {error && <p role="alert" className="suite-warning">{error}</p>}
    <Suspense fallback={<p>Loading library…</p>}>
      {tab === 'Library' && <LibraryPanel />}
      {tab === 'Playlists' && <Collections />}
      {tab === 'Queue' && <Collections queue />}
    </Suspense>
  </section>
}
