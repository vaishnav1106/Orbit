import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MediaSessions, sessions } from '../src/main/media/sessions'
import { Mixer } from '../src/main/media/mixer'
import { positionAt, resolveAction } from '../src/shared/media'

const entry = {
  id: 'a'.repeat(32), app: 'Browser.exe', name: '', icon: null, metadata: null,
  status: 'Playing', capabilities: ['pause', 'seek'], shuffle: null, repeat: '', rate: 1,
  timeline: { position: 10, updated: 1000, start: 0, end: 90, min: 0, max: 90 }
}

test('mixer accepts only known session IDs and bounded integral volumes', async () => {
  const id = 'A'.repeat(64)
  const commands: string[] = []
  const mixer = new Mixer({ request: async op => {
    commands.push(op)
    return { devices: [], sessions: [{ id, name: 'Test', volume: 40, active: true, muted: false, endpoint: id }] }
  }, close() {} })
  await mixer.handle({ type: 'read' })
  for (const level of [-1, 1.2, 101, NaN, '99']) await mixer.handle({ type: 'volume', id, level })
  await mixer.handle({ type: 'mute', id: 'B'.repeat(64), muted: true })
  await mixer.handle({ type: 'volume', id, level: 40 })
  assert.deepEqual(commands, ['mixer', 'mixer|volume|40|' + id])
})

test('media interpolates only playing sessions and guards unsupported controls', () => {
  const state = sessions([entry, { id: 'no' }])!
  assert.equal(state.length, 1)
  const session = state[0]
  assert.equal(session.title, '')
  assert.equal(positionAt(session, 5000), 14)
  assert.equal(positionAt(session, 120000), 90)
  assert.equal(positionAt({ ...session, status: 'Paused' }, 6000), 10)
  assert.equal(resolveAction(session, 'toggle'), 'pause')
  assert.equal(resolveAction(session, 'next'), undefined)
})

test('media IPC rejects forged IDs, stale sessions, extra fields and invalid seeks, then cleans up', async () => {
  const commands: string[] = []
  const service = new MediaSessions({ request: async op => {
    commands.push(op)
    return op === 'media' ? [entry] : true
  }, close() {} }, () => {}, () => false)
  await service.refresh()
  const id = entry.id
  for (const request of [{ id: 'b'.repeat(32), action: 'pause' }, { id, action: 'lock' },
    { id, action: 'seek', value: 200 }, { id, action: 'pause', extra: 0 }, { id, action: 'play' }]) {
    assert.equal(await service.control(request), false)
  }
  assert.deepEqual(commands, ['media'])
  assert.equal(await service.control({ id, action: 'toggle' }), true)
  assert.equal(commands[1], 'media|' + id + '|pause|0')
  service.close()
  await service.refresh()
  assert.equal(commands.length, 2)
})

import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { changeQueue, emptyQueue, move } from '../src/shared/library'
import { MediaLibrary } from '../src/main/media/library'
import { migrateMedia } from '../src/main/media/schema'
import { byteRange, supported, streamFile } from '../src/main/media/files'
import { normalize } from '../src/main/media/tags'

test('v1 additive migration keeps existing data, playlist edits and removal update only references', async () => {
  const db = new DatabaseSync(':memory:')
  db.exec("CREATE TABLE records(title TEXT); INSERT INTO records VALUES ('retained'); PRAGMA user_version=1; BEGIN")
  migrateMedia(db)
  db.exec('COMMIT')
  assert.equal(db.prepare('PRAGMA user_version').get()!.user_version, 2)
  assert.equal(db.prepare('SELECT title FROM records').get()!.title, 'retained')
  const lib = new MediaLibrary(db)
  const ids = [randomUUID(), randomUUID()]
  for (const id of ids) db.prepare("INSERT INTO media_tracks(id,path,metadata,added) VALUES(?,?, '{}',1)").run(id, id + '.wav')
  assert.equal(lib.save({ ...emptyQueue(), current: ids[0], items: ids }), true)
  assert.deepEqual(await lib.missing(ids), ids)
  assert.equal(lib.save({ ...emptyQueue(), current: ids[0], items: ids, position: 25 }), true)
  assert.equal(lib.queue().position, 0)
  assert.equal(lib.save({ ...emptyQueue(), current: ids[0], items: ids, restore: true, position: 25 }), true)
  assert.equal(lib.queue().position, 25)
  assert.equal(lib.save({ ...emptyQueue(), items: [randomUUID()] }), false)
  const p = lib.edit({ type: 'playlist', name: 'P', tracks: ids }).playlists[0]
  const reversed = move(ids, ids[1], -1)
  assert.deepEqual(lib.edit({ type: 'playlist', ...p, name: 'Q', tracks: reversed }).playlists[0].tracks, [...ids].reverse())
  const list = lib.edit({ type: 'remove', id: ids[0] })
  assert.deepEqual(list.playlists[0].tracks, [ids[1]])
  assert.equal(list.queue.current, ids[1])
  assert.ok(!('path' in list.tracks[0]))
  assert.equal(lib.edit({ type: 'deletePlaylist', id: p.id }).playlists.length, 0)
  db.close()
})

