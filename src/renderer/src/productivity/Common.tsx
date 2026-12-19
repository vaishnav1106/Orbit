import { useEffect, useState, type ReactNode } from 'react'
import { Search, X, type LucideIcon } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import { IconButton } from '../components/IconButton'
import { flushNotes, loadWorkspace, notify, run, useWorkspace } from '../store/tasks'
import { dayKey, localDay } from '../../../shared/productivity'

export function useNow(interval = 15000) {
  const [now, update] = useState(Date.now)
  useEffect(() => {
    const id = window.setInterval(() => update(Date.now()), interval)
    return () => clearInterval(id)
  }, [interval])
  return now
}

import {translate} from '../../../shared/personal/preferences'
import { usePersonal } from '../personal/store'
export function displayDay(day: string) {
  if (day === dayKey()) return translate('today',usePersonal.getState().options.locale)
  return localDay(day).toLocaleDateString(usePersonal.getState().options.locale, {
    month: 'short', day: 'numeric', year: day.slice(0, 4) === dayKey().slice(0, 4) ? undefined : 'numeric'
  })
}

export function duration(ms: number) {
  const min = Math.floor(ms / 60000)
  return min >= 60 ? Math.floor(min / 60) + 'h ' + min % 60 + 'm' :
    min ? min + 'm' : ms ? Math.max(1, Math.floor(ms / 1000)) + 's' : '0m'
}

export function Empty({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return <div className="suite-empty"><Icon size={26} aria-hidden="true" />{children}</div>
}

export function SearchBox({ value, set, label }: { value: string; set: (v: string) => void; label: string }) {
  return <label className="suite-search"><Search size={16} aria-hidden="true" />
    <input type="search" aria-label={label} placeholder={label} value={value} onChange={e => set(e.target.value)} />
  </label>
}

export function Select<T extends string>({ label, value, options, set }: {
  label: string; value: T; options: readonly T[]; set: (next: T) => void
}) {
  return <select className="field" aria-label={label} value={value} onChange={e => set(e.target.value as T)}>
    {options.map(item => <option key={item}>{item}</option>)}
  </select>
}

export function Editor({ name, children, close, submit, actions, wide, hideSave, saveLabel }: {
  name: string; children: ReactNode; close: () => void; submit: () => Promise<boolean>
  actions?: ReactNode; wide?: boolean; hideSave?: boolean; saveLabel?: string
}) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  return <Dialog label={name} onClose={close}>
    <form className={'suite-form' + (wide ? ' wide' : '')} onSubmit={async e => {
      e.preventDefault()
      if (busy) return
      setBusy(true)
      if (await submit()) close()
      else { setFailed(true); setBusy(false) }
    }}>
      <div className="suite-line"><h2>{name}</h2><IconButton label="Close" icon={X} onClick={close} /></div>
      {children}
      {failed && <p className="text-error" role="alert">Couldn’t save. Check your entries and try again.</p>}
      <div className="suite-tools">{actions}<span className="flex-1" />
        <button type="button" className="secondary-button" onClick={close}>Cancel</button>
        {!hideSave && <button className="primary-button" disabled={busy}>{saveLabel ?? 'Save'}</button>}
      </div>
    </form>
  </Dialog>
}

export function WorkspaceStatus() {
  const { ready, error, warning, saveFailed, notice, undo } = useWorkspace()
  return <>
    {warning && <p className="suite-warning" role="alert">Some legacy tasks could not be read. The original data is preserved.</p>}
    {error && <div role="alert" className="suite-warning">{error}
      <button className="secondary-button" onClick={() => ready ? useWorkspace.setState({ error: '' }) : void loadWorkspace()}>
        {ready ? 'Dismiss' : 'Retry'}
      </button>
    </div>}
    {saveFailed && <div role="alert" className="suite-warning">Note changes are unsaved. Keep ORBIT open or export a copy.
      <button className="secondary-button" onClick={() => void flushNotes()}>Retry save</button>
    </div>}
    {notice && <div className="suite-toast" role="status"><span>{notice}</span>
      {undo && <button className="secondary-button text-accent" onClick={() => void run(undo, 'Restored')}>Undo</button>}
      <IconButton label="Dismiss" icon={X} onClick={() => notify('')} />
    </div>}
  </>
}
