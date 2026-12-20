import { History, Check, Timer } from 'lucide-react'
import { isBreak, modes } from '../../../shared/productivity'
import { FocusWidget } from '../dashboard/FocusWidget'
import { FocusMedia } from '../media/FocusMedia'
import { run, useWorkspace } from '../store/tasks'
import { duration, Empty } from './Common'

export function FocusPage({web=false}:{web?:boolean}) {
  const { timer, sessions } = useWorkspace()
  const active = timer.since !== null || !!timer.elapsed
  return <section className="suite focus-page">
    <div className="suite-line">
      <div><h2>{timer.mode}</h2><p className="subtle">{active ? 'Finish to log elapsed time, or reset to discard this session.' :
        'Choose a mode. Use the pencil to customize its duration.'}</p></div>
      {active && <button className="primary-button" onClick={() => void run({ type: 'timer', action: 'finish' })}>
        <Check size={16} />Finish now</button>}
    </div>
    <div className="focus-grid">
      <FocusWidget />
      <section className="suite-card">
        <h3><Timer size={17} />Session length</h3>
        <div className="mode-grid">
          {modes.map(mode => <button key={mode} disabled={active} aria-pressed={timer.mode === mode}
            onClick={() => void run({ type: 'configure', mode, minutes: timer.durations[mode], taskId: timer.taskId })}>
            <span>{mode}</span><strong>{timer.durations[mode]} min</strong>
          </button>)}
        </div>
      </section>
    </div>
    <section className="suite-card">
      {!web&&<FocusMedia />}
    </section>
    <section className="suite-card">
      <h3><History size={17} />Recent sessions</h3>
      {!sessions.length && <Empty icon={Timer}>Your finished sessions will appear here.</Empty>}
      {sessions.slice(-20).reverse().map(s => <div className="log-row" key={s.id}>
        <div className="min-w-0"><strong className="block truncate">{s.title || s.mode}</strong>
          <p className="subtle">{s.mode} · {new Date(s.end).toLocaleString()} · {s.complete ? 'Complete' : 'Ended early'}</p></div>
        <strong className={isBreak(s.mode) ? 'text-secondary' : 'text-success'}>{duration(s.duration)}</strong>
      </div>)}
    </section>
  </section>
}
