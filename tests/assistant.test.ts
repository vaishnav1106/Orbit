import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultRules, success } from '../src/shared/assistant/actions'
import { ActionEngine, adjusted, validate } from '../src/main/assistant/registry'
import { recognize } from '../src/main/assistant/recognize'
import { resolveWhen } from '../src/main/assistant/dates'

import { SpeechService } from '../src/main/assistant/speech'
import { initialSpeech, quiet } from '../src/shared/assistant/speech'

const now = new Date(2026,11,19,12,15)
test('natural-language volume aliases and bounded adjustments share one action', () => {
  for (const text of ['Set volume to 50.', 'Change volume to 50 percent', 'Make the volume 50%']) {
    assert.deepEqual(recognize(text), { status: 'recognized', action: { id: 'system.volume.set', params: { level: 50 } } })
  }
  assert.deepEqual(recognize('Decrease brightness by 10%'), {
    status: 'recognized', action: { id: 'system.brightness.adjust', params: { delta: -10 } }
  })
  assert.equal(recognize('turn down the volume').status,'clarify')
  assert.equal(recognize('Make the volume 501').status,'clarify')
  assert.equal(adjusted(94,10),100)
  assert.equal(adjusted(3,-10),0)
  assert.equal(adjusted(50,NaN),undefined)
})

test('local dates, relative times and ambiguous expressions', () => {
  assert.equal(resolveWhen('next Monday',now).date,'2026-12-21')
  assert.equal(resolveWhen('next week',now).date,'2026-12-26')
  assert.equal(resolveWhen('today',now).date,'2026-12-19')
  assert.equal(resolveWhen('in 30 minutes',now).time,'12:45')
  assert.deepEqual(recognize('Remind me to read tomorrow at 6 PM',now), {
    status: 'recognized', action: { id: 'reminders.create', params: { title: 'read', date: '2026-12-20', time: '18:00' } }
  })
  for (const text of ['tomorrow morning','tomorrow at 6','tomorrow at 25:01','today tomorrow']) assert.ok(resolveWhen(text,now).question)
})

test('registry rejects unknown or malformed model output and never dispatches denied commands', async () => {
  for (const input of [{ id: 'shell', params: {} }, { id: 'system.volume.set', params: { level: -1 } },
    { id: 'notes.create', params: { title: 'T', script: 'x' } }, { id: 'tasks.create', params: { title: 'X', time: '15:00' } },
    { id: '__proto__', params: {} }, { id: 'system.cpu.get', params: {}, permission: 'allow' }]) assert.equal(validate(input),undefined)
  const rules = defaultRules()
  let ran = 0
  let asked = 0
  const engine = new ActionEngine({ rules: () => rules, available: () => undefined,
    confirm: async () => { asked++; return false }, dispatch: async () => { ran++; return success('ok') } })
  const power = { id: 'system.power.shutdown', params: {} }
  rules.power = 'Allow low risk'
  assert.equal((await engine.execute(power,'trigger')).status,'denied')
  assert.equal((await engine.execute(power,'voice')).status,'cancelled')
  assert.equal((await engine.execute({ id: 'system.cpu.get', params: {} },'ai')).status,'cancelled')
  rules.system = 'Disabled'
  assert.equal((await engine.execute({ id: 'system.cpu.get', params: {} },'text')).status,'denied')
  assert.equal(ran,0)
  assert.equal(asked,2)
  rules.system = 'Allow low risk'
  assert.equal((await engine.execute({ id: 'system.cpu.get', params: {} },'text')).status,'success')
  assert.equal(ran,1)
})

test('speech checks consent, stops on blur and never speaks while recording', async () => {
  const calls: string[] = []
  let allowed = false
  const service = new SpeechService({ close() {}, async request(op) {
    calls.push(op)
    return { ...quiet, listening: op.startsWith('speech|listen') }
  } }, initialSpeech, () => {}, async () => allowed, () => true)
  await service.handle({ type: 'listen' })
  await service.handle({ type: 'say', text: 'disabled' })
  assert.equal(calls.length,0)
  allowed = true
  await service.handle({ type: 'save', settings: { ...initialSpeech, mode: 'All responses' } })
  await service.handle({ type: 'listen' })
  await service.handle({ type: 'say', text: 'ignored' })
  await service.cancel()
  assert.deepEqual(calls,['speech|listen|' + initialSpeech.language,'speech|cancel'])
  await service.handle({ type: 'say', text: 'test|1' })
  assert.match(calls.at(-1)!,/^speech\|say\|/)
  assert.ok(!calls.at(-1)!.includes('test|1'))
  await assert.rejects(service.handle({ type: 'listen', language: 'arbitrary' }))
})
