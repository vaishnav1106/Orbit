import { clarify, failure, success, type ActionProposal } from '../../shared/assistant/actions'
import type { PowerService } from '../system/power'
import type { SystemMonitor } from '../system/monitor'
import type { Mixer } from '../media/mixer'
import { adjusted } from './registry'
import { unique } from './productivity'

const percent = (value: number | null, label: string) => value == null ? failure(label + ' unavailable.') : success(label + ' · ' + Math.round(value) + '%')
export async function systemAction(action: ActionProposal, monitor: SystemMonitor, power: PowerService) {
  const { id, params } = action
  const s = monitor.snapshot
  if (id === 'time.get') return success(new Date().toLocaleString())
  if (id.startsWith('system.power.')) {
    const result = await power.request(id.split('.')[2])
    return result === 'sent' ? success('Windows accepted the power request.') :
      result === 'cancelled' ? { status: 'cancelled' as const, message: 'Power request cancelled.' } : failure('Windows rejected the request.')
  }
  if (!s.at || Date.now() - s.at > 30000) return failure('Waiting for a fresh system reading.')
  if (id.startsWith('system.volume.')) {
    if (!s.audio) return failure('No Windows audio endpoint is available.')
    if (id === 'system.volume.get') return success('Windows volume · ' + s.audio.volume + '%' + (s.audio.muted ? ' · Muted' : ''))
    const mute = id.endsWith('.mute') || id.endsWith('.unmute')
    const target = mute ? id.endsWith('.mute') : params.level ?? adjusted(s.audio.volume,Number(params.delta))
    const ok = await monitor.setAudio(mute ? 'mute' : 'volume',target)
    const current = monitor.snapshot.audio
    return ok && current && (mute ? current.muted : current.volume) === target ?
      success('Windows volume · ' + current.volume + '% · ' + (current.muted ? 'Muted' : 'Unmuted')) : failure('Windows did not confirm the requested audio setting.')
  }
  if (id.startsWith('system.brightness.')) {
    const displays = s.displays ?? []
    if (!displays.length) return failure('No controllable display is connected.')
    if (id.endsWith('.get')) return success(displays.map(d => d.name + ' · ' + d.brightness + '%').join('\n'))
    const screen = params.target ? unique(displays,d => d.name,String(params.target)) : displays.length === 1 ? displays[0] : undefined
    if (!screen) return clarify('Specify one display in the action builder. Available displays include ' + displays.map(d => d.name).join(', ') + '.')
    const target = params.level ?? adjusted(screen.brightness,Number(params.delta))
    const ok = await monitor.setBrightness(screen.id,target)
    const current = monitor.snapshot.displays?.find(d => d.id === screen.id)
    return ok && current?.brightness === target ? success(screen.name + ' brightness · ' + target + '%') : failure('The display did not confirm that brightness.')
  }
  switch (id) {
    case 'system.cpu.get': return percent(s.cpu,'CPU usage')
    case 'system.memory.get': return percent(s.memory?.percent ?? null,'Memory usage')
    case 'system.battery.get': return percent(s.battery?.percent ?? null,s.battery && s.battery.percent !== null && s.battery.percent <= 20 ? 'Low battery' : 'Battery')
    case 'system.storage.get': return s.drives?.length ? success(s.drives.map(d => d.id + ' · ' + (d.capacity ?
      (d.capacity.available/1073741824).toFixed(1) + ' GiB free' : 'unavailable')).join('\n')) : failure('Storage readings unavailable.')
    case 'system.network.get': {
      const n = s.network
      if (!n) return failure('Network status unavailable.')
      if (!n.connected) return success('No active network connection.')
      return success(n.down == null || n.up == null ? 'Connected. Measuring transfer rates.' :
        'Down ' + (n.down / 1024).toFixed(1) + ' KiB/s · Up ' + (n.up / 1024).toFixed(1) + ' KiB/s')
    }
    case 'system.hardware.get': return s.hardware ? success([s.hardware.manufacturer,s.hardware.model,s.hardware.processor,...s.hardware.gpu,
      s.hardware.windows,s.hardware.architecture].filter(Boolean).join(' · ')) : failure('Hardware information unavailable.')
    case 'system.uptime.get': return s.uptime === null ? failure('Uptime unavailable.') :
      success('Uptime · ' + Math.floor(s.uptime / 3600) + 'h ' + Math.floor(s.uptime / 60) % 60 + 'm')
    default: return failure('System action unavailable.')
  }
}

export async function mixAction({ id, params }: ActionProposal, mixer: Mixer) {
  const state = await mixer.handle({ type: 'read' })
  const session = unique(state?.sessions ?? [],s => s.name,String(params.target))
  if (!session) return clarify('Choose one exact, unique audio session name from Music → Audio mixer.')
  const volume = id === 'media.volume'
  const muted = id === 'media.mute'
  const result = await mixer.handle(volume ? { type: 'volume', id: session.id, level: params.level } : { type: 'mute', id: session.id, muted })
  const confirmed = result?.sessions.find(s => s.id === session.id)
  if (!confirmed || !(volume ? confirmed.volume === params.level : confirmed.muted === muted)) return failure('Windows did not confirm the application volume change.')
  return success(session.name + ' · ' + confirmed.volume + '% · ' + (confirmed.muted ? 'Muted' : 'Unmuted'))
}
