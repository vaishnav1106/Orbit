import type { CpuInfo } from 'node:os'
import type { AudioState, Battery, Capacity, DisplayState, Drive, Hardware, Network, Sample } from '../../shared/system'

export function fields(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {}
}

export function nonnegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function positive(value: unknown) {
  return nonnegative(value) && value > 0 ? value : null
}

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 256) : null
}

export function isLevel(value: unknown): value is number {
  return nonnegative(value) && Number.isInteger(value) && value <= 100
}

export function capacity(total: unknown, available: unknown): Capacity | null {
  if (!nonnegative(total) || !total || !nonnegative(available) || available > total) return null
  const used = total - available
  return { total, available, used, percent: Math.round(100 * used / total) }
}

export function drives(value: unknown): Drive[] | null {
  if (!Array.isArray(value)) return null
  return value.flatMap((entry) => {
    const row = fields(entry)
    const id = text(row.id)
    return id ? [{ id, label: text(row.label), capacity: capacity(row.total, row.available) }] : []
  })
}

export function battery(value: unknown): Battery | null {
  const { flags, ac, percent, seconds } = fields(value)
  if (!nonnegative(flags) || !Number.isInteger(flags) || flags > 255) return null
  const power = ac === 0 || ac === 1 ? ac === 1 : null
  const present = flags === 255 ? null : (flags & 128) === 0
  if (present === null && !isLevel(percent)) return null
  return {
    present: present !== false, ac: power,
    percent: present !== false && isLevel(percent) ? percent : null,
    charging: present ? (flags & 8) !== 0 : null,
    seconds: present && power === false && nonnegative(seconds) && seconds < 0xffffffff ? seconds : null
  }
}

export function audio(value: unknown): AudioState | null {
  const { volume, muted } = fields(value)
  return isLevel(volume) && typeof muted === 'boolean' ? { volume, muted } : null
}

export function displays(value: unknown): DisplayState[] | null {
  if (!Array.isArray(value)) return null
  return value.flatMap<DisplayState>((entry) => {
    const { id, name, brightness, method } = fields(entry)
    if (typeof id !== 'string' || !/^[A-F0-9]{24}$/.test(id) || !isLevel(brightness) ||
        (method !== 'WMI' && method !== 'DDC/CI')) return []
    return [{ id, name: text(name) ?? 'Display', method, brightness }]
  })
}

export function hardware(value: unknown, arch: string, version: string, model?: string): Hardware {
  const row = fields(value)
  const vendor = text(row.vendor)
  return {
    manufacturer: text(row.manufacturer), model: text(row.model),
    windows: [text(row.windows), version].filter(Boolean).join(' · '), architecture: arch,
    processor: text(row.processor) ?? text(model),
    vendor: vendor === 'AuthenticAMD' ? 'AMD' : vendor === 'GenuineIntel' ? 'Intel' : vendor,
    cores: positive(row.cores), installed: positive(row.installed),
    gpu: Array.isArray(row.gpu) ? row.gpu.map(text).filter((name) => name !== null) : [],
    health: nonnegative(row.health) && row.health > 0 && row.health <= 100 ? row.health : null
  }
}

export function cpuUsage(previous: CpuInfo[], current: CpuInfo[]) {
  let elapsed = 0
  let busy = 0
  const cores = current.map(({ times }, index) => {
    const before = previous[index]?.times
    if (!before || previous.length !== current.length) return null
    const idle = times.idle - before.idle
    // Windows kernel time already includes interrupt handling.
    const active = times.user - before.user + times.sys - before.sys + times.nice - before.nice
    if (!nonnegative(idle) || !nonnegative(active) || idle + active === 0) return null
    busy += active
    elapsed += active + idle
    return Math.round(100 * active / (idle + active))
  })
  return { cores, cpu: elapsed ? Math.round(100 * busy / elapsed) : null }
}

export function network(previous: unknown, current: unknown): Network | null {
  const before = fields(previous)
  const row = fields(current)
  if (row.connected === false) return { connected: false }
  const name = text(row.name), kind = text(row.kind), ip = text(row.ip)
  if (row.connected !== true || !name || !kind || !ip || !text(row.id)) return null
  const elapsed = nonnegative(row.ticks) && nonnegative(before.ticks) && before.id === row.id
    ? (row.ticks - before.ticks) / 1000 : 0
  function rate(now: unknown, then: unknown) {
    return elapsed > 0 && elapsed <= 60 && nonnegative(now) && nonnegative(then) && now >= then ? (now - then) / elapsed : null
  }
  return {
    connected: true, name, kind, ip,
    received: nonnegative(row.received) ? row.received : null,
    sent: nonnegative(row.sent) ? row.sent : null,
    down: rate(row.received, before.received), up: rate(row.sent, before.sent)
  }
}

export function appendHistory(history: Sample[], next: Sample): Sample[] {
  return [...history.filter(({ at }) => at >= next.at - 60000 && at < next.at), next].slice(-32)
}
