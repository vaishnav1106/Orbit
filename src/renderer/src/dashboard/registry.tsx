import { Activity, AudioLines, Battery, Book, Brain, Calendar, Clock, Cpu, Folder, HardDrive, Headphones,
  Heart, LayoutGrid, ListChecks, MemoryStick, Music, Network, Orbit, Play, Sun, Timer, Volume2, type LucideIcon } from 'lucide-react'
import type { Page } from '../layout/navigation'
import { kinds,widgets,type WidgetInstance,type WidgetType } from '../../../shared/personal/widgets'
import { ClockWidget } from './ClockWidget'
import { SystemHealthWidget } from './SystemHealthWidget'
import { TasksWidget } from './TasksWidget'
import { FocusWidget } from './FocusWidget'
import { MediaWidget } from './MediaWidget'
import { QuickControlsWidget } from './QuickControlsWidget'
import { AssistantWidget } from '../assistant/AssistantWidget'
import { Extra } from './Extras'
import type { SystemSnapshot } from '../../../shared/system'

export interface WidgetProps extends WidgetInstance {navigate:(page:Page)=>void}
const icons:Partial<Record<WidgetType,LucideIcon>>={
  'Clock and date':Clock,Focus:Timer,'Now playing':Music,'Quick controls':AudioLines,'System health':Activity,
  'Today’s tasks':ListChecks,'Upcoming tasks':ListChecks,CPU:Cpu,RAM:MemoryStick,Battery,Storage:HardDrive,Network,
  Volume:Volume2,Brightness:Sun,'Audio mixer':AudioLines,'Quick notes':Book,Agenda:Calendar,Assistant:Orbit,
  Applications:Folder,Workflows:Play,Listening:Headphones,Productivity:Brain,Habits:Heart
}
function render(props:WidgetProps) {
  const {kind,config,navigate}=props
  switch(kind) {
    case 'Clock and date':return <ClockWidget config={config}/>
    case 'Focus':return <FocusWidget config={config}/>
    case 'Today’s tasks':case 'Upcoming tasks':return <TasksWidget config={config} upcoming={kind==='Upcoming tasks'}/>
    case 'Now playing':return <MediaWidget config={config} openMusic={()=>navigate('Music')}/>
    case 'Assistant':return <AssistantWidget config={config} navigate={navigate}/>
    case 'Quick controls':return <QuickControlsWidget/>
    case 'Brightness':case 'Volume':return <QuickControlsWidget only={kind}/>
    case 'System health':return <SystemHealthWidget config={config}/>
    case 'Battery':case 'CPU':case 'RAM':return <SystemHealthWidget config={{...config,metrics:[kind]}}/>
    default:return <Extra {...props} icon={icons[kind]??LayoutGrid}/>
  }
}
export const registry = new Map(kinds.map(kind=>[kind,{
  ...widgets[kind],kind,name:kind,dimensions:{height:1,minHeight:1,maxHeight:3},
  capability:kind==='Battery'?'battery':kind==='Volume'?'audio':kind==='Brightness'?'display':widgets[kind].category,
  icon:icons[kind]??LayoutGrid,render,
  available:(s:SystemSnapshot|null)=>kind==='Battery'?!!s?.battery?.present:kind==='Brightness'?!!s?.displays?.length:
    kind==='Volume'?!!s?.audio:true
}]))
