import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { ProductivityDatabase } from '../src/main/productivity/database'
import { newTask, nextDay, type Command } from '../src/shared/productivity'
import { output } from '../src/main/productivity/validation'

const start = new Date('2026-01-31T09:00:00').getTime()
function fixture(t: TestContext) {
  let now = start
  const db = new ProductivityDatabase(':memory:', () => now)
  t.after(() => db.close())
  const run = (command: Command) => db.execute(command).workspace!
  const load = () => run({ type: 'load', legacy: [] })
  const advance = (ms: number) => { now += ms }
  return { db, run, load, advance }
}

test('legacy IDs survive import, repeat import, edits, deletion and undo', t => {
  const { run } = fixture(t)
  const legacy = [{ id: 'phase2', title: 'Original', done: true }]
  const load = () => run({ type: 'load', legacy }).tasks
  assert.equal(load()[0].status, 'Completed')
  assert.equal(load()[0].completed, null)
  run({ type: 'task', id: 'phase2', fields: newTask('Updated') })
  assert.deepEqual(load().map(t => t.title), ['Updated'])
  const action = { type: 'trash', kind: 'task', id: 'phase2', deleted: true } as const
  run(action)
  assert.deepEqual(load(), [])
  run({ ...action, deleted: false })
  assert.equal(load()[0].id, 'phase2')
})

test('strict commands reject SQL, untrusted fields, invalid dates and unknown projects', t => {
  const { db, load } = fixture(t)
  for (const data of [
    { type: 'query', sql: 'SELECT 1' },
    { type: 'task', fields: { ...newTask('Test'), focus: 90 } },
    { type: 'task', fields: newTask('Test', '2026-02-29') },
    { type: 'task', fields: newTask('Test', '', 'missing') },
    { type: 'task', fields: { ...newTask('Test'), repeat: 'Weekly' } },
    { type: 'configure', mode: 'Custom', minutes: -1, taskId: '' }
  ]) assert.throws(() => db.execute(data))
  assert.equal(load().tasks.length, 0)
  assert.equal(output.safeParse({ action: 'export', format: 'exe', title: 'hi', content: '' }).success, false)
  assert.equal(output.safeParse({ action: 'copy', format: 'md', path: 'x', title: '', content: '' }).success, false)
})

test('monthly recurrence clamps and keeps its anchor, with one successor even after reopening or deleting', t => {
  const { run, load } = fixture(t)
  const fields = { ...newTask('Report', '2026-01-31'), repeat: 'Monthly', subtasks: [{ title: 'Charts', done: true }] } as const
  const id = run({ type: 'task', fields: { ...fields, subtasks: [...fields.subtasks] } }).tasks[0].id
  const complete = (id: string) => run({ type: 'move', id, status: 'Completed' }).tasks
  const child = complete(id)[1]
  assert.equal(child.date, '2026-02-28')
  assert.equal(child.subtasks[0].done, false)
  assert.equal(complete(child.id)[2].date, '2026-03-31')
  run({ type: 'move', id, status: 'To do' })
  assert.equal(complete(id).length, 3)
  run({ type: 'trash', kind: 'task', id: child.id, deleted: true })
  run({ type: 'move', id, status: 'In progress' })
  complete(id)
  assert.equal(load().tasks.length, 2)
  assert.equal(nextDay('2024-02-28', 'Daily', 28), '2024-02-29')
  assert.equal(nextDay('2026-12-31', 'Weekly', 31), '2027-01-07')
})

test('a failed reorder rolls back completion and recurrence together', t => {
  const { run, load } = fixture(t)
  const id = run({ type: 'task', fields: { ...newTask('Read', '2026-02-01'), repeat: 'Daily' } }).tasks[0].id
  assert.throws(() => run({ type: 'move', id, status: 'Completed', target: 'missing' }))
  assert.deepEqual(load().tasks.map(task => task.status), ['To do'])
})

