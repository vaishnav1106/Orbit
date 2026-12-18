import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CpuInfo } from 'node:os'
import type { BrowserWindow } from 'electron'
import { setImmediate, setTimeout as wait } from 'node:timers/promises'
import { channels } from '../src/shared/ipc'
import { bindSystemIpc } from '../src/main/system/ipc'
import {
  appendHistory, audio, battery, capacity, cpuUsage, displays, drives, hardware, isLevel, network
} from '../src/main/system/metrics'
import { SystemMonitor } from '../src/main/system/monitor'
import { PowerService } from '../src/main/system/power'
import type { NativeHost, Operation } from '../src/main/system/windows'
import type { Sample } from '../src/shared/system'

function core(idle: number, user: number): CpuInfo {
  return { model: 'test', speed: 0, times: { idle, user, sys: 0, nice: 0, irq: 0 } }
}

test('CPU uses counter deltas, rejects missing baselines and ignores invalid samples', () => {
  assert.deepEqual(cpuUsage([core(0, 0), core(1, 1)], [core(75, 25), core(26, 76)]),
    { cpu: 50, cores: [25, 75] })
  assert.equal(cpuUsage([], [core(0, 100)]).cpu, null)
  assert.equal(cpuUsage([core(1, 2)], [core(0, 1)]).cpu, null)
  assert.equal(cpuUsage([core(1, 1)], [core(1, 1)]).cpu, null)
})

test('memory and drive measurements require a valid capacity', () => {
  assert.deepEqual(capacity(400, 150), { total: 400, available: 150, used: 250, percent: 63 })
  for (const input of [0, -1, 14, NaN, Infinity, '900']) assert.equal(capacity(input, 15), null)
  assert.deepEqual(drives([{ id: 'D:' }, null]), [{ id: 'D:', label: null, capacity: null }])
  assert.equal(drives(null), null)
  assert.equal(hardware({ health: 111 }, 'x64', 'Windows').health, null)
})

test('battery flags distinguish absent, unknown, charging and discharging', () => {
  assert.equal(battery({ flags: 255, percent: 255 }), null)
  assert.deepEqual(battery({ flags: 128, percent: 255, ac: 1 }),
    { ac: true, present: false, charging: null, percent: null, seconds: null })
  assert.deepEqual(battery({ flags: 9, percent: 80, ac: 1, seconds: 100 }),
    { ac: true, present: true, charging: true, percent: 80, seconds: null })
  assert.equal(battery({ flags: 1, percent: 80, ac: 0, seconds: 7200 })?.seconds, 7200)
  assert.equal(battery({ flags: 1, percent: 80, ac: 0, seconds: 0xffffffff })?.seconds, null)
})

test('throughput uses the same adapter and actual elapsed time, never invents a first rate', () => {
  const a = { id: 'a', connected: true, name: 'LAN', kind: 'Ethernet', ip: '192.0.2.1',
    ticks: 100, received: 1000, sent: 10 }
  const b = { ...a, ticks: 2600, received: 2000, sent: 210 }
  const rates = network(a, b)
  assert.ok(rates?.connected)
  assert.equal(rates.down, 400)
  assert.equal(rates.up, 80)
  for (const baseline of [null, b, { ...a, id: 'b' }, { ...a, received: 3000 }]) {
    const sample = network(baseline, b)
    assert.ok(sample?.connected)
    assert.equal(sample.down, null)
  }
  assert.deepEqual(network(a, { connected: false }), { connected: false })
  assert.equal(network(a, null), null)
})

test('history is bounded by elapsed time and sample count', () => {
  let points: Sample[] = []
  for (let i = 0; i < 200; i++) {
    points = appendHistory(points, { at: i * 2000, cpu: 1, down: null, up: null, memory: 50 })
  }
  assert.equal(points.length, 31)
  assert.equal(points.at(-1)!.at - points[0].at, 60000)
  assert.equal(appendHistory(points, { ...points[0], at: 500000 }).length, 1)
})

const screen = { id: '1234567890ABCDEF01234567', method: 'WMI', brightness: 78, name: 'Built-in' }
const invalidLevels = [-1, 101, 0.1, '50', true, [], null, NaN, Infinity, undefined, {}]

test('invalid or unsupported devices never acquire a fake reading', () => {
  for (const level of invalidLevels) {
    assert.equal(isLevel(level), false)
    assert.equal(audio({ volume: level, muted: false }), null)
    assert.deepEqual(displays([{ ...screen, brightness: level }]), [])
  }
  assert.equal(audio(null), null)
  assert.deepEqual(displays([{ ...screen, method: 'other' }, { ...screen, id: 'x|0' }]), [])
  assert.deepEqual(displays([screen]), [screen])
})

