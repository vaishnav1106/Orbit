import React,{memo,useEffect,useState} from 'react'
import {Pressable,ScrollView,StatusBar,useWindowDimensions,View} from 'react-native'
import {ArrowDown,ArrowUp,Battery,Cpu,HardDrive,LogOut,MemoryStick,Network,Settings2,X} from 'lucide-react-native'
import {AdvancedTile,usePanelStream} from './Monitor'
import {ids,layout,move,options,type PanelOptions,type Placement,type Widget} from './widgets'
import {native} from './adapter'
import {Button,Card,Choices,Heading,Screen,T,ThemeContext,Toggle,grow,row,useColors,wrap} from './ui'
import {go,settings,useApp} from './store'
import {bytes,percent} from './live'
import {Feedback,Levels,Playback} from './Controls'
import {Metric,Selector,Updated} from './Home'
import {palette} from './theme'
import type {Capability} from '../../../packages/protocol'

function Clock({large=false}:{large?:boolean}){
  const [now,time]=useState(()=>new Date())
  useEffect(()=>{const handle=setInterval(()=>time(new Date()),10000);return()=>clearInterval(handle)},[])
  return <View style={{alignItems:'center',justifyContent:'center',flexGrow:1}}>
    <T size={large?68:31} bold>{now.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})}</T>
    <T color={useColors().sub}>{now.toLocaleDateString()}</T>
  </View>
}
const MetricTile=memo(function MetricTile({item}:{item:Placement}){
  const data=useApp(s=>s.sample),history=useApp(s=>s.history)
  switch(item.id){
    case 'CPU':return <Metric icon={Cpu} label="CPU" value={percent(data?.cpuPercent)} series={item.options.graph?history.map(x=>x.cpuPercent):undefined}/>
    case 'RAM':return <Metric icon={MemoryStick} label="Memory" value={percent(data?.ramPercent)} series={item.options.graph?history.map(x=>x.ramPercent):undefined}/>
    case 'Battery':return <Metric icon={Battery} label="Battery" value={percent(data?.batteryPercent)} detail={data?.charging?'Charging':undefined}/>
    case 'Storage':return <Metric icon={HardDrive} label="Free space" value={bytes(data?.freeBytes)} detail={'of '+bytes(data?.storageBytes)}/>
    case 'Network':return <Metric icon={Network} label="Network" value={'↓ '+bytes(data?.downBytesPerSecond)+'/s'} detail={'↑ '+bytes(data?.upBytesPerSecond)+'/s'}/>
    default:return null
  }
})
function feature(id:Widget,description:string,category:'System'|'Controls'|'Time',capability:Capability['id']|null,
  render:React.ComponentType<{item:Placement}>){
  const minimum=category==='Controls'?255:142
  return {id,name:id,description,category,capability,defaultSize:[minimum+58,152],minimum:[minimum,110],schema:options,render}
}
export const registry={
  'Logical CPUs':feature('Logical CPUs','Logical CPUs · authorized monitor feed','System','system',AdvancedTile),
  'Frequency':feature('Frequency','Frequency · authorized monitor feed','System','system',AdvancedTile),
  'CPU temperature':feature('CPU temperature','CPU temperature · authorized monitor feed','System','system',AdvancedTile),
  'GPU':feature('GPU','GPU · authorized monitor feed','System','system',AdvancedTile),
  'GPU temperature':feature('GPU temperature','GPU temperature · authorized monitor feed','System','system',AdvancedTile),
  'VRAM':feature('VRAM','VRAM · authorized monitor feed','System','system',AdvancedTile),
  'Disk activity':feature('Disk activity','Disk activity · authorized monitor feed','System','system',AdvancedTile),
  'Upload':feature('Upload','Upload · authorized monitor feed','System','system',AdvancedTile),
  'Download':feature('Download','Download · authorized monitor feed','System','system',AdvancedTile),
  'Charging':feature('Charging','Charging · authorized monitor feed','System','system',AdvancedTile),
  'Discharge':feature('Discharge','Discharge · authorized monitor feed','System','system',AdvancedTile),
  'Thermals':feature('Thermals','Thermals · authorized monitor feed','System','system',AdvancedTile),
  'Uptime':feature('Uptime','Uptime · authorized monitor feed','System','system',AdvancedTile),
  'Top processes':feature('Top processes','Top processes · authorized monitor feed','System','system',AdvancedTile),
  'Alerts':feature('Alerts','Alerts · authorized monitor feed','System','system',AdvancedTile),
  'CPU history':feature('CPU history','CPU history · authorized monitor feed','System','system',AdvancedTile),
  'Computers':feature('Computers','Computers · authorized monitor feed','System','system',AdvancedTile),
  CPU:feature('CPU','Processor activity','System','system',MetricTile),
  RAM:feature('RAM','Memory utilization','System','system',MetricTile),
  Battery:feature('Battery','Laptop charge','System','system',MetricTile),
  Storage:feature('Storage','Free disk space','System','system',MetricTile),
  Network:feature('Network','Download and upload rates','System','system',MetricTile),
  Clock:feature('Clock','Local time and date','Time',null,({item})=><Card style={grow}><Clock large={item.options.wide}/></Card>),
  Volume:feature('Volume','Master audio and mute','Controls','audio',()=><Card><Levels kind="volume"/><Feedback/></Card>),
  Brightness:feature('Brightness','Supported displays','Controls','display',()=><Card><Levels kind="display"/><Feedback/></Card>),
  Media:feature('Media','Session playback and transport','Controls','media',()=><Card><Playback/><Feedback/></Card>)
}

