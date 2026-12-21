import * as os from 'node:os'
import { isDeepStrictEqual } from 'node:util'
import type { SystemSnapshot } from '../../shared/system'
import { appendHistory, audio, battery, capacity, cpuUsage, displays, drives, fields, hardware, isLevel, network, nonnegative } from './metrics'
import type { NativeHost, Operation } from './windows'

export function emptySnapshot(): SystemSnapshot {
  return {
    at: 0, cpu: null, logical: 0, cores: [], uptime: null, memory: null,
    network: null, battery: null, frequency: null, commit: null, hardware: null,
    audio: null, displays: null, history: [], drives: null, nativeAvailable: false
  }
}

import {intervals} from '../../shared/personal/preferences'
export class SystemMonitor {
  performance:()=>keyof typeof intervals=()=>'Balanced'
  private last = emptySnapshot()
  private previousCpu: os.CpuInfo[] = []
  private previousNetwork: unknown
  private stopped = true
  private timer?: NodeJS.Timeout
  private polling = false
  private nextDrives = 0
  private nextHardware = 0
  private displayRetry = 0
  private writingAudio = false
  private writingDisplay = false

  constructor(
    private readonly host: NativeHost,
    private readonly publish: (snapshot: SystemSnapshot) => void,
    private readonly background: () => boolean
  ) {}

  onSample?:(snapshot:SystemSnapshot,raw:Record<string,unknown>,background:boolean)=>void
  onStop?:()=>void
  intervalOverride=0
  resume(){
    this.previousCpu=[]
    this.previousNetwork=null
    this.nextHardware=this.nextDrives=0
    this.refresh()
  }
  get snapshot() { return this.last }

  start() {
    if (!this.stopped) return
    this.stopped = false
    this.previousCpu = os.cpus()
    this.refresh()
  }

  refresh() {
    if (this.stopped || this.polling) return
    clearTimeout(this.timer)
    void this.poll()
  }

  stop() {
    this.stopped = true
    clearTimeout(this.timer)
    this.onStop?.()
    this.host.close()
  }

  private update(patch: Partial<SystemSnapshot>) {
    if (this.stopped) return
    this.last = { ...this.last, ...patch }
    this.publish(this.last)
  }

  private read(operation: Operation, signal?: AbortSignal) {
    return this.host.request(operation, signal).catch(() => null)
  }

  private async poll() {
    this.polling = true
    const start = Date.now()
    try {
      const raw = fields(await this.read('sample'))
      if (this.stopped) return
      const cpus = os.cpus()
      const usage = cpuUsage(this.previousCpu, cpus)
      const link = network(this.previousNetwork, raw.network)
      this.previousCpu = cpus
      this.previousNetwork = raw.network
      const memory = capacity(os.totalmem(), os.freemem())
      const { used, limit } = fields(raw.commit)
      const at = Date.now()
      const history = appendHistory(this.last.history, {
        at, cpu: usage.cpu, memory: memory?.percent ?? null,
        down: link?.connected ? link.down : null, up: link?.connected ? link.up : null
      })
      this.update({
        at, ...usage, logical: cpus.length, memory, history, uptime: os.uptime(),
        nativeAvailable: Object.hasOwn(raw, 'audio'), network: link, battery: battery(raw.battery),
        frequency: nonnegative(raw.frequency) && raw.frequency > 0 ? raw.frequency : null,
        commit: nonnegative(used) && nonnegative(limit) && used <= limit && limit > 0 ? { used, limit } : null,
        ...(!this.writingAudio && { audio: audio(raw.audio) })
      })

      this.onSample?.(this.last,raw,this.background())
      if (at >= this.displayRetry && !this.writingDisplay) {
        const screens = displays(await this.read('displays'))
        if (!this.writingDisplay && !isDeepStrictEqual(this.last.displays, screens)) {
          this.update({ displays: screens })
        }
        this.displayRetry = screens === null ? at + 30000 : 0
      }
      if (at >= this.nextHardware) {
        const info = await this.read('hardware')
        this.nextHardware = info ? Infinity : at + 60000
        const version = fields(info).windows ? os.release() : os.version() + ' ' + os.release()
        this.update({ hardware: hardware(info, os.arch(), version, cpus[0]?.model) })
      }
      if (at >= this.nextDrives) {
        const volumes = drives(await this.read('drives'))
        this.nextDrives = at + (volumes ? 60000 : 15000)
        this.update({ drives: volumes, drivesAt: Date.now() })
      }
    } catch {
      this.previousCpu = []
      this.previousNetwork = null
      this.update({ ...emptySnapshot(), at: Date.now(), hardware: this.last.hardware, drives: this.last.drives })
    } finally {
      this.polling = false
      if (!this.stopped) {
        const interval = this.background() ? this.performance()==='Lightweight'?30000:15000 : this.intervalOverride || intervals[this.performance()]
        this.timer = setTimeout(() => this.refresh(), Math.max(250, interval - (Date.now() - start)))
      }
    }
  }

  async setAudio(kind: 'volume' | 'mute', value: unknown, signal?: AbortSignal) {
    if (this.stopped || this.writingAudio || !this.last.audio) return false
    let operation: Operation
    if (kind === 'volume' && isLevel(value)) operation = `volume|${value}`
    else if (kind === 'mute' && typeof value === 'boolean') operation = value ? 'mute|1' : 'mute|0'
    else return false
    this.writingAudio = true
    try {
      const state = audio(await this.read(operation, signal))
      this.update({ audio: state })
      return state !== null
    } finally {
      this.writingAudio = false
    }
  }

  async setBrightness(id: unknown, value: unknown, signal?: AbortSignal) {
    if (this.stopped || this.writingDisplay || !isLevel(value) || typeof id !== 'string' ||
        !this.last.displays?.some((screen) => screen.id === id)) return false
    this.writingDisplay = true
    try {
      if (await this.read(`brightness|${value}|${id}`, signal) !== true) return false
      const screens = displays(await this.read('displays'))
      this.update({ displays: screens })
      return !!screens?.some((screen) => screen.id === id)
    } finally {
      this.writingDisplay = false
    }
  }
}
