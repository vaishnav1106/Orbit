export function bytes(value?: number | null) {
  if (value == null || !Number.isFinite(value)) return 'Unavailable'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB']
  const index = Math.min(units.length - 1, Math.floor(Math.log2(Math.max(1, value)) / 10))
  const amount = value / 1024 ** index
  return `${Number(amount.toFixed(amount < 100 && index ? 1 : 0))} ${units[index]}`
}

export function rate(value?: number | null) {
  return value == null ? '—' : bytes(value) + '/s'
}

export function percent(value?: number | null) {
  return value == null ? '—' : `${value}%`
}

export function duration(seconds?: number | null) {
  if (seconds == null) return 'Unavailable'
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor(seconds / 3600) % 24
  const minutes = Math.floor(seconds / 60) % 60
  return [days && days + 'd', hours && hours + 'h', minutes + 'm'].filter(Boolean).join(' ')
}
