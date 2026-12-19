import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ListEnd, ListPlus, ListStart, Music2, Pencil, Play, Plus, Trash2, X } from 'lucide-react'
import { move, type LocalTrack, type Playlist } from '../../../shared/library'
import { IconButton } from '../components/IconButton'
import { Favorite, Imports } from './PlayerControls'
import { Editor, Empty, SearchBox, Select } from '../productivity/Common'
import { notify } from '../store/tasks'
import { enqueue, library, settings, useLibrary } from './player'
import { historyRequest, useHistory } from './history'
import { useMusicTab } from './store'

const views = ['All tracks','Artists','Albums','Favorites','Recently added','Recently played'] as const
const sorts = ['Title','Artist','Album','Date added'] as const


function PlaylistEditor({ playlist, track, close }: { playlist?: Playlist; track?: string; close: () => void }) {
  const [name, set] = useState(playlist?.name ?? '')
  return <Editor name={playlist ? 'Rename playlist' : 'New playlist'} close={close} submit={() => library({
    type: 'playlist', id: playlist?.id, name, tracks: playlist?.tracks ?? (track ? [track] : [])
  })}>
    <label>Playlist name<input className="field" value={name} onChange={e => set(e.target.value)} required maxLength={120} /></label>
  </Editor>
}

function TrackList({ tracks, playlist, queue = false }: { tracks: LocalTrack[]; playlist?: Playlist; queue?: boolean }) {
  const { playlists, queue: q } = useLibrary()
  const [scroll, update] = useState(0)
  const [missing, mark] = useState<string[]>([])
  const [picker, pick] = useState<string>()
  const [creating, create] = useState(false)
  const [remove, confirm] = useState<LocalTrack>()
  const [revision, refresh] = useState(0)
  const start = Math.max(0, Math.min(Math.floor(scroll / 76) - 3, tracks.length - 16))
  const visible = tracks.slice(start, start + 16)
  const ids = visible.map(t => t.id).join(',')
  useEffect(() => {
    const check = () => refresh(n => n + 1)
    window.addEventListener('focus', check)
    return () => window.removeEventListener('focus', check)
  }, [])
  useEffect(() => {
    let active = true
    if (ids) void window.orbit.missing(ids.split(',')).then(items => { if (active) mark(items) }).catch(() => {})
    return () => { active = false }
  }, [ids, revision])
  function reorder(id: string, by: 1 | -1) {
    if (playlist) void library({ ...playlist, type: 'playlist', tracks: move(playlist.tracks, id, by) })
    else void enqueue({ type: 'move', id, by })
  }
  if (!tracks.length) return <Empty icon={Music2}>{queue ? 'Add tracks from the library.' : 'No tracks here yet.'}</Empty>
  return <>
    <div className="track-scroll" onScroll={e => update(e.currentTarget.scrollTop)}>
      <div style={{ height: tracks.length * 76, paddingTop: start * 76 }}>
        {visible.map((t,i) => <div className="track-row" key={t.id} data-current={q.current === t.id}>
          <IconButton icon={Play} label={'Play ' + t.title} disabled={missing.includes(t.id)} onClick={() => void enqueue(
            queue ? { type: 'play', id: t.id } : { type: 'replace', current: t.id, items: tracks.map(t => t.id) }, true)} />
          <div className="min-w-0 flex-1" title={[t.title,t.artist,t.album,t.genre].filter(Boolean).join(' · ')}>
            <strong className="block truncate">{t.title}</strong>
            <p className="truncate subtle">{missing.includes(t.id) ? 'Missing file' : [t.artist,t.album,t.genre,
              t.duration ? Math.floor(t.duration / 60) + ':' + String(Math.floor(t.duration % 60)).padStart(2,'0') : ''].filter(Boolean).join(' · ')}</p>
          </div>
          {missing.includes(t.id) && <button className="text-accent" onClick={async () => {
            await library({ type: 'relink', id: t.id }); refresh(revision + 1)
          }}>Relink</button>}
          <div className="item-actions">
            {queue || playlist ? <>
              <IconButton icon={ArrowUp} label={'Move up ' + t.title} disabled={!i && !start} onClick={() => reorder(t.id, -1)} />
              <IconButton icon={ArrowDown} label={'Move down ' + t.title} disabled={i + start === tracks.length - 1} onClick={() => reorder(t.id, 1)} />
              <IconButton icon={X} label={'Remove ' + t.title} onClick={() => playlist ?
                void library({ ...playlist, type: 'playlist', tracks: playlist.tracks.filter(id => id !== t.id) }) :
                void enqueue({ type: 'remove', id: t.id })} />
            </> : <>
              <Favorite track={t} />
              <IconButton icon={ListStart} label={'Play next · ' + t.title} onClick={() => { void enqueue({ type: 'nextUp', id: t.id }); notify('Updated play order') }} />
              <IconButton icon={ListEnd} label={'Queue ' + t.title} disabled={q.items.includes(t.id)} onClick={() => {
                void enqueue({ type: 'append', id: t.id }); notify('Added to queue')
              }} />
              <IconButton icon={ListPlus} label={'Add to playlist · ' + t.title} onClick={() => pick(t.id)} />
              <IconButton icon={Trash2} label={'Remove from library · ' + t.title} onClick={() => confirm(t)} />
            </>}
          </div>
        </div>)}
      </div>
    </div>
    {picker && (creating ? <PlaylistEditor track={picker} close={() => { pick(undefined); create(false) }} /> :
      <Editor name="Add to playlist" close={() => pick(undefined)} submit={async () => false} actions={
        <button type="button" className="secondary-button" onClick={() => create(true)}>New playlist</button>
      } hideSave>
        {playlists.map(p => <button type="button" className="secondary-button truncate" key={p.id} disabled={p.tracks.includes(picker)}
          onClick={async () => { if (await library({ ...p, type: 'playlist', tracks: [...p.tracks, picker] })) pick(undefined) }}>{p.name}</button>)}
      </Editor>)}
    {remove && <Editor name="Remove library entry?" close={() => confirm(undefined)} saveLabel="Remove"
      submit={() => library({ type: 'remove', id: remove.id })}>
      <p className="wrap-anywhere">Remove {remove.title} from the library, playlists and queue? The audio file stays on disk.</p>
    </Editor>}
  </>
}

