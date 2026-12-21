import {useEffect,useState,type ReactNode} from 'react'
import {Activity,Download,Smartphone} from 'lucide-react'
import {sections,labels,recordable,windows,fmt,evidence,type Point,type Section,type Range,type Metric,type Task} from '../../../../packages/protocol/monitor'
import {reports,formats,type MonitorState} from '../../../shared/monitor'
import {Alerts} from './Alerts'
import {Trace} from './Trace'

const date=(at:number)=>new Date(at).toLocaleString()
const inputDate=(at:number)=>new Date(at-new Date(at).getTimezoneOffset()*60000).toISOString().slice(0,16)
const point=(at:number,v:number|null):Point=>({at,min:v,max:v,avg:v,count:v==null?0:1,missing:v==null?1:0,covered:0,total:null})

function Live({item,state}:{item:Metric;state:MonitorState}){
  const [plot,set]=useState<Point[]>([])
  const v=typeof item.value==='number'?item.value:null
  useEffect(()=>set(prev=>prev.at(-1)?.at===item.at?prev:[...prev.slice(-59),point(item.at,v)]),[item.at,v])
  return <article className="suite-card"><Trace points={plot} name={item.name+' · '+item.component} unit={item.unit} imperial={state.prefs.fahrenheit} style={state.prefs.chart} gap={item.ttl}/></article>
}

