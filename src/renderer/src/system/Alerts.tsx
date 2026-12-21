import {useState} from 'react'
import {Bell,Plus} from 'lucide-react'
import {rule,type Rule,type MonitorState,type MonitorRequest} from '../../../shared/monitor'
import {fmt} from '../../../../packages/protocol/monitor'

export function Alerts({s,update}:{s:MonitorState;update:()=>void}){
  const [draft,edit]=useState<Rule>(),[error,warn]=useState('')
  const metrics=s.items.filter(m=>m.unit&&m.unit!=='count')
  const name=(id:string)=>metrics.find(m=>m.id===id)?.name??id
  const unit=(id:string)=>metrics.find(m=>m.id===id)?.unit??''
  const rules=s.prefs.rules
  const create=():Rule=>({id:crypto.randomUUID(),device:s.device,metric:'cpu.load',operator:'above',threshold:90,recovery:80,duration:30,severity:'Warning',cooldown:300,enabled:true,notify:false})
  async function run(op:MonitorRequest){
    try{await window.orbit.monitor(op);update();edit(undefined);warn('')}
    catch{warn('Unable to save. Check the rule settings and try again.')}
  }
  function save(row:Rule,remove=false){
    const rest=rules.filter(x=>x.id!==row.id)
    if(!remove&&!rule.safeParse(row).success){
      warn('Use a recovery threshold on the opposite side of the trigger. Duration must be 0–86400 seconds and cooldown 30–86400 seconds.');return
    }
    void run({type:'save',prefs:{...s.prefs,rules:remove?rest:[...rest,row]}})
  }
  return <>
    <article className="suite suite-card">
      <header className="suite-line"><h2 className="mon-row"><Bell size={17}/> Alert rules · this computer</h2>
        <button disabled={rules.length>=32} className="secondary-button" onClick={()=>{edit(create());warn('')}}><Plus size={15}/> New rule</button>
      </header>
      <p className="subtle">Only fresh readings count. Set temperatures in °C using guidance for your hardware. Use 0 for disconnected and 1 for connected. Storage space uses bytes. Desktop delivery requires monitoring notifications and System notices in Settings.</p>
      {rules.map(r=><div key={r.id} className="suite-line"><span><b>{name(r.metric)}</b> {r.operator==='above'?'≥':'≤'} {fmt(r.threshold,unit(r.metric))} · {r.duration}s · {r.severity}</span>
        <div className="mon-row"><label><input type="checkbox" checked={r.enabled} onChange={()=>save({...r,enabled:!r.enabled})}/> Enabled</label>
          <button className="secondary-button" onClick={()=>edit({...r})}>Edit</button></div></div>)}
      {draft&&<form className="suite" onSubmit={e=>{e.preventDefault();save(draft)}}>
        <div className="mon-row"><label>Reading <select value={draft.metric} onChange={e=>edit({...draft,metric:e.target.value})}>
          {metrics.map(m=><option key={m.id} value={m.id}>{m.component} · {m.name} ({m.unit})</option>)}</select></label>
          <select aria-label="Compare" value={draft.operator} onChange={e=>edit({...draft,operator:e.target.value as Rule['operator']})}>
            <option value="above">At or above</option><option value="below">At or below</option></select>
          <select aria-label="Severity" value={draft.severity} onChange={e=>edit({...draft,severity:e.target.value as Rule['severity']})}>
            {['Info','Warning','Critical'].map(v=><option key={v}>{v}</option>)}</select>
        </div>
        <div className="mon-row">{([['threshold','Trigger'],['recovery','Recover at'],['duration','Sustain for (s)'],['cooldown','Cooldown (s)']] as const).map(([k,label])=>
          <label key={k}>{label} <input type="number" required step={k==='threshold'||k==='recovery'?'any':1}
            value={Number.isFinite(draft[k])?draft[k]:''} onChange={e=>edit({...draft,[k]:e.target.valueAsNumber})}/></label>)}
          <label><input type="checkbox" checked={draft.notify} onChange={()=>edit({...draft,notify:!draft.notify})}/> Notify on trigger and recovery</label>
        </div>
        <div className="mon-row"><button className="secondary-button" type="submit">Save rule</button>
          <button className="secondary-button" type="button" onClick={()=>edit(undefined)}>Cancel</button>
          {rules.some(r=>r.id===draft.id)&&<button type="button" className="secondary-button" onClick={()=>{if(window.confirm('Remove this monitoring rule?'))save(draft,true)}}>Remove rule</button>}</div>
      </form>}
      {error&&<p role="alert">{error}</p>}
    </article>
    <article className="suite-card suite"><h2>Alert history</h2>
      {!s.alerts.length&&<p className="subtle">No recorded alerts.</p>}
      {s.alerts.map(a=><section className="suite" key={a.id}>
        <b>{a.severity} · {a.status} · {a.text}</b><small>{new Date(a.at).toLocaleString()} · {a.metric}{a.until?' · until '+new Date(a.until).toLocaleTimeString():''}</small>
        {a.status==='Active'&&<div className="mon-row">{(['Acknowledged','Snoozed','Dismissed'] as const).map((action,i)=>
          <button key={action} className="secondary-button" onClick={()=>void run({type:'alert',id:a.id,action})}>{['Acknowledge','Snooze 15 minutes','Dismiss'][i]}</button>)}</div>}
      </section>)}
    </article>
  </>
}
