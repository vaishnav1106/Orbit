import { Worker } from 'node:worker_threads'
import { basename, extname, join } from 'node:path'
import { imageData } from './sessions'

interface Tags {
  title?: string; album?: string; artist?: string; genre?: string; duration?: number; cover?: Uint8Array
}
const clean = (value?: unknown) => typeof value === 'string' ?
  value.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 350) : ''

export function normalize(file: string, tags: Tags) {
  return {
    title: clean(tags.title) || clean(basename(file, extname(file))), artist: clean(tags.artist),
    album: clean(tags.album), genre: clean(tags.genre),
    duration: Number.isFinite(tags.duration) && tags.duration! > 0 ? tags.duration! : null
  }
}

// Serialize untrusted tag parsing in an isolated, disposable worker.
export class TagReader {
  private worker?: Worker
  private tail = Promise.resolve()
  private closed = false
  private idle?: NodeJS.Timeout
  private covers = new Map<string, string>()

  private stop() {
    clearTimeout(this.idle)
    void this.worker?.terminate()
    this.worker = undefined
  }

  private async parse(path: string) {
    if (this.closed) throw new Error('Library closed')
    clearTimeout(this.idle)
    const worker = this.worker ??= new Worker(join(__dirname, 'metadata.js'), { resourceLimits: { maxOldGenerationSizeMb: 96 } })
    const tags = await new Promise<Tags>(resolve => {
      const timer = setTimeout(failed, 8000)
      const done = (result: Tags) => {
        clearTimeout(timer)
        worker.off('message', done)
        worker.off('error', failed)
        worker.off('exit', failed)
        resolve(result)
      }
      const stop = () => this.stop()
      function failed() { stop(); done({}) }
      worker.once('message', done)
      worker.once('error', failed)
      worker.once('exit', failed)
      worker.postMessage(path)
    })
    if (!this.closed) this.idle = setTimeout(() => this.stop(), 10000)
    const art = imageData(tags.cover)
    this.covers.delete(path)
    this.covers.set(path, art)
    while (this.covers.size > 16) this.covers.delete(this.covers.keys().next().value!)
    return normalize(path, tags)
  }

  read(path: string) {
    const job = this.tail.then(() => this.parse(path))
    this.tail = job.then(() => {}, () => {})
    return job
  }

  async art(path: string) {
    if (!this.covers.has(path)) await this.read(path)
    return this.covers.get(path) ?? ''
  }

  close() { this.closed = true; this.stop(); this.covers.clear() }
}