function Processes({state:s}:{state:MonitorState}){
  const [search,find]=useState(''),[sort,by]=useState<'cpu'|'bytes'|'name'|'pid'>('cpu'),[group,combine]=useState(false)
  const [selected,pick]=useState('')
  if(!s.prefs.processes)return <p>Process monitoring is off. Enable it in Settings → System.</p>
  const map=new Map<string,Task>()
  for(const row of s.tasks){
    if(!row.name.toLowerCase().includes(search.toLowerCase()))continue
    const id=group?row.name:row.pid+'-'+row.started
    const other=map.get(id)
    if(!other)map.set(id,{...row})
    else for(const k of ['cpu','bytes','threads'] as const)other[k]=other[k]==null||row[k]==null?null:other[k]+row[k]
  }
  const rows=[...map.entries()].sort(([,a],[,b])=>sort==='name'?a.name.localeCompare(b.name):(b[sort]??-1)-(a[sort]??-1))
  const task=map.get(selected)
  return <article className="suite-card suite">
    <div className="mon-row"><input type="search" placeholder="Search applications" aria-label="Search applications" value={search} onChange={e=>find(e.target.value)}/>
      <label><input type="checkbox" checked={group} onChange={()=>{combine(!group);pick('')}}/> Group by executable name</label>
      <small>{rows.length} results · read-only</small></div>
    <div className="scroll"><table><thead><tr>{([['name','Application'],['pid','PID'],['cpu','CPU ↓'],['bytes','Working set ↓']] as const).map(([k,label])=>
      <th key={k}><button aria-pressed={k===sort} onClick={()=>by(k)}>{label}</button></th>)}<th>Threads</th></tr></thead>
      <tbody>{rows.map(([id,t])=><tr key={id}><td><button aria-pressed={selected===id} onClick={()=>pick(id)}>{t.name}</button></td><td>{group?'—':t.pid}</td><td>{fmt(t.cpu,'%')}</td><td>{fmt(t.bytes,'B')}</td><td>{t.threads??'—'}</td></tr>)}</tbody>
    </table></div>
    {task&&<><p>{task.name} · {task.state} {!group&&task.started?'since '+date(task.started):''}</p>
      {(['cpu','bytes'] as const).map(k=><Live key={selected+k} state={s} item={{version:1,id:k,category:'Processes',component:task.name,device:s.device,source:'Windows',quality:'derived',state:task[k]==null?'unavailable':'available',at:s.at,ttl:22000,unit:k==='cpu'?'%':'B',value:task[k],name:k==='cpu'?'CPU':'RAM'}}/>)}</>}
    <small>CPU is a share of all logical processors. Two samples are needed. Entries with the same executable name can be unrelated. Working sets may include shared pages. GPU and disk attribution unavailable.</small>
  </article>
}
function Reports({range}:{range:Range}){
  const [kind,choose]=useState<typeof reports[number]>('History'),[format,as]=useState<typeof formats[number]>('CSV'),[preview,show]=useState('')
  async function run(save:boolean){
    try{const s=await window.orbit.monitor({type:'report',report:kind,format,range,save});show(s.preview??'')}catch{show('Unable to create this report. Check the destination and retry.')}
  }
  useEffect(()=>show(''),[kind,format,range.metric])
  return <section className="suite-card suite"><h3>Local reports</h3>
    <div className="mon-row"><select aria-label="Report type" value={kind} onChange={e=>choose(e.target.value as typeof kind)}>{reports.map(r=><option key={r}>{r}</option>)}</select>
      <select aria-label="Export format" value={format} onChange={e=>as(e.target.value as typeof format)}>{formats.map(f=><option key={f}>{f}</option>)}</select>
      <button className="secondary-button" onClick={()=>void run(false)}>Preview</button>
      <button className="secondary-button" onClick={()=>void run(true)}><Download size={15}/> Save as…</button></div>
    <small>Snapshot and inventory use current readings. Other reports use the selected interval. Local names are omitted. PDF preview shows the print source.</small>
    {preview&&<pre>{preview}</pre>}
  </section>
}
function History({s,r,metric,select,period,choose,custom,setCustom}:{s:MonitorState;r:Range;metric?:Metric;select:(id:string)=>void;period:number;choose:(n:number)=>void;custom:number[];setCustom:(a:number[])=>void}){
  return <>
    <article className="suite-card suite">
      <div className="mon-row"><select aria-label="History metric" value={r.metric} onChange={e=>select(e.target.value)}>
        {s.items.filter(recordable).map(m=><option key={m.id} value={m.id}>{m.component} · {m.name}</option>)}</select>
        <select aria-label="History period" value={period} onChange={e=>choose(+e.target.value)}>{windows.map(([label,n])=><option key={n} value={n}>Last {label}</option>)}<option value={0}>Custom interval</option></select>
        {!period&&custom.map((at,i)=><label key={i}>{i?'End':'Start'} <input type="datetime-local" value={inputDate(at)} onChange={e=>{if(e.target.value)setCustom(custom.map((x,j)=>i===j?Date.parse(e.target.value):x))}}/></label>)}
      </div>
      {!s.prefs.record&&<p className="text-warning">Recording is off. Enable local history in Settings → System.</p>}
      <Trace points={s.points} compare={s.prior} name={metric?.name??r.metric} style={s.prefs.chart} unit={metric?.unit??''} imperial={s.prefs.fahrenheit} gap={Math.max(30000,(r.to-r.from)/32)}/>
      <p>{evidence(metric,s.points,r,s.prior)}</p>
      <small>Estimated transfer uses sampled rates during covered intervals only. Missing time is excluded. Comparisons use the preceding interval.</small>
    </article>
    {!!s.sessions.length&&<details className="suite-card"><summary>Recent battery sessions</summary>{s.sessions.map(a=><p key={a.start}>{date(a.start)} – {date(a.end)} · {a.charging?'Charging':'On battery or idle'} · {a.first}% → {a.last}%</p>)}</details>}
    <Reports range={r}/>
  </>
}
export function Monitoring({children}:{children:ReactNode}){
  const [page,go]=useState<Section>('Overview'),[s,set]=useState<MonitorState>(),[source,device]=useState(''),[error,warn]=useState('')
  const [id,select]=useState('cpu.load'),[period,choose]=useState<number>(3600000),[custom,setCustom]=useState([Date.now()-3600000,Date.now()])
  const [component,filter]=useState(''),[tick,refresh]=useState(0)
  const at=s?.at??Date.now()
  const range={metric:id,from:period?at-period:custom[0],to:period?at:custom[1]}
  useEffect(()=>{
    let done=false,timer:ReturnType<typeof setTimeout>
    async function poll(){
      const now=Date.now(),r={metric:id,from:period?now-period:custom[0],to:period?now:custom[1]}
      if(page==='History'&&(r.to<=r.from||r.to-r.from>366*86400000)){warn('Choose a positive interval up to 366 days.');return}
      try{
        const next=await window.orbit.monitor({type:'read',processes:page==='Processes',range:page==='History'?r:undefined})
        if(!done){set(next);warn('')}
      }catch{if(!done)warn('Monitoring interrupted. Retrying…')}
      if(!done)timer=setTimeout(poll,page==='History'||document.hidden?10000:2000)
    }
    void poll()
    return ()=>{done=true;clearTimeout(timer)}
  },[page,id,custom,period,tick])
  if(!s)return <p role="status">{error||'Reading this computer…'}</p>
  const phone=s.phones.find(x=>x.device===source)
  const rows=s.items.filter(m=>m.category===page)
  const components=[...new Set(rows.map(m=>m.component))]
  const items=rows.filter(m=>!component||component===m.component)
  const active=items.find(m=>m.id===id)??items.find(m=>recordable(m)&&m.value!=null)
  const open=(page:Section)=>{filter('');go(page);refresh(t=>t+1)}
  const alerts=s.alerts.filter(a=>a.status==='Active').length
  return <div className="mon">
    <header className="suite-line">
      <div className="mon-row"><Activity size={19} className="text-accent"/><select aria-label="Monitoring device" value={source} onChange={e=>device(e.target.value)}>
        <option value="">This computer</option>{source&&!phone&&<option value={source}>Offline phone</option>}
        {s.phones.map(p=><option key={p.device} value={p.device}>{p.name}</option>)}</select>
        <span className="subtle">{source?phone?'Sharing · '+date(phone.at):'Offline':s.mode+' · '+(s.items.length?'Last sample '+date(Math.max(...s.items.map(m=>m.at))):'Connecting…')}</span></div>
      {!source&&<button className="secondary-button" onClick={()=>open('Alerts')}>{alerts} active alerts</button>}
    </header>
    {(error||s.issue)&&<p role="status" className="text-warning">{error||s.issue}</p>}
    {source?<>{phone?<div className="mon-grid">{Object.entries(phone.info).map(([k,v])=><div key={k} className="mon-reading"><small>{k}</small><strong>{typeof v==='number'?fmt(v,k==='battery'?'%':k==='temperature'?'°C':k==='uptime'?'s':'B'):String(v)}</strong></div>)}</div>:<p>Phone sharing ended. Select a connected device.</p>}</>:<>
    <nav aria-label="System monitoring">{sections.map(x=><button key={x} aria-pressed={page===x} onClick={()=>open(x)}>{x}</button>)}</nav>
    {page==='Overview'?<>
      {!!s.phones.length&&<div className="mon-grid">{s.phones.map(p=><button className="mon-reading" key={p.device} onClick={()=>device(p.device)}>
        <Smartphone size={16}/><b>{p.name} · {p.info.model}</b><span>{fmt(p.info.battery,'%')} battery · {p.info.network}</span><small>Free RAM {fmt(p.info.memory,'B')} · {date(p.at)}</small></button>)}</div>}
      {children}
      <details className="suite-card"><summary>System timeline · {s.events.length} events</summary>{s.events.map((e,i)=><p key={i}><small>{date(e.at)}</small>　{e.message}</p>)}</details>
    </>:page==='Processes'?<Processes state={s}/>:page==='History'?<History s={s} r={range} metric={s.items.find(m=>m.id===id)} select={select} period={period} choose={choose} custom={custom} setCustom={setCustom}/>:
      page==='Alerts'?<Alerts s={s} update={()=>refresh(t=>t+1)}/>:<>
      <div className="mon-row"><h2>{page==='Hardware'?'Hardware information':page}</h2>
        {components.length>1&&<select aria-label="Component" value={component} onChange={e=>filter(e.target.value)}><option value="">All components</option>{components.map(k=><option key={k}>{k}</option>)}</select>}
        {active&&recordable(active)&&<button className="secondary-button" onClick={()=>{select(active.id);open('History')}}>View history</button>}
        <small>{items.filter(m=>m.value!=null).length} of {items.length} readings available · select a numeric reading to chart it</small></div>
      {active&&recordable(active)&&<Live key={active.id} item={active} state={s}/>}
      {!items.length&&<p>{s.prefs.enabled.includes(page)?'Waiting for a supported hardware provider.':'This category is off in Settings → System.'}</p>}
      <div className="mon-grid">{items.map(m=>{
        const body=<><small>{m.component} · {m.name}</small><strong>{m.value==null?labels[m.state]:m.unit==='flag'?m.value?'Yes':'No':fmt(m.value,m.unit,s.prefs.fahrenheit)}</strong>
          {m.unit==='%'&&typeof m.value==='number'&&<meter aria-label={m.name} value={m.value} max={100}/>}
          <small>{m.source} · {m.error??m.quality}</small></>
        return recordable(m)?<button key={m.id} title={date(m.at)} className="mon-reading" aria-pressed={active?.id===m.id} onClick={()=>select(m.id)}>{body}</button>:
          <div key={m.id} title={date(m.at)} className="mon-reading">{body}</div>
      })}</div>
    </>}
    </>}
  </div>
}