export function Editor(){
  const prefs=useApp(s=>s.profile.prefs.panel),c=useColors()
  const [draft,edit]=useState(prefs.custom)
  return <Screen title="Edit dashboard" sub="Arrange your custom landscape layout.">
    <View style={wrap}><Button title="Save layout" primary disabled={!draft.length} onPress={()=>{
      settings({panel:{...prefs,preset:'Custom',custom:draft}});go('Panel')
    }}/><Button title="Restore defaults" onPress={()=>edit(layout('System Monitor'))}/></View>
    {draft.map((item,i)=>{
      const set=(key:keyof Placement['options'],value:boolean)=>edit(draft.map(x=>x===item?{...x,options:{...x.options,[key]:value}}:x))
      return <Card key={item.id}>
        <View style={row}><View style={grow}><T bold>{item.id}</T><T color={c.sub} size={13}>{registry[item.id].description}</T></View>
          <Button title={'Move '+item.id+' up'} compact icon={ArrowUp} disabled={!i} onPress={()=>edit(move(draft,i,-1))}/>
          <Button title={'Move '+item.id+' down'} compact icon={ArrowDown} disabled={i===draft.length-1} onPress={()=>edit(move(draft,i,1))}/>
          <Button title={'Remove '+item.id} compact icon={X} danger onPress={()=>edit(draft.filter(x=>x!==item))}/>
        </View>
        <Toggle title="Wide tile" on={item.options.wide} change={v=>set('wide',v)}/>
        {(item.id==='RAM'||item.id==='CPU')&&<Toggle title="Activity graph" on={item.options.graph} change={v=>set('graph',v)}/>}
      </Card>
    })}
    <Heading>Add a widget</Heading>
    <View style={wrap}>{ids.filter(id=>!draft.some(x=>x.id===id)).map(id=>
      <Button title={id} key={id} onPress={()=>edit([...draft,{id,options:{graph:true,wide:false}}])}/>)}</View>
  </Screen>
}
export function DisplaySettings(){
  const p=useApp(s=>s.profile.prefs.panel)
  const change=(next:Partial<PanelOptions>)=>settings({panel:{...p,...next}})
  return <Card>
    <Choices items={['System Monitor','Entertainment','Minimal','Performance','Custom'] as const} value={p.preset} set={preset=>change({preset})}/>
    <Button title="Edit custom layout" onPress={()=>go('Editor')}/>
    <Toggle title="Keep awake in Panel" on={p.awake} change={awake=>change({awake})}/>
    <Toggle title="AMOLED night palette" on={p.night} change={night=>change({night})}/>
    <Toggle title="Dim this window" on={p.dim} change={dim=>change({dim})}/>
    <Toggle title="Clock only after two idle minutes" on={p.idle} change={idle=>change({idle})}/>
    <Heading>When disconnected</Heading>
    <Choices items={['Dashboard','Clock','Exit'] as const} value={p.offline} set={offline=>change({offline})}/>
  </Card>
}
export default function Panel(){
  const p=useApp(s=>s.profile.prefs.panel),accent=useApp(s=>s.profile.prefs.accent),c=useColors()
  const state=useApp(s=>s.state)
  const reduced=useApp(s=>s.profile.prefs.reducedMotion)
  const [ticks,step]=useState(0),[idle,rest]=useState(false),[tap,reset]=useState(0)
  const {width}=useWindowDimensions()
  const offline=['offline','revoked','disconnected','unauthorized','error'].includes(state)
  const tiles=React.useMemo(()=>p.preset==='Custom'?p.custom:layout(p.preset),[p.preset,p.custom])
  usePanelStream(tiles,!idle&&!offline)
  useEffect(()=>{
    native.panel(true,p.awake,p.dim)
    return ()=>native.panel(false,false,false)
  },[p.awake,p.dim])
  useEffect(()=>{
    if(offline&&p.offline==='Exit')go('Home')
  },[offline,p.offline])
  useEffect(()=>{const t=setInterval(()=>step(n=>(n+1)%8),60000);return()=>clearInterval(t)},[])
  useEffect(()=>{
    if(!p.idle)return
    const timer=setTimeout(()=>rest(true),120000)
    return ()=>clearTimeout(timer)
  },[tap,p.idle])
  const colors=p.night?palette('AMOLED',accent):c
  return <ThemeContext.Provider value={colors}>
    <StatusBar hidden animated={false}/>
    <View style={{flex:1,backgroundColor:colors.bg,paddingHorizontal:14,paddingVertical:4,transform:reduced?undefined:[{translateX:(ticks%4)-2},{translateY:Math.floor(ticks/2)-2}]}}
      onTouchStart={()=>{rest(false);reset(x=>x+1)}}>
      {!idle&&<View style={{...row,flexWrap:'wrap'}}><View style={grow}><Selector/></View><Updated/>
        <Button title="Monitor" icon={Cpu} compact onPress={()=>go('Monitor')}/>
        <Button title="Panel settings" icon={Settings2} compact onPress={()=>go('Settings')}/>
        <Button title="Exit Panel" icon={LogOut} compact onPress={()=>go('Home')}/>
      </View>}
      {idle||offline&&p.offline==='Clock'?<Pressable style={grow} accessibilityLabel="Show dashboard" onPress={()=>rest(false)}><Clock large/></Pressable>:
        <ScrollView contentContainerStyle={{paddingVertical:6,...wrap,alignItems:'stretch',flexGrow:1}}>
          {tiles.map(item=>{
            const {render:Tile,minimum}=registry[item.id]
            const base=Math.max(minimum[0],Math.floor((width-94)/3)*(item.options.wide?2:1))
            return <View key={item.id} style={{flexGrow:1,flexBasis:base,minHeight:minimum[1],maxWidth:'100%'}}><Tile item={item}/></View>
          })}
        </ScrollView>}
    </View>
  </ThemeContext.Provider>
}