test('project assignment, board movement, archive and duplicate persist in manual order', t => {
  const { run } = fixture(t)
  const project = run({ type: 'project', fields: { name: 'Read', description: '', color: 'Mint', icon: 'BookOpen' } }).projects[0]
  const id = run({ type: 'task', fields: newTask('Part one', '', project.id) }).tasks[0].id
  const copy = run({ type: 'duplicate', id }).tasks[1]
  const first = run({ type: 'move', id: copy.id, status: 'In progress', target: id }).tasks[0]
  assert.equal(first.status, 'In progress')
  assert.equal(first.project, project.id)
  assert.equal(run({ type: 'archive', id, kind: 'task', archived: true }).tasks[1].archived, true)
})

test('note revisions protect against stale saves, deletion and restoration preserve Markdown', t => {
  const { db, run } = fixture(t)
  const note = { id: 'n', title: 'Title', body: '**Text**', tags: '', folder: '', pinned: true, favorite: false }
  const save = (version: number) => db.execute({ type: 'note', note, version }).saved!
  const initial = save(0)
  assert.throws(() => save(0))
  const second = save(initial.modified)
  assert.ok(second.modified > initial.modified)
  run({ type: 'trash', kind: 'note', id: 'n', deleted: true })
  assert.throws(() => save(second.modified))
  const result = db.execute({ type: 'trash', kind: 'note', id: 'n', deleted: false })
  assert.deepEqual(result.notes, [{ ...note, ...second }])
})

test('pause, resume and late wake-up log focus once and exclude breaks', t => {
  const { run, advance, db, load } = fixture(t)
  const taskId = run({ type: 'task', fields: newTask('Prepare') }).tasks[0].id
  run({ type: 'configure', mode: 'Pomodoro', minutes: 25, taskId })
  run({ type: 'timer', action: 'start' })
  advance(5 * 60000)
  run({ type: 'timer', action: 'pause' })
  advance(9 * 60000)
  run({ type: 'timer', action: 'start' })
  advance(29 * 60000)
  const result = db.tick()!
  assert.equal(result.workspace.tasks[0].focus, 25 * 60000)
  assert.equal(result.workspace.sessions[0].end, start + 34 * 60000)
  assert.equal(db.tick(), undefined)
  run({ type: 'configure', mode: 'Short break', minutes: 5, taskId })
  run({ type: 'timer', action: 'start' })
  advance(20500)
  run({ type: 'timer', action: 'finish' })
  assert.equal(load().sessions[1].duration, 20500)
  assert.equal(load().tasks[0].focus, 25 * 60000)
})

test('reminders fire once per scheduled time and check-ins are reversible by date', t => {
  const { run, db, advance } = fixture(t)
  const fields = { title: 'Leave', date: '2026-01-31', time: '09:01', reminder: true, done: false }
  const id = run({ type: 'appointment', fields }).appointments[0].id
  assert.equal(db.tick(), undefined)
  advance(60000)
  assert.equal(db.tick()!.notices[0].body, 'Leave')
  assert.equal(db.tick(), undefined)
  run({ type: 'appointment', id, fields: { ...fields, time: '09:11' } })
  advance(600000)
  assert.equal(db.tick()!.notices.length, 1)
  const tracker = run({ type: 'tracker', title: 'Read', habit: true }).trackers[0]
  const check = { type: 'check', id: tracker.id, day: fields.date } as const
  assert.deepEqual(run(check).trackers[0].days, [fields.date])
  assert.deepEqual(run(check).trackers[0].days, [])
})

test('completed tasks leave the selector without losing time from an active session', t => {
  const { run, advance } = fixture(t)
  const taskId = run({ type: 'task', fields: newTask('Review') }).tasks[0].id
  const choose = { type: 'configure', mode: 'Custom', minutes: 10, taskId } as const
  run(choose)
  const complete = { type: 'move', id: taskId, status: 'Completed' } as const
  assert.equal(run(complete).timer.taskId, '')
  run({ ...complete, status: 'To do' })
  run(choose)
  run({ type: 'timer', action: 'start' })
  advance(30000)
  assert.equal(run(complete).timer.taskId, taskId)
  const result = run({ type: 'timer', action: 'finish' })
  assert.equal(result.timer.taskId, '')
  assert.equal(result.tasks[0].focus, 30000)
})
