import { win32 } from 'node:path'

export function localPath(path: string) {
  return /^[a-z]:\\/i.test(path) && path === win32.normalize(path) &&
    !/[<>:"|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(path.slice(2)) &&
    !path.split('\\').some(s => /[. ]$/.test(s))
}
export function approvedPath(path: string, canonical: string, installed: string[]) {
  return localPath(path) && /\.exe$/i.test(path) && canonical.toLowerCase() === path.toLowerCase() &&
    installed.some(known => known.toLowerCase() === path.toLowerCase())
}
export function website(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) && !url.hostname.endsWith('.localhost') &&
      !/[\s\\\x00-\x1f]/.test(value)) return url.href
  } catch { return }
}
