import type { OrbitApi } from '../../shared/ipc'

declare global {
  interface Window {
    readonly orbit: OrbitApi
  }
}