export function LibraryPanel() {
  const request = useMusicTab(s => s.search)
  useEffect(() => {
    if (request) {
      document.querySelector<HTMLInputElement>('input[aria-label="Search local tracks"]')?.focus()
      useMusicTab.setState({ search: 0 })
    }
  }, [request])
  const { tracks } = useLibrary()
  const [view, change] = useState<typeof views[number]>('All tracks')
  const [query, search] = useState('')
  const [sort, order] = useState<typeof sorts[number]>('Title')
  const [group, choose] = useState('')
  const recent = useHistory(s => s.data?.local) ?? []
  useEffect(() => { if (view === 'Recently played') void historyRequest() }, [view])
  const key = view === 'Albums' ? 'album' : view === 'Artists' ? 'artist' : null
  const groups = key ? [...new Set(tracks.map(t => t[key]).filter(Boolean))].sort() : []
  const shown = tracks.filter(t => (view !== 'Recently played' || recent.includes(t.id)) &&
    (!key || !group || t[key] === group) && (view !== 'Favorites' || t.favorite) &&
    [t.title,t.artist,t.album,t.genre].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const field = sort === 'Artist' ? 'artist' : sort === 'Album' ? 'album' : 'title'
  shown.sort((a, b) => view === 'Recently played' ? recent.indexOf(a.id) - recent.indexOf(b.id) :
    sort === 'Date added' || view === 'Recently added' ? b.added - a.added :
    a[field].localeCompare(b[field]) || a.title.localeCompare(b.title))
  return <section className="suite-card">
    <div className="suite-line mb-4"><h3>{shown.length} tracks</h3><Imports /></div>
    <div className="suite-tools mb-4">
      <SearchBox value={query} set={search} label="Search local tracks" />
      <Select label="Library view" options={views} value={view} set={v => { change(v); choose('') }} />
      {key && <select className="field max-w-44" aria-label={view} value={group} onChange={e => choose(e.target.value)}>
        <option value="">All {view.toLowerCase()}</option>{groups.map(g => <option key={g}>{g}</option>)}
      </select>}
      <Select label="Sort tracks" options={sorts} value={sort} set={order} />
    </div>
    <TrackList key={view + group + query} tracks={shown} />
  </section>
}

export function Collections({ queue = false }: { queue?: boolean }) {
  const { playlists, tracks, queue: q } = useLibrary()
  const [key, select] = useState('')
  const [editing, edit] = useState<Playlist | 'new'>()
  const [deleting, remove] = useState(false)
  const playlist = queue ? undefined : playlists.find(p => p.id === key) ?? playlists[0]
  const index = useMemo(() => new Map(tracks.map(t => [t.id, t])), [tracks])
  const ids = queue ? q.items : playlist?.tracks ?? []
  const items = ids.flatMap(id => index.get(id) ?? [])
  return <section className="suite-card">
    <div className="suite-tools mb-4">
      {queue ? <>
        <h3>Queue · {items.length} tracks</h3>
        <button className="secondary-button" disabled={!items.length} onClick={() => void enqueue({ type: 'clear' })}>Clear queue</button>
        <button className="secondary-button" aria-pressed={q.shuffle} onClick={() => void enqueue({ type: 'shuffle' })}>Shuffle</button>
        <button className="secondary-button" onClick={() => void enqueue({ type: 'repeat' })}>Repeat · {q.repeat}</button>
        <label className="flex items-center gap-2"><input type="checkbox" checked={q.restore}
          onChange={e => settings({ restore: e.target.checked })} />Restore position</label>
      </> : <>
        <button className="primary-button" onClick={() => edit('new')}><Plus size={16} />New playlist</button>
        {playlist && <>
          <select className="field max-w-56" aria-label="Playlist" value={playlist.id} onChange={e => select(e.target.value)}>
            {playlists.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}
          </select>
          <IconButton icon={Pencil} label="Rename playlist" onClick={() => edit(playlist)} />
          <IconButton icon={Trash2} label="Delete playlist" onClick={() => remove(true)} />
        </>}
      </>}
      {!!items.length && <button className="secondary-button" onClick={() => void enqueue({ type: 'replace', items: ids }, true)}>
        <Play size={15} />Play all</button>}
    </div>
    <TrackList key={playlist?.id} tracks={items} queue={queue} playlist={playlist} />
    {editing && <PlaylistEditor playlist={editing === 'new' ? undefined : editing} close={() => edit(undefined)} />}
    {deleting && playlist && <Editor name="Delete playlist?" close={() => remove(false)} saveLabel="Delete"
      submit={() => library({ type: 'deletePlaylist', id: playlist.id })}>Tracks will stay in your library.</Editor>}
  </section>
}
