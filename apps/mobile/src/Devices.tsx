import React,{useState} from 'react'
import {Alert,View} from 'react-native'
import {ChevronDown,Monitor,Plus,ShieldCheck,Wifi,Trash2,Unplug} from 'lucide-react-native'
import {permissions,type Permission} from '../../../packages/protocol'
import {transport,type Peer} from './profile'
import {connect,disconnect,go,remove,rename,request,selected,useApp} from './store'
import {Button,Card,Field,Heading,Item,Screen,T,Toggle,grow,row,useColors,wrap} from './ui'
import {bytes,percent,uptime} from './live'

export function Events(){
  const events=useApp(s=>s.profile.events),all=useApp(s=>s.page==='History'),c=useColors()
  return <Card>{events.length===0?<T color={c.sub}>No connection events yet.</T>:events.slice(0,all?50:3).map((event,i)=>
    <View key={event.at+'-'+i} style={row}><View style={grow}><T>{event.event}</T></View><T size={12} color={c.sub}>{new Date(event.at).toLocaleString()}</T></View>)}</Card>
}
function StatusCard({peer}:{peer:Peer}){
  const id=peer.endpoint.server,c=useColors()
  const state=useApp(s=>s.target===id?s.state:'disconnected'),online=state==='connected'
  const sample=useApp(s=>s.target===id?s.sample:undefined)
  const selectedNow=useApp(s=>s.profile.preferred===id)
  return <Card style={selectedNow?{borderColor:c.accent}:undefined}>
    <View style={row}><Monitor color={c.accent} size={26}/><View style={grow}>
      <T bold size={19}>{peer.label}</T><T size={13} color={c.sub}>{peer.identity?.platform??'Desktop'} · {peer.identity?.type??'computer'} · {transport(peer.endpoint.host)} {peer.identity?.appVersion}</T>
    </View><T color={peer.revoked?c.bad:online?c.ok:c.sub}>{peer.revoked?'Revoked':state}</T></View>
    <T size={14} color={c.sub}>{online?'Battery '+percent(sample?.batteryPercent)+'   ·   ':''}Last seen {new Date(peer.last).toLocaleString()}</T>
    <T size={13} color={c.sub}>{peer.features.filter(f=>f.available).map(f=>f.id).join('  ·  ')||'Capabilities unavailable'}</T>
    <View style={wrap}>
      {online?<Button icon={Unplug} title="Disconnect" onPress={disconnect}/>:<Button primary title={selectedNow?'Reconnect':'Switch here'} disabled={peer.revoked} onPress={()=>void connect(peer.endpoint)}/>}
      {selectedNow&&<Button title="Details" onPress={()=>go('Details')}/>}
      <Button compact icon={Trash2} danger title={'Forget '+peer.label} onPress={()=>Alert.alert('Forget '+peer.label+'?','You will need to pair again. Revoke or remove this phone on the desktop too.',[
        {text:'Cancel'},{text:'Forget',style:'destructive',onPress:()=>remove(id)}])}/>
    </View>
  </Card>
}
function Access({peer}:{peer:Peer}){
  const [chosen,set]=useState<Permission[]>(peer.permissions),c=useColors()
  const online=useApp(s=>s.state==='connected')
  return <Screen title="Device access" sub={peer.label}>
    <Card><T bold>Granted by the desktop</T><T color={c.sub}>{peer.permissions.join('   ·   ')||'No permissions granted'}</T></Card>
    <Heading>Request a change</Heading>
    <Card>{permissions.map(p=><Toggle key={p} title={p} on={chosen.includes(p)} change={on=>set(on?[...chosen,p]:chosen.filter(x=>x!==p))}/>)}
      <T color={c.sub}>A request adds an event on the desktop. The owner must open Devices → Permissions and save the new grants there.</T>
      <Button primary title="Request review" disabled={!online} onPress={()=>{request(chosen);go('Details')}}/></Card>
  </Screen>
}
function Details({peer}:{peer:Peer}){
  const [label,set]=useState(peer.label),[expand,show]=useState(false)
  const s=useApp(v=>v.sample),c=useColors()
  return <Screen title={peer.label} sub={peer.identity?.platform??'ORBIT desktop'}>
    <Card><Field accessibilityLabel="Local name" value={label} onChangeText={set} maxLength={48}/>
      <Button title="Rename on this phone" onPress={()=>rename(peer.endpoint.server,label)}/></Card>
    <Card>
      <Item title="CPU and memory" detail={percent(s?.cpuPercent)+' CPU   ·   '+percent(s?.ramPercent)+' RAM'}/>
      <Item title="Battery" detail={percent(s?.batteryPercent)+(s?.charging===true?' · Charging':s?.charging===false?' · Not charging':'')}/>
      <Item title="Storage" detail={bytes(s?.freeBytes)+' free of '+bytes(s?.storageBytes)}/>
      <Item title="Network" detail={'↓ '+bytes(s?.downBytesPerSecond)+'/s     ↑ '+bytes(s?.upBytesPerSecond)+'/s'}/>
      <Item title="Uptime" detail={uptime(s?.uptimeSeconds)}/>
      <Item title="Playback" detail={s?.playback??'Unavailable'}/>
    </Card>
    <Card><Item title="Permissions" detail={peer.permissions.length+' granted'} icon={ShieldCheck} onPress={()=>go('Access')}/>
      <Item title="Connection diagnostics" icon={Wifi} onPress={()=>go('Diagnostics')}/>
      <Button title="Capabilities" icon={ChevronDown} onPress={()=>show(!expand)}/>
      {expand&&(peer.features.length?peer.features.map(f=><Item key={f.id} title={f.id+' · '+f.state} detail={f.operations.join(', ')||f.limitation}/>):<T color={c.sub}>Requires device.read</T>)}
    </Card>
  </Screen>
}
export default function Devices(){
  const page=useApp(s=>s.page),peers=useApp(s=>s.profile.peers),peer=useApp(selected),state=useApp(s=>s.state)
  if(page==='History')return <Screen title="Connection events"><Events/></Screen>
  if(peer&&page==='Access')return <Access key={peer.permissions.join()} peer={peer}/>
  if(peer&&page==='Details')return <Details peer={peer}/>
  if(page==='Diagnostics')return <Screen title="Diagnostics" sub={state}>
    {peer&&<Card><Item title={peer.label} detail={peer.endpoint.server}/>
      <Item title={transport(peer.endpoint.host)+' · TLS 1.3 · protocol v1'} detail={peer.endpoint.host+' · TCP '+peer.endpoint.port}/>
      <Item title="Last seen" detail={new Date(peer.last).toLocaleString()}/></Card>}
    <Card><T>Check that access is enabled, both devices use the approved network and your clocks agree. Re-pair if the adapter address changed.</T></Card>
    <Events/>
  </Screen>
  return <Screen title="Devices" sub="Use one active computer at a time.">
    <Button primary title="Pair new device" icon={Plus} onPress={()=>go('Pair')}/>
    {peers.length?peers.map(p=><StatusCard key={p.endpoint.server} peer={p}/>):<Card><T bold>No paired computers</T><T>Use a private network and open Devices on ORBIT Desktop. No public port is needed.</T></Card>}
  </Screen>
}
