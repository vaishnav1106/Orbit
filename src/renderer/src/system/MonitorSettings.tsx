import {useEffect,useState} from 'react'
import type {MonitorState,Preferences,MonitorRequest} from '../../../shared/monitor'
import {groups,fmt} from '../../../../packages/protocol/monitor'

export function MonitorSettings(){
  const [value,set]=useState<MonitorState>(),[error,warn]=useState(''),[busy,lock]=useState(false)
  async function run(action:MonitorRequest){
    lock(true)
    try{set(await window.orbit.monitor(action));warn('')}catch{warn('Could not save. Check ranges and available storage.')}finally{lock(false)}
  }
  useEffect(()=>{void run({type:'read'})},[])
  if(!value)return <p role="status">{error||'Loading monitoring preferences…'}</p>
  const p=value.prefs
  function save(change:Partial<Preferences>){void run({type:'save',prefs:{...p,...change}})}
  return <fieldset disabled={busy} className="suite suite-card mon">
    <legend>Monitoring and privacy</legend>
    <p className="subtle">Settings apply to advanced monitoring on this PC. Review each paired device’s grants in Devices. Rule thresholds use native units.</p>
    <div className="mon-row">{groups.map(g=><label key={g}><input type="checkbox" checked={p.enabled.includes(g)}
      onChange={e=>save({enabled:e.target.checked?[...p.enabled,g]:p.enabled.filter(x=>x!==g)})}/> {g}</label>)}</div>
    <div className="mon-grid">{([['record','Record local history'],['processes','Collect process list on demand'],['remoteProcesses','Allow authorized process views'],['remoteHistory','Allow authorized history queries'],['remoteHardware','Allow authorized inventory views'],['notifications','Send system notifications'],['fahrenheit','Display temperatures in °F']] as const).map(([k,label])=>
      <label key={k}><input type="checkbox" checked={p[k]} onChange={()=>save({[k]:!p[k]})}/> {label}</label>)}</div>
    <div className="mon-row">{([['interval','Refresh seconds',[0,2,3,4,5,6,7,8]],['rawHours','Raw hours',[1,6,12,24,48]],['days','Retention days',[1,7,30,90,180,365]],['budget','Storage MiB',[16,32,64,128,256,512]]] as const).map(([k,label,opts])=>
      <label key={k}>{label} <select value={p[k]} onChange={e=>save({[k]:+e.target.value})}>{opts.map(n=><option key={n} value={n}>{n||'Mode default'}</option>)}</select></label>)}
      <label>Charts <select value={p.chart} onChange={e=>save({chart:e.target.value as Preferences['chart']})}>{['Area','Line','Bars'].map(c=><option key={c}>{c}</option>)}</select></label>
    </div>
    <p>History uses {fmt(value.bytes,'B')} of active database pages. Older data expires first. Process lists stay in memory.</p>
    <div className="mon-row"><button className="secondary-button" onClick={()=>void run({type:'reset'})}>Reset monitoring</button>
      <button className="secondary-button" onClick={()=>void run({type:'clear'})}>Delete monitoring history…</button></div>
    {(error||value.issue)&&<p role="alert">{error||value.issue}</p>}
  </fieldset>
}