test('queue preserves current item, supports next, shuffle, replay and exhaustion', () => {
  const q = changeQueue(emptyQueue(), { type: 'replace', items: ['a','b','c'] })
  assert.deepEqual(changeQueue(q, { type: 'nextUp', id: 'c' }).items, ['a','c','b'])
  const mix = changeQueue(q, { type: 'shuffle' }, () => 0)
  assert.deepEqual(mix.items, ['a','c','b'])
  assert.equal(changeQueue({ ...q, repeat: 'Track' }, { type: 'ended' }).current, 'a')
  assert.equal(changeQueue({ ...q, current: 'c' }, { type: 'ended' }).current, '')
  assert.equal(changeQueue({ ...q, current: 'c', repeat: 'List' }, { type: 'ended' }).current, 'a')
  assert.deepEqual(changeQueue(q, { type: 'clear' }).items, [])
})

test('untrusted media is bounded, named by fallback and only streamed by opaque id', async () => {
  const file = resolve('Song.WAV')
  assert.equal(supported(file), true)
  assert.equal(supported('relative.wav'), false)
  assert.equal(supported(resolve('a.exe')), false)
  assert.equal(normalize(file, { duration: NaN, artist: 'a'.repeat(600) }).artist.length, 350)
  assert.equal(normalize(file, {}).title, 'Song')
  assert.deepEqual(byteRange('bytes=2-9', 5), { start: 2, end: 4 })
  assert.equal(byteRange('bytes=5-', 5), undefined)
  const denied = await streamFile(new Request('orbit-media://library/file.mp3'), () => { throw Error('unexpected') })
  assert.equal(denied.status, 403)
  assert.equal((await streamFile(new Request('orbit-media://library/' + randomUUID()), () => undefined)).status, 404)
})

import { centerRequest, MediaKeys, miniRequest, SleepClock, visibleBounds } from '../src/main/media/controls'

test('media sleep reconciles the original target once after a late wake-up', () => {
  let now = 500
  const calls: string[] = []
  const timer = new SleepClock(id => calls.push(id), () => now)
  timer.set('a', 'Test', 30)
  timer.extend(15)
  now += 40 * 60000
  timer.reconcile()
  assert.equal(calls.length, 0)
  now += 7 * 60000
  timer.reconcile()
  timer.reconcile()
  assert.deepEqual(calls, ['a'])
  timer.set('local', 'ORBIT', 1)
  timer.cancel()
  assert.equal(timer.current, null)
})

test('shortcuts are opt-in, report conflicts and free only their own registrations', () => {
  const freed: string[] = []
  const keys = new MediaKeys({ register: key => !key.endsWith('X'), unregister: key => freed.push(key) }, () => {})
  const key = 'CommandOrControl+Alt+Q'
  assert.deepEqual(keys.apply({}), [])
  assert.deepEqual(keys.apply({ 'Next track': key, 'Previous track': key, 'Volume up': key.slice(0,-1)+'X' }), ['Previous track','Volume up'])
  keys.close()
  assert.deepEqual(freed, [key])
})

test('mini snapshots and controls validate IDs and keep bounds on a visible monitor', () => {
  const data = { id: 'local', title: 'T', artist: 'A', art: '', toggle: true, previous: false, next: false, volume: 12, muted: false, playing: true }
  assert.ok(centerRequest.safeParse({ type: 'snapshot', data }).success)
  assert.ok(!miniRequest.safeParse({ type: 'control', action: 'volume', value: 101, id: 'local' }).success)
  assert.ok(!miniRequest.safeParse({ type: 'files' }).success)
  const bounds = visibleBounds({ x: -6000, y: 2000, width: 360, height: 180 }, { x: -1024, y: 0, width: 1024, height: 768 })
  assert.equal(bounds.x, -1024)
  assert.equal(bounds.y, 588)
})

import { ListeningMeter, MediaHistory } from '../src/main/media/history'
import type { ListeningRecord } from '../src/shared/history'

test('listening counts one observed source, excludes pauses and sleep gaps and records local ends', () => {
  let now = 0
  const records: ListeningRecord[] = []
  const meter = new ListeningMeter(record => records.push(record), () => now)
  const item = { id: 'local', title: 'Song', artist: 'Test', album: '', track: randomUUID(), source: 'Local', playing: true, ended: false }
  meter.observe(item)
  now = 4000
  meter.observe({ ...item, playing: false })
  now = 9000
  meter.observe(item)
  now = 12000
  meter.observe({ ...item, playing: false, ended: true })
  now = 20000
  meter.observe({ ...item, id: 'b' })
  now = 60000
  meter.observe(null)
  assert.deepEqual(records.map(row => [row.duration,row.complete]), [[4000,false],[3000,true]])
})

test('history is disabled by default, with explicit enable and clear operations', () => {
  const db = new DatabaseSync(':memory:')
  migrateMedia(db)
  const history = new MediaHistory(new MediaLibrary(db))
  assert.equal(history.handle({ type: 'read' })!.enabled, false)
  assert.equal(history.handle({ type: 'enable', enabled: true })!.enabled, true)
  db.exec("INSERT INTO listening VALUES('1',1,4000,0,'Title','Artist','','Source','')")
  assert.equal(history.handle({ type: 'read' })!.total, 4000)
  assert.equal(history.handle({ type: 'clear' })!.total, 0)
  db.close()
})

import { imageData } from '../src/main/media/sessions'

test('oversized or active artwork cannot become a rendered URL', () => {
  const png = Buffer.alloc(33)
  png.write('89504e470d0a1a0a','hex')
  png.write('IHDR',12)
  png.writeUInt32BE(65535,16)
  png.writeUInt32BE(65535,20)
  assert.equal(imageData(png), '')
  assert.equal(imageData(Buffer.from('<svg onload="alert(1)">')), '')
  assert.equal(imageData(Buffer.alloc(524289)), '')
  assert.equal(imageData(Buffer.from('ffd8ff','hex')), '')
})
