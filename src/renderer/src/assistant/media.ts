import { clarify, failure, success, type ActionProposal, type ActionResult } from '../../../shared/assistant/actions'
import { selectedSession, transport, useMedia } from '../media/store'
import { center, useCenter } from '../media/center'
import { enqueue, useLibrary } from '../media/player'
import { resolveAction } from '../../../shared/media'

export async function mediaAction({ id, params }: ActionProposal): Promise<ActionResult> {
  const { sessions, local, selected, preferred } = useMedia.getState()
  const sources = [...(local ? [local] : []), ...sessions ?? []]
  const target = String(params.target ?? '').toLowerCase()
  const library = useLibrary.getState()
  if (id === 'media.mini') return await center({ type: 'open' }) ? success('Requested the mini player.') : failure('Cannot open the mini player.')
  if (id === 'media.search') {
    const found = library.tracks.filter(t => [t.title,t.artist,t.album].join(' ').toLowerCase().includes(String(params.query).toLowerCase()))
    return success(found.length ? found.slice(0,12).map(t => [t.title,t.artist].filter(Boolean).join(' · ')).join('\n') : 'No local tracks matched.')
  }
  if (id === 'media.playlist') {
    const lists = library.playlists.filter(p => p.name.toLowerCase() === target)
    if (lists.length !== 1) return clarify('Use one exact, unique playlist name.')
    if (!lists[0].tracks.length) return failure('That playlist is empty.')
    return await enqueue({ type: 'replace', items: lists[0].tracks },true) ? success('Playing ' + lists[0].name + '.') : failure('The local player could not start.')
  }
  if (id === 'media.cancelTimer') {
    if (!useCenter.getState().sleep) return failure('No media sleep timer is active.')
    return await center({ type: 'cancel' }) ? success('Media sleep timer cancelled.') : failure('Could not cancel the timer.')
  }
  if (id === 'media.select') {
    const found = sources.filter(s => [s.name,s.title,s.app].some(v => v.toLowerCase() === target))
    if (found.length !== 1) return clarify('Use a unique player or track title from Music.')
    useMedia.setState({ selected: found[0].id })
    return success('Selected ' + found[0].name + '.')
  }
  const session = selectedSession(useMedia.getState())
  if (!session) return failure('No media session is available.')
  if (id === 'media.current') return success([session.name,session.status,session.title,session.artist,session.album].filter(Boolean).join(' · '))
  if (sources.length > 1 && session.id !== selected && !(session.app === preferred && sources.filter(s => s.app === preferred).length === 1)) {
    return clarify('Select a player first — ' + sources.map(s => s.name).join(', ') + '.')
  }
  if (id === 'media.timer') {
    if (useCenter.getState().sleep) return clarify('Cancel the current sleep timer first.')
    return await center({ type: 'sleep', name: session.name, target: session.id, minutes: Number(params.minutes) })
      ? success('Sleep timer set for ' + session.name + ' · ' + params.minutes + ' min.') : failure('Cannot set this timer.')
  }
  const command = id === 'media.next' ? 'next' : id === 'media.previous' ? 'previous' : id === 'media.pause' ? 'pause' : 'play'
  if (!resolveAction(session, command)) return failure('The selected session does not offer that control.')
  return await transport(command,undefined,session) ? success(session.name + ' accepted the ' + command + ' request.') : failure('Player did not confirm the request.')
}
