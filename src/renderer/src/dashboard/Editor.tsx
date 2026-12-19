import { useState } from 'react'
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, GripVertical, MoveDiagonal, Trash2 } from 'lucide-react'
import { categories,initialLayout,kinds,layoutSchema,move,widget,widgets,type DashboardLayout,type WidgetConfiguration,type WidgetInstance } from '../../../shared/personal/widgets'
import { useMedia } from '../media/store'
import { useWorkspace } from '../store/tasks'
import { useSystem } from '../store/system'
import { IconButton } from '../components/IconButton'
import { Select } from '../productivity/Common'
import { registry } from './registry'

const titles: Record<keyof WidgetConfiguration,string> = {
  clock:'Clock format',seconds:'Show seconds',date:'Show date',format:'Date format',metrics:'Metrics',chart:'Show history chart',refresh:'Display interval',
  duration:'Default focus minutes',task:'Current task',goal:'Daily goal',project:'Project',filter:'Task view',limit:'Items shown',completed:'Include completed',
  source:'Preferred player',art:'Show artwork',progress:'Show progress',compact:'Compact controls',commands:'Quick commands',suggestions:'Suggestions',animate:'Animate assistant'
}
const choices={clock:['System','12 hour','24 hour'],format:['Default','Full','Short'],refresh:['Live','5 seconds','15 seconds'],filter:['Today','Upcoming','Priority','All']}
function Options({item,patch}:{item:WidgetInstance;patch:(v:Partial<WidgetInstance>)=>void}) {
  const projects=useWorkspace(s=>s.projects)
  const sources=useMedia(s=>s.sessions)
  const c=item.config
  const set=(key:keyof WidgetConfiguration,value:unknown)=>{
    const config={...c,[key]:value}
    if(value===undefined) delete config[key]
    patch({config})
  }
  return <div className="settings-grid mt-3">
    <label>Width · {item.width} / 6<input type="range" min={widgets[item.kind].min} max="6" value={item.width} onChange={e=>patch({width:+e.target.value})}/></label>
    <label>Height · {item.height}<input type="range" min="1" max="3" value={item.height} onChange={e=>patch({height:+e.target.value})}/></label>
    {widgets[item.kind].config.map(key=>{
      const name=titles[key]
      if(key==='metrics') return <div key={key}>{(['CPU','RAM','Battery'] as const).map(metric=>{
        const list=c.metrics??['CPU','RAM','Battery']
        return <label key={metric}><span><input type="checkbox" checked={list.includes(metric)} disabled={list.length===1 && list.includes(metric)}
          onChange={e=>set(key,e.target.checked?[...list,metric]:list.filter(m=>m!==metric))}/> {metric}</span></label>
      })}</div>
      if(key==='source'||key==='project') return <label key={key}>{name}
        <select className="field" value={c[key]??''} onChange={e=>set(key,e.target.value)}>
          <option value="">{key==='source'?'Current selection':'All projects'}</option>
          {key==='project'?projects.map(p=><option value={p.id} key={p.id}>{p.name}</option>):<>
            <option value="local">ORBIT local</option>{sources?.map(s=><option value={s.app} key={s.id}>{s.name}</option>)}</>}
        </select></label>
      if(key==='limit'||key==='duration') return <label key={key}>{name}
        <input className="field" min="1" max={key==='limit'?20:180} type="number" placeholder="Use default" value={c[key]??''}
          onChange={e=>set(key,e.target.value?+e.target.value:undefined)}/></label>
      if(key==='clock'||key==='format'||key==='filter'||key==='refresh') return <label key={key}>{name}
        <Select label={name} options={choices[key]} value={c[key]??(key==='filter'&&item.kind==='Upcoming tasks'?'Upcoming':choices[key][0])} set={v=>set(key,v)}/></label>
      return <label key={key}><span><input type="checkbox" checked={!!(c[key]??!['seconds','chart','goal'].includes(key))} onChange={e=>set(key,e.target.checked)}/> {name}</span></label>
    })}
  </div>
}

