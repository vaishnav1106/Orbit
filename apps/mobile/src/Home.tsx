import React from 'react'
import {Pressable,View} from 'react-native'
import {Battery,ChevronDown,Cpu,HardDrive,MemoryStick,Monitor,Network,Music2,type LucideIcon} from 'lucide-react-native'
import {Button,Card,Heading,Item,Screen,T,grow,row,useColors} from './ui'
import {connect,go,selected,useApp} from './store'
import {bytes,percent} from './live'
import {Feedback,Levels} from './Controls'
import {Events} from './Devices'

export function Selector(){
  const peer=useApp(selected),state=useApp(s=>s.state),c=useColors()
  return <Pressable accessibilityLabel="Switch computer" accessibilityRole="button" style={{...row,minHeight:48}} onPress={()=>go('Devices')}>
    <Monitor color={c.accent} size={24}/><View style={grow}><T size={18} bold>{peer?.label??'Choose a computer'}</T></View>
    <T color={state==='connected'?c.ok:c.sub}>{state}</T><ChevronDown size={19} color={c.sub}/>
  </Pressable>
}
export function Metric({label,icon:Icon,value,detail,series}:{label:string;icon:LucideIcon;value:string;detail?:string;series?:Array<number|null>}){
  const c=useColors()
  return <Card style={{flexGrow:1,flexBasis:145,padding:14}}>
    <View style={{...row,gap:8}}><Icon color={c.accent} size={18}/><T color={c.sub} bold size={14}>{label}</T></View>
    <T size={25} bold>{value}</T>
    {detail&&<T color={c.sub} size={13}>{detail}</T>}
    {series&&<View style={{flexDirection:'row',height:32,gap:3,alignItems:'flex-end'}}>{series.map((v,i)=>
      <View key={i} style={{flex:1,maxWidth:9,borderRadius:4,height:v==null?0:Math.max(2,v*0.32),backgroundColor:c.accent}}/>)}</View>}
  </Card>
}
export function Updated(){
  const measured=useApp(s=>s.sample?.measured),stale=useApp(s=>s.stale),c=useColors()
  return <T color={stale?c.warn:c.sub} size={13}>{stale?'Reading expired · waiting for fresh data':measured?'Updated '+new Date(measured).toLocaleTimeString():'No live reading'}</T>
}
export default function Home(){
  const c=useColors(),peer=useApp(selected),s=useApp(v=>v.sample),history=useApp(v=>v.history),state=useApp(v=>v.state)
  const hour=new Date().getHours()
  return <Screen title={'Good '+(hour<12?'morning':hour<17?'afternoon':'evening')} sub="Your desktop at a glance">
    <Button title="System monitor" icon={Cpu} onPress={()=>go('Monitor')}/>
    <Card style={{borderColor:c.accent}}>
      <Selector/><Updated/>
      {!peer?<Button primary title="Pair your first computer" onPress={()=>go('Pair')}/>:state==='connected'?
        <Item title="Device details" detail={peer.permissions.includes('telemetry.read')?'System monitoring enabled':'Request telemetry.read on desktop'} onPress={()=>go('Details')}/>:
        <Button title="Reconnect" disabled={peer.revoked||['connecting','authenticating','reconnecting'].includes(state)} onPress={()=>void connect(peer.endpoint)}/>}
    </Card>
    <View style={{flexDirection:'row',gap:10,flexWrap:'wrap'}}>
      <Metric label="Processor" icon={Cpu} value={percent(s?.cpuPercent)} series={history.map(h=>h.cpuPercent)}/>
      <Metric label="Memory" icon={MemoryStick} value={percent(s?.ramPercent)} series={history.map(h=>h.ramPercent)}/>
      <Metric label="Battery" icon={Battery} value={percent(s?.batteryPercent)} detail={s?.charging===true?'Charging':s?.charging===false?'Not charging':'Unavailable'}/>
      <Metric label="Free space" icon={HardDrive} value={bytes(s?.freeBytes)} detail={'of '+bytes(s?.storageBytes)}/>
    </View>
    <Card>
      <Item title="Network" icon={Network} detail={'↓ '+bytes(s?.downBytesPerSecond)+'/s     ↑ '+bytes(s?.upBytesPerSecond)+'/s'}/>
      <Item title="Playback" icon={Music2} detail={s?.playback??'Unavailable'} onPress={()=>go('Media')}/>
    </Card>
    <Heading>Quick controls</Heading>
    <Card><Levels/><Feedback/></Card>
    <Heading>Recent connections</Heading><Events/>
  </Screen>
}
