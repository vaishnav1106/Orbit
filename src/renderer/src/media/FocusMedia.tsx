import { Headphones } from 'lucide-react'
import type { MediaPreferences } from '../../../shared/controls'
import { isBreak } from '../../../shared/productivity'
import { useWorkspace, notify } from '../store/tasks'
import { prefer, useCenter } from './center'
import { enqueue, settings, useLibrary } from './player'
import { transport, useMedia } from './store'

export function startFocusMedia() {
  let bound = ''
  const off = useWorkspace.subscribe((next, old) => {
    if (!old.ready || !next.ready) return
    const a = old.timer, b = next.timer
    const options = useCenter.getState().prefs.focus
    if (!options.start && !options.resume && !options.pause && !options.breaks) return
    const { local, sessions } = useMedia.getState()
    if (!isBreak(a.mode) && !a.finished && b.finished && options.pause && bound) {
      const target = bound === 'local' ? local : sessions?.find(s => s.id === bound)
      if (target && target.status === 'Playing') void transport('pause', undefined, target)
      bound = ''
    }
    if (b.since === null || a.since !== null || a.elapsed) return
    const external = sessions?.filter(s => s.app === options.target) ?? []
    const source = options.target === 'local' ? local : external.length === 1 ? external[0] :
      external.find(s => s.id === useMedia.getState().selected)
    if (isBreak(b.mode)) {
      if (options.breaks && source?.status === 'Playing') void transport('pause', undefined, source)
      return
    }
    bound = source?.id ?? ''
    if (options.target === 'local' && (options.start || options.resume) && options.volume !== null) settings({ volume: options.volume })
    if (options.start && options.target === 'local') {
      const playlist = useLibrary.getState().playlists.find(p => p.id === options.playlist)
      if (!playlist?.tracks.length) return notify('Choose a nonempty focus playlist.')
      bound = 'local'
      void enqueue({ type: 'replace', items: playlist.tracks }, true)
    } else if (options.resume && source && source.status !== 'Playing') {
      void transport('play', undefined, source)
    }
  })
  window.addEventListener('pagehide', off, { once: true })
}

export function FocusMedia() {
  const prefs = useCenter(s => s.prefs.focus)
  const playlists = useLibrary(s => s.playlists)
  const sessions = useMedia(s => s.sessions)
  const change = (patch: Partial<MediaPreferences['focus']>) => void prefer({ focus: { ...prefs, ...patch } })
  const local = prefs.target === 'local'
  return <details>
    <summary className="cursor-pointer font-semibold"><Headphones size={17} className="inline text-accent mx-2" />Focus audio</summary>
    <div className="grid gap-3 mt-4">
      <p className="subtle">Optional automation for new sessions. External playback needs a running, unambiguous source.</p>
      <label className="suite-tools">Preferred player
        <select className="field max-w-full" value={prefs.target} onChange={e => change({ target: e.target.value, start: false })}>
          <option value="local">ORBIT local</option>
          {!local && !sessions?.some(s => s.app === prefs.target) && <option value={prefs.target}>Source offline</option>}
          {sessions?.filter((s,i,list) => s.app && list.findIndex(x => x.app === s.app) === i).map(s =>
            <option key={s.id} value={s.app}>{s.name}</option>)}
        </select>
      </label>
      {local && <>
        <label className="suite-tools">Playlist
          <select className="field max-w-full" value={prefs.playlist} onChange={e => change({ playlist: e.target.value, start: false })}>
            <option value="">No playlist</option>{playlists.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="suite-tools">Local playback volume
          <select className="field" value={prefs.volume ?? ''} onChange={e => change({ volume: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Keep current</option>{Array.from({ length: 21 }, (_,i) => <option key={i} value={5*i}>{5*i}%</option>)}
          </select>
        </label>
        <label className="suite-tools"><input type="checkbox" disabled={!prefs.playlist} checked={prefs.start}
          onChange={e => change({ start: e.target.checked, resume: false })} />Start playlist when focus begins</label>
      </>}
      {([['resume','Resume at the start of a new focus session'],['pause','Pause when focus finishes'],['breaks','Pause when a break starts']] as const)
        .map(([key,label]) => <label key={key} className="suite-tools"><input type="checkbox" checked={prefs[key]}
          onChange={e => change({ [key]: e.target.checked, ...(key === 'resume' ? { start: false } : {}) })} />{label}</label>)}
    </div>
  </details>
}