export function Editor({items,edit,finish}:{items:DashboardLayout;edit:(items:DashboardLayout)=>void;finish:(apply:boolean)=>void}) {
  const [query,search]=useState('')
  const [group,filter]=useState('All')
  const sample=useSystem(s=>s.snapshot)
  const valid=layoutSchema.safeParse(items).success
  return <div className="suite preferences">
    <div className="suite-card suite">
      <div className="suite-line"><h2>Editing dashboard · {items.length}/32</h2>
        <div className="suite-tools">
          <button className="secondary-button" onClick={()=>{if(confirm('Replace the draft with the original layout?'))edit(initialLayout())}}>Reset layout</button>
          <button className="secondary-button" onClick={()=>finish(false)}>Cancel</button>
          <button className="primary-button" disabled={!valid} onClick={()=>finish(true)}>Save layout</button>
        </div>
      </div>
      {!valid&&<p role="alert">Keep at least one widget. Check item limits and durations.</p>}
      <div className="suite-tools"><input className="field flex-1" aria-label="Find widgets" placeholder="Find a widget…" value={query} onChange={e=>search(e.target.value)}/>
        <Select label="Widget category" options={['All',...categories]} value={group} set={filter}/></div>
      <div className="suite-tools prompts max-h-44 overflow-y-auto">
        {kinds.map(kind=>{
          const def=registry.get(kind)!
          if ((group!=='All'&&group!==def.category)||!(kind+' '+def.description).toLowerCase().includes(query.trim().toLowerCase()))return null
          return <button className="inline-flex items-center gap-2" disabled={items.length===32||(!def.duplicate&&items.some(i=>i.kind===kind))} title={def.description}
            key={kind} onClick={()=>edit([...items,widget(kind)])}><def.icon size={15}/>{kind}{!def.available(sample)&&' · Unavailable'}</button>
        })}
      </div>
      <p className="subtle">Drag to reorder or use the arrows. Resize with the corner handle or the width and height sliders. Hidden cards stay in your layout.</p>
    </div>
    <div className="dashboard editing">
      {items.map((w,i)=>{
        const patch=(value:Partial<WidgetInstance>)=>edit(items.map(t=>t.id===w.id?{...t,...value}:t))
        return <section className="suite-card tile" data-span={w.width} key={w.id} aria-label={w.kind+' settings'} style={{minHeight:110*w.height}}
          draggable onDragStart={e=>e.dataTransfer.setData('application/orbit-widget',w.id)} onDragOver={e=>e.preventDefault()}
          onDrop={e=>{e.preventDefault();edit(move(items,items.findIndex(t=>t.id===e.dataTransfer.getData('application/orbit-widget')),i))}}>
          <h3><GripVertical size={16}/>{w.kind}{w.hidden?' · Hidden':''}</h3>
          <div className="suite-tools my-2">
            <IconButton icon={ArrowUp} disabled={!i} label={'Earlier '+w.kind} onClick={()=>edit(move(items,i,i-1))}/>
            <IconButton icon={ArrowDown} disabled={i===items.length-1} label={'Later '+w.kind} onClick={()=>edit(move(items,i,i+1))}/>
            <IconButton icon={w.hidden?Eye:EyeOff} label={(w.hidden?'Restore ':'Hide ')+w.kind} onClick={()=>patch({hidden:!w.hidden})}/>
            {widgets[w.kind].duplicate&&<IconButton icon={Copy} label={'Duplicate '+w.kind} disabled={items.length>=32}
              onClick={()=>edit([...items.slice(0,i+1),{...w,id:crypto.randomUUID()},...items.slice(i+1)])}/>}
            <IconButton icon={Trash2} label={'Remove '+w.kind} disabled={items.length===1} onClick={()=>edit(items.filter(t=>t.id!==w.id))}/>
          </div>
          <details><summary>Configure · {w.width} × {w.height}</summary><Options item={w} patch={patch}/></details>
          <span className="resize-tile" aria-hidden="true" draggable={false} onDragStart={e=>e.preventDefault()} onPointerDown={e=>{
            const node=e.currentTarget, grid=node.closest('.dashboard')!, start=e.clientX, y=e.clientY
            node.setPointerCapture(e.pointerId)
            node.onpointermove=p=>patch({width:Math.max(widgets[w.kind].min,Math.min(6,w.width+Math.round((p.clientX-start)*6/grid.clientWidth))),
              height:Math.max(1,Math.min(3,w.height+Math.round((p.clientY-y)/110)))})
            node.onlostpointercapture=()=>{node.onpointermove=null}
          }}><MoveDiagonal size={17}/></span>
        </section>
      })}
    </div>
  </div>
}
