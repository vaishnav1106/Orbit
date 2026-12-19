import { create } from 'zustand'
import type { HistoryCommand, HistorySummary, Observation } from '../../../shared/history'
import { selectedSession, useMedia } from './store'
import { audio, useLibrary } from './player'
import { notify } from '../store/tasks'

export const useHistory = create<{ data?: HistorySummary }>(() => ({}))

export async function historyRequest(command: HistoryCommand = { type: 'read' }) {
  try {
    const data = await window.orbit.history(command)
    if (data) useHistory.setState({ data })
    return true
  } catch {
    notify('Listening history is unavailable.')
    return false
  }
}

export function startHistory() {
  let previous = ''
  let timer: number | undefined
  function observe(force = false) {
    if (!useHistory.getState().data?.enabled) return
    const session = selectedSession(useMedia.getState())
    let item: Observation | null = null
    if (session) {
      const { id, title, artist, album, name, status } = session
      const local = id === 'local'
      item = { id, track: local ? useLibrary.getState().queue.current : '', source: name,
        title, artist, album, playing: status === 'Playing' && (!local || !audio.paused), ended: local && audio.ended }
    }
    const key = JSON.stringify(item)
    if (force || key !== previous) void historyRequest({ type: 'observe', item })
    previous = key
  }
  function enable() {
    clearInterval(timer)
    if (useHistory.getState().data?.enabled) {
      observe(true)
      timer = window.setInterval(() => observe(true), 5000)
    }
  }
  const off = useMedia.subscribe(() => observe())
  const stop = useHistory.subscribe((next, old) => {
    if (old.data?.enabled !== next.data?.enabled) enable()
  })
  window.addEventListener('pagehide', () => { clearInterval(timer); off(); stop() }, { once: true })
  void historyRequest()
}
