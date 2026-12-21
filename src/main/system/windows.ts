import { log } from '../release/log'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export type Operation = 'inventory' | 'activity' | 'sensors' | 'power' | 'processes' | 'sample' | 'hardware' | 'drives' | 'displays' | 'lock' | 'sleep'
  | 'media' | `media|${string}|${string}|${number}`
  | `speech|${string}` | `publisher|${string}` | 'standardUser'
  | 'mixer' | `mixer|${'mute' | 'volume'}|${number}|${string}`
  | `volume|${number}` | 'mute|0' | 'mute|1' | `brightness|${number}|${string}`

export interface NativeHost {
  request(operation: Operation, signal?: AbortSignal): Promise<unknown>
  promptSecret?(signal: AbortSignal): Promise<string>
  close(): void
}

// One short, ordered line protocol. Never pass through renderer-provided commands.
export class WindowsHost implements NativeHost {
  private child?: ChildProcessWithoutNullStreams
  private tail = Promise.resolve()
  private pending?: (line: string | null) => void
  private closed = false
  private retryAfter = 0
  onMediaChanged?: () => void

  constructor(private readonly expectedHash: string) {}

  async promptSecret(signal: AbortSignal): Promise<string> {
    if (this.closed || !this.expectedHash || process.platform !== 'win32' || signal.aborted) return ''
    const file = join(__dirname, __dirname.includes('app.asar') ? '../../../native' : '../native', this.expectedHash, 'Orbit.Windows.exe')
    if (createHash('sha256').update(readFileSync(file)).digest('hex') !== this.expectedHash) return ''
    return new Promise(resolve => {
      const child = spawn(file,['credential'],{ shell: false, windowsHide: true, stdio: ['ignore','pipe','ignore'], signal, timeout: 120000 })
      let value = ''
      child.stdout.setEncoding('utf8').on('data',chunk => { value = (value + chunk).slice(0,512) })
      child.once('error',() => resolve(''))
      child.once('close',code => resolve(code === 0 ? value : ''))
    })
  }

  private connect() {
    if (this.child) return this.child
    if (!this.expectedHash || process.platform !== 'win32' || Date.now() < this.retryAfter) return
    this.retryAfter = Date.now() + 10000
    const file = join(__dirname, __dirname.includes('app.asar') ? '../../../native' : '../native', this.expectedHash, 'Orbit.Windows.exe')
    if (createHash('sha256').update(readFileSync(file)).digest('hex') !== this.expectedHash) return
    const child = spawn(file, [], { windowsHide: true, shell: false, stdio: 'pipe' })
    this.child = child
    child.stderr.on('data', () => { if (this.child === child) this.onMediaChanged?.() })
    child.once('error', () => this.disconnect(child))
    child.once('exit', () => this.disconnect(child))
    child.stdin.on('error', () => this.disconnect(child))
    child.stdout.on('error', () => this.disconnect(child))
    child.stdout.setEncoding('utf8')
    let buffer = ''
    child.stdout.on('data', (chunk: string) => {
      if (this.child !== child) return
      buffer += chunk
      if (buffer.length > 2097152) return this.disconnect(child)
      if (!buffer.endsWith('\n')) return
      this.pending?.(buffer.trim())
      buffer = ''
    })
    return child
  }

  private disconnect(child: ChildProcessWithoutNullStreams) {
    if (this.child !== child) return
    if(!this.closed)log('native','warn')
    this.child = undefined
    this.pending?.(null)
    child.stdin.end()
    if (child.exitCode === null) child.kill()
  }

  request(operation: Operation, signal?: AbortSignal): Promise<unknown> {
    const queued = Date.now()
    const result = this.tail.then(async () => {
      if (this.closed || signal?.aborted || Date.now() - queued > 8000) return null
      const child = this.connect()
      if (!child) return null
      const timeout = operation === 'hardware' || operation === 'inventory' ? 10000 : 5000
      const line = await new Promise<string | null>((resolve) => {
        const timer = setTimeout(() => this.disconnect(child), timeout)
        this.pending = (data) => {
          clearTimeout(timer)
          this.pending = undefined
          resolve(data)
        }
        child.stdin.write(operation + '\n')
      })
      return line ? JSON.parse(line) as unknown : null
    }).catch(() => null)
    this.tail = result.then(() => undefined)
    return result
  }

  close() {
    this.closed = true
    if (this.child) this.disconnect(this.child)
  }
}
