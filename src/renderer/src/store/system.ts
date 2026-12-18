import { create } from 'zustand'
import type { SystemSnapshot } from '../../../shared/system'

interface SystemState {
  snapshot: SystemSnapshot | null
  disconnected: boolean
  displayId: string | null
  selectDisplay: (id: string) => void
}

export const useSystem = create<SystemState>((set) => ({
  snapshot: null,
  disconnected: false,
  displayId: null,
  selectDisplay: (displayId) => set({ displayId })
}))

export function subscribeToSystem() {
  let active = true
  let unsubscribe: (() => void) | undefined
  let lastUpdate = Date.now()
  const receive = (snapshot: SystemSnapshot) => {
    if (!active || !snapshot.at || Date.now() - snapshot.at > 30000) return
    lastUpdate = Date.now()
    useSystem.setState({ snapshot, disconnected: false })
  }
  async function connect() {
    try {
      unsubscribe ??= window.orbit.onSystem(receive)
      const current = await window.orbit.getSystem()
      if (current.at >= (useSystem.getState().snapshot?.at ?? 0)) receive(current)
    } catch {
      if (active) useSystem.setState({ snapshot: null, disconnected: true })
    }
  }
  void connect()
  // Recover the subscription after IPC failures without starting a second hardware poll.
  const watchdog = window.setInterval(() => {
    if (document.hidden || Date.now() - lastUpdate < 30000) return
    useSystem.setState({ snapshot: null, disconnected: true })
    unsubscribe?.()
    unsubscribe = undefined
    void connect()
  }, 15000)
  return () => {
    active = false
    unsubscribe?.()
    window.clearInterval(watchdog)
  }
}
