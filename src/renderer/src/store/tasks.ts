import { create } from 'zustand'

interface Task {
  id: string
  title: string
  done: boolean
}

interface TaskState {
  tasks: Task[]
  storageError: boolean
  add: (title: string) => void
  toggle: (id: string) => void
  remove: (id: string) => void
}

const storageKey = 'orbit.tasks.v1'

function isTask(value: unknown): value is Task {
  return typeof value === 'object' && value !== null &&
    'id' in value && typeof value.id === 'string' &&
    'title' in value && typeof value.title === 'string' &&
    'done' in value && typeof value.done === 'boolean'
}

function load() {
  try {
    const tasks: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (Array.isArray(tasks) && tasks.every(isTask)) return { tasks, storageError: false }
  } catch {
    // Storage can be unavailable even when the renderer is otherwise usable.
  }
  return { tasks: [], storageError: true }
}

export const useTasks = create<TaskState>((set, get) => {
  function save(tasks: Task[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(tasks))
      set({ tasks, storageError: false })
    } catch {
      set({ tasks, storageError: true })
    }
  }

  return {
    ...load(),
    add(title) {
      if (!title.trim()) return
      save([...get().tasks, { id: crypto.randomUUID(), title: title.trim(), done: false }])
    },
    toggle(id) {
      save(get().tasks.map((task) => task.id === id ? { ...task, done: !task.done } : task))
    },
    remove(id) {
      save(get().tasks.filter((task) => task.id !== id))
    }
  }
})
