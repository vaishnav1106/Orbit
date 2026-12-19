import { useEffect, useState } from 'react'
import { History, Trash2 } from 'lucide-react'
import { dayKey, shiftDay } from '../../../shared/productivity'
import type { Activity } from '../../../shared/history'
import { Editor, Empty, duration } from '../productivity/Common'
import { IconButton } from '../components/IconButton'
import { ProgressBar } from '../components/ProgressBar'
import { historyRequest, useHistory } from './history'

function Ranking({ title, rows }: { title: string; rows: Activity[] }) {
  return <section className="suite-card"><h3>{title}</h3>
    {rows.slice(0,5).map((item,i) => <div className="suite-line py-2" key={i}>
      <span className="truncate" title={item.label}>{item.label}</span>
      <span className="text-secondary shrink-0">{item.plays} × · {duration(item.duration)}</span>
    </div>)}
    {!rows.length && <p className="subtle">No data yet</p>}
  </section>
}

export function Listening({ compact = false }: { compact?: boolean }) {
  const data = useHistory(s => s.data)
  const [confirm, set] = useState(false)
  useEffect(() => {
    void historyRequest()
    const timer = setInterval(() => { if (!document.hidden && useHistory.getState().data?.enabled) void historyRequest() }, 15000)
    return () => clearInterval(timer)
  }, [])
  if (!data || (compact && !data.total)) return null
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = shiftDay(dayKey(), i - 6)
    return { day, total: data.days.find(d => d.label === day)?.duration ?? 0 }
  })
  const total = week.reduce((sum,d) => sum + d.total,0)
  return <>
    <section className="suite-card">
      <div className="suite-line"><h3><History size={17} />Listening activity</h3>
        {!compact && <div className="suite-tools">
          <label className="suite-tools"><input type="checkbox" checked={data.enabled} onChange={e =>
            void historyRequest({ type: 'enable', enabled: e.target.checked })} />Save listening history</label>
          <IconButton label="Clear listening history" icon={Trash2} disabled={!data.total} onClick={() => set(true)} />
        </div>}
      </div>
      <p className="subtle mt-3">Observed playback of the selected source only · {duration(data.total)} total · {duration(total)} this week</p>
      {data.total > 0 && <div className="mt-4">{week.map(d => <div className="flex gap-4 items-center py-1 tabular-nums" key={d.day}>
        <span>{d.day}</span><ProgressBar label={d.day + ' listening'} value={d.total} max={Math.max(1,...week.map(x=>x.total))} />
        <span className="shrink-0">{duration(d.total)}</span>
      </div>)}</div>}
    </section>
    {data.total > 0 && <div className="metrics">
      <Ranking title="Most played tracks" rows={data.tracks} />
      <Ranking title="Top artists" rows={data.artists} />
      <Ranking title="By application" rows={data.apps} />
    </div>}
    {!compact && <section className="suite-card">
      <h3>Recently played</h3>
      {data.recent.map(r => <div className="log-row" key={r.id}>
        <div className="min-w-0"><strong className="block truncate">{r.title || r.source}</strong>
          <p className="subtle wrap-anywhere">{[r.artist,r.album,r.source,new Date(r.start).toLocaleString()].filter(Boolean).join(' · ')}</p></div>
        <span className="shrink-0">{duration(r.duration)}{r.complete ? ' · Finished' : ''}</span>
      </div>)}
      {!data.total && <Empty icon={History}>No saved listening activity</Empty>}
    </section>}
    {confirm && <Editor name="Clear listening history?" close={() => set(false)} saveLabel="Clear"
      submit={() => historyRequest({ type: 'clear' })}>This permanently clears saved listening activity for this profile.</Editor>}
  </>
}
