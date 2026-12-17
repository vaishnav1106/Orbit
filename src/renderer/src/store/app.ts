import { create } from 'zustand'

interface AppState {
  version: string | null
  loadVersion: () => Promise<void>
}

export const useAppStore = create<AppState>((set) => ({
  version: null,
  async loadVersion() {
    try {
      set({ version: await window.orbit.getVersion() })
    } catch (error) {
      console.error('Could not read the ORBIT version', error)
    }
  }
}))
