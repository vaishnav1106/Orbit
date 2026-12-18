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
