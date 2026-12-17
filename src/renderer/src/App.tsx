import { Orbit } from 'lucide-react'
import { useAppStore } from './store/app'

export function App() {
  const version = useAppStore((state) => state.version)

  return (
    <main className="relative isolate grid min-h-screen place-items-center overflow-hidden text-center">
      <div className="orbits" aria-hidden="true" />
      <div>
        <Orbit aria-hidden="true" size={64} strokeWidth={1.3} className="mx-auto mb-6 text-teal-200" />
        <h1>
          <span className="block pl-[0.22em] text-5xl font-semibold tracking-[0.22em] text-slate-50">
            ORBIT
          </span>
          <span className="mt-3 block text-lg tracking-[0.08em] text-slate-300">Control Center</span>
        </h1>
      </div>
      {version && (
        <p className="absolute bottom-6 font-mono text-xs tracking-widest text-slate-400">
          v{version}
        </p>
      )}
    </main>
  )
}
