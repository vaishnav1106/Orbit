import { create } from 'zustand'
import {
  dayKey, defaultTimer, newTask, type Command, type LegacyTask, type Note, type Task, type Workspace
} from '../../../shared/productivity'

import type {OrbitApi} from '../../../shared/ipc'
export type WorkspaceApi=Pick<OrbitApi,'productivity'|'noteOutput'>
export let workspaceApi:WorkspaceApi=window.orbit
export function useBrowserStorage(api:WorkspaceApi){workspaceApi=api}

interface State extends Workspace {
  ready: boolean
  error: string
  warning: boolean
  notes: Note[]
  saving: boolean
  saveFailed: boolean
  notice: string
  undo?: Command
}

export const useWorkspace = create<State>(() => ({
  ready: false, error: '', warning: false, notes: [], saving: false, saveFailed: false,
  notice: '', tasks: [], projects: [], appointments: [], trackers: [], sessions: [], timer: defaultTimer()
}))
const { setState, getState } = useWorkspace

function legacyTasks(): LegacyTask[] {
  try {
    const items: unknown = JSON.parse(localStorage.getItem('orbit.tasks.v1') ?? '[]')
    if (!Array.isArray(items)) throw new Error()
    const valid = items.filter(item => item && typeof item.id === 'string' &&
      /^[a-zA-Z0-9_.:-]{1,128}$/.test(item.id) && typeof item.title === 'string' &&
      item.title.trim().length && item.title.length <= 180 && typeof item.done === 'boolean')
    const seen = new Set<string>()
    const unique = valid.filter(item => !seen.has(item.id) && seen.add(item.id))
    if (unique.length !== items.length) setState({ warning: true })
    return unique.map(({ id, title, done }) => ({ id, title, done }))
  } catch {
    setState({ warning: true })
    return []
  }
}

export async function loadWorkspace() {
  try {
    const { workspace, notes } = await workspaceApi.productivity({ type: 'load', legacy: legacyTasks() })
    if (!workspace || !notes) throw new Error()
    setState({ ...workspace, notes, ready: true, error: '' })
  } catch {
    setState({ error: 'Unable to open the local workspace. Restart ORBIT or retry.' })
  }
}

let timeout: number
export function notify(notice: string, undo?: Command) {
  clearTimeout(timeout)
  setState({ notice, undo })
  if (notice) timeout = window.setTimeout(() => setState({ notice: '', undo: undefined }), undo ? 12000 : 7000)
}

export function subscribeToWorkspace() {
  return window.orbit.onDue?.(({ workspace, notices }) => {
    setState(workspace)
    if(notices.length)notify(notices.map(n => n.title + ' · ' + n.body).join('   /   '))
  })
}

export async function run(command: Command, message?: string, undo?: Command) {
  if (!getState().ready) return false
  if (command.type === 'trash' && command.kind === 'note' && !(await flushNotes())) return false
  try {
    const { workspace, notes } = await workspaceApi.productivity(command)
    if (workspace) setState(workspace)
    if (notes) {
      // A new edit can arrive while a delete or undo is in flight.
      const current = getState().notes.filter(n => pending.has(n.id))
      setState({ notes: [...current, ...notes.filter(n => !pending.has(n.id))] })
    }
    setState({ error: '' })
    if (message) notify(message, undo)
    return true
  } catch {
    setState({ error: 'Change could not be saved. Check the fields and available disk space.' })
    return false
  }
}

export function trash(kind: Extract<Command, { type: 'trash' }>['kind'], id: string) {
  return run({ type: 'trash', kind, id, deleted: true }, 'Deleted ' + kind,
    { type: 'trash', kind, id, deleted: false })
}

export function archive(kind: 'task' | 'project', id: string, archived: boolean) {
  return run({ type: 'archive', kind, id, archived }, archived ? 'Archived ' + kind : 'Restored ' + kind,
    { type: 'archive', kind, id, archived: !archived })
}

export function toggleTask(task: Task) {
  return run({ type: 'move', id: task.id, status: task.status === 'Completed' ? 'To do' : 'Completed' })
}

export function addToday(title: string,project='',priority:Task['priority']='Medium') {
  return run({ type: 'task', fields: {...newTask(title,dayKey(),project),priority} })
}

// Drafts live outside the editor. Navigating or switching notes never cancels a pending write.
const pending = new Set<string>()
let debounce: number
let writing: Promise<boolean> | undefined

export function editNote(note: Note) {
  pending.add(note.id)
  setState(({ notes }) => ({
    notes: [note, ...notes.filter(item => item.id !== note.id)], saving: true, saveFailed: false
  }))
  clearTimeout(debounce)
  debounce = window.setTimeout(() => void flushNotes(), window.orbit?320:100)
}

async function writePending() {
  try {
    while (pending.size) {
      const id = pending.values().next().value!
      const draft = getState().notes.find(n => n.id === id)!
      const { created, modified, ...note } = draft
      const { saved } = await workspaceApi.productivity({ type: 'note', note, version: modified })
      if (!saved) throw new Error()
      if (getState().notes.find(n => n.id === id) === draft) pending.delete(id)
      setState(({ notes }) => ({ notes: notes.map(n => n.id === id ? { ...n, ...saved } : n) }))
    }
    setState({ saving: false, saveFailed: false })
    return true
  } catch {
    setState({ saving: false, saveFailed: true })
    return false
  }
}

export function flushNotes() {
  clearTimeout(debounce)
  if (!writing) writing = writePending().finally(() => { writing = undefined })
  return writing
}

window.addEventListener('beforeunload', event => {
  if (!pending.size) return
  event.preventDefault()
  event.returnValue = false
  void flushNotes().then(saved => {
    if (saved && !pending.size) window.close()
  })
})
