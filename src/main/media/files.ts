import { extname, isAbsolute, resolve } from 'node:path'
import { lstat, realpath, open } from 'node:fs/promises'
import { Readable } from 'node:stream'

const mime: Record<string,string> = {
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac', aac: 'audio/aac', m4a: 'audio/mp4'
}
export const extensions = Object.keys(mime)
const extension = (file: string) => extname(file).slice(1).toLowerCase()
export function supported(file: string) {
  return isAbsolute(file) && !file.startsWith('\\\\') && !file.includes('\0') &&
    !file.slice(2).includes(':') && extensions.includes(extension(file))
}

// Paths originate in main-process pickers only. Re-check on use for moved files,
// junctions and symlinks introduced after import.
export async function available(file: string) {
  if (!supported(file)) return false
  try {
    const stats = await lstat(file)
    return stats.isFile() && stats.size > 0 && !stats.isSymbolicLink() &&
      (await realpath(file)).toLowerCase() === resolve(file).toLowerCase()
  } catch { return false }
}

export function byteRange(header: string | null, size: number) {
  if (header === null) return { start: 0, end: size - 1 }
  const match = /^bytes=(\d*)-(\d*)$/.exec(header)
  if (!match || !(match[1] || match[2])) return
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  if (start > end || start >= size || !Number.isSafeInteger(start)) return
  return { start, end }
}

export async function streamFile(request: Request, lookup: (id: string) => string | undefined) {
  const match = /^orbit-media:\/\/library\/([0-9a-f-]{36})$/.exec(request.url)
  if (!match || !['GET','HEAD'].includes(request.method)) return new Response(null, { status: 403 })
  const path = lookup(match[1])
  if (!path || !(await available(path))) return new Response(null, { status: 404 })
  const file = await open(path, 'r')
  try {
    const { size } = await file.stat()
    const range = request.headers.get('range')
    const span = byteRange(range, size)
    if (!span) {
      await file.close()
      return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } })
    }
    const { start, end } = span
    const headers = new Headers({
      'Access-Control-Allow-Origin': '*', 'Accept-Ranges': 'bytes', 'Content-Type': mime[extension(path)],
      'Content-Length': String(end - start + 1), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'
    })
    if (range) headers.set('Content-Range', `bytes ${start}-${end}/${size}`)
    const body = request.method === 'HEAD' ? null :
      Readable.toWeb(file.createReadStream({ start, end, autoClose: true })) as ReadableStream<Uint8Array>
    if (!body) await file.close()
    return new Response(body, { status: range ? 206 : 200, headers })
  } catch (error) {
    await file.close()
    throw error
  }
}