function fakeHost() {
  const calls: Operation[] = []
  const host: NativeHost = {
    async request(op) {
      calls.push(op)
      if (op === 'sample') return { audio: { volume: 20, muted: false } }
      if (op === 'hardware') return { cores: 4 }
      if (op === 'displays') return [screen]
      if (op === 'drives') return []
      if (op.startsWith('brightness|')) return true
      return { volume: 70, muted: false }
    },
    close() {}
  }
  return { calls, host }
}

test('only approved IPC frames, operations, arities, levels and display IDs are accepted', async (t) => {
  const { calls, host } = fakeHost()
  const monitor = new SystemMonitor(host, () => {}, () => false)
  t.after(() => monitor.stop())
  monitor.start()
  await setImmediate()
  const url = 'file:///test/index.html'
  const frame = { url }
  const handlers = new Map<string, (...args: unknown[]) => unknown>()
  const contents = { mainFrame: frame, ipc: { handle: handlers.set.bind(handlers) } }
  const window = { webContents: contents, isFocused: () => false } as unknown as BrowserWindow
  const power = new PowerService(async () => 0, async () => false)
  bindSystemIpc(window, url, monitor, power, () => 'test')
  const event = { sender: contents, senderFrame: frame }
  const volume = handlers.get(channels.volume)!
  const brightness = handlers.get(channels.brightness)!
  assert.throws(() => volume({ ...event, sender: {} }, 25))
  assert.throws(() => volume({ ...event, senderFrame: { url } }, 25))
  assert.throws(() => volume({ ...event, senderFrame: null }, 25))
  frame.url = 'https://example.invalid/'
  assert.throws(() => volume(event, 25))
  frame.url = url
  assert.throws(() => volume(event, 25, 'extra'))
  const initial = calls.length
  for (const level of invalidLevels) {
    assert.equal(await volume(event, level), false)
    assert.equal(await brightness(event, screen.id, level), false)
  }
  assert.equal(await brightness(event, 'fake|id', 25), false)
  assert.equal(await handlers.get(channels.mute)!(event, 'true'), false)
  assert.equal(await handlers.get(channels.power)!(event, 'shutdown'), 'failed')
  assert.equal(calls.length, initial)
  for (const level of [0, 100]) {
    assert.equal(await volume(event, level), true)
    assert.equal(await brightness(event, screen.id, level), true)
  }
  assert.equal(await handlers.get(channels.mute)!(event, true), true)
  assert.ok(calls.includes('mute|1'))
})

test('a rejected read recovers, static and storage reads are cached, stop cancels the next poll', async () => {
  const { host, calls } = fakeHost()
  const normal = host.request
  let failed = false
  host.request = async (op) => {
    if (!failed && op === 'sample') { failed = true; throw new Error('unavailable') }
    return normal(op)
  }
  const monitor = new SystemMonitor(host, () => {}, () => false)
  monitor.start()
  await setImmediate()
  assert.equal(monitor.snapshot.audio?.volume, undefined)
  assert.equal(await monitor.setAudio('volume', 45), false)
  monitor.refresh()
  await setImmediate()
  assert.equal(monitor.snapshot.audio?.volume, 20)
  assert.equal(calls.filter((op) => op === 'hardware' || op === 'drives').length, 2)
  monitor.stop()
  const count = calls.length
  await wait(2150)
  assert.equal(calls.length, count)
})

test('overlapping polls and late publishes after cleanup are prevented', async () => {
  let resolve!: (value: unknown) => void
  let reads = 0, publishes = 0, closed = 0
  const monitor = new SystemMonitor({
    request: () => { reads++; return new Promise((done) => { resolve = done }) },
    close: () => { closed++ }
  }, () => { publishes++ }, () => true)
  monitor.start()
  monitor.refresh()
  monitor.start()
  monitor.stop()
  resolve(null)
  await setImmediate()
  assert.deepEqual([reads, publishes, closed], [1, 0, 1])
})

test('mocked native dialogs default to Cancel and only an explicit confirmation invokes the selected mock', async () => {
  const sent: string[] = []
  let choice = 0, prompts = 0
  const power = new PowerService(async (dialog) => {
    prompts++
    assert.equal(dialog.buttons[dialog.defaultId], 'Cancel')
    assert.equal(dialog.cancelId, 0)
    return choice
  }, async (action) => { sent.push(action); return true })
  for (const invalid of ['__proto__', 'toString', 'other', ['sleep'], null]) {
    assert.equal(await power.request(invalid), 'failed')
  }
  assert.equal(prompts, 0)
  const actions = ['lock', 'restart', 'shutdown', 'sleep']
  for (const action of actions) assert.equal(await power.request(action), 'cancelled')
  assert.deepEqual(sent, [])
  choice = 1
  for (const action of actions) assert.equal(await power.request(action), 'sent')
  assert.deepEqual(sent, actions)
})

test('a second power request cannot bypass a pending dialog or a failed mock operation', async () => {
  const power = new PowerService(async () => { await setImmediate(); return 1 }, async () => { throw Error() })
  const first = power.request('sleep')
  assert.equal(await power.request('lock'), 'failed')
  assert.equal(await first, 'failed')
})
