import {Welcome} from '../personal/Welcome'
import { lazy,Suspense,useState } from 'react'
import { PanelsTopLeft } from 'lucide-react'
import { create } from 'zustand'
import { current } from '../../../shared/personal/profiles'
import { updateProfile,usePersonal } from '../personal/store'
import type { Page } from '../layout/navigation'
import type { DashboardLayout } from '../../../shared/personal/widgets'
import { registry } from './registry'
const Editor=lazy(()=>import('./Editor').then(m=>({default:m.Editor})))

export const useEditing=create<{active:boolean}>(()=>({active:false}))
export function Dashboard({navigate}:{navigate:(page:Page)=>void}) {
  const layout=usePersonal(s=>current(s.profiles).layout)
  const active=useEditing(s=>s.active)
  if(active) return <Suspense fallback={<p role="status">Opening editor…</p>}><Draft initial={layout}/></Suspense>
  return <>
    <Welcome/>
    <div className="dashboard">
      {layout.filter(w=>!w.hidden).map(w=>{
        const Render=registry.get(w.kind)!.render
        return <div className="tile" data-span={w.width} data-height={w.height} key={w.id}>
          <Render {...w} navigate={navigate}/>
        </div>
      })}
    </div>
    <button className="secondary-button mt-4" onClick={()=>useEditing.setState({active:true})}><PanelsTopLeft size={16}/>Edit dashboard</button>
  </>
}
function Draft({initial}:{initial:DashboardLayout}){
  const [items,set]=useState(initial)
  return <Editor items={items} edit={set} finish={apply=>{
    if(apply)updateProfile({layout:items},true)
    useEditing.setState({active:false})
  }}/>
}
