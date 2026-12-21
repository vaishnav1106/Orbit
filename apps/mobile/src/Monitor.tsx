import React,{useEffect,useState} from 'react'
import {View,Platform} from 'react-native'
import Svg,{Rect} from 'react-native-svg'
import {Client} from '../../../packages/sdk/client'
import {fmt,current,evidence,sections,windows,labels,type Subscription,type Metric,type Section} from '../../../packages/protocol/monitor'
import type {Telemetry} from '../../../packages/protocol'
import {dial,provider,native} from './adapter'
import {Card,Button,Item,Screen,Choices,T,Toggle,useColors,wrap} from './ui'
import {Selector} from './Home'
import {askRange,get,go,selected,sharing,stream,updatePeer,useApp} from './store'
import {metrics,type Placement} from './widgets'
import type {Peer} from './profile'

const readable=(m:Metric)=>m.value==null?labels[m.state]:m.unit==='flag'?m.value?'Yes':'No':fmt(m.value,m.unit)
function useStream(query?:Subscription){
  const state=useApp(s=>s.state),peer=useApp(selected),revision=useApp(s=>s.revision)
  const enabled=state==='connected'&&peer?.identity?.appVersion==='2.0.0-alpha.3'&&peer.permissions.includes('telemetry.read')
  const signature=JSON.stringify(query)
  useEffect(()=>{
    if(!enabled||!query)return
    stream(query)
    return ()=>stream()
  },[enabled,revision,signature,peer?.endpoint.server])
  return enabled
}
function useSeconds(){
  const prefs=useApp(s=>s.profile.prefs),peer=useApp(selected)
  return Math.max(prefs.lowPower?8:2,peer?.refresh??prefs.seconds)
}
function Graph(){
  const series=useApp(s=>s.series),c=useColors()
  if(!series)return <T>Reading source history…</T>
  if(series.denied)return <T>History requires the computer’s history switch and history.read.</T>
  const data=series.points
  if(!data.length)return <T>No retained measurements.</T>
  const top=Math.max(1,...data.map(x=>x.max??0))
  const {from,to}=series.range
  return <Svg height={100} width="100%" viewBox="0 0 300 100" accessibilityLabel={'History · '+data.length+' intervals · peak '+top}>
    {data.map(p=>p.avg==null?null:<Rect key={p.at} x={(p.at-from)*294/(to-from)} y={98-92*Math.max(0,p.avg)/top} height={2+92*Math.max(0,p.avg)/top} width={4} fill={c.accent}/>)}
  </Svg>
}
function Secondary({peer}:{peer:Peer}){
  const [status,set]=useState('connecting'),[sample,read]=useState<Telemetry>()
  const seconds=peer.refresh??8
  const endpoint=peer.endpoint
  useEffect(()=>{
    let closed=false,client:Client|undefined
    void provider(get().profile.prefs.name).then(keys=>{
      if(closed)return
      const next:Client=new Client(keys,dial,()=>native.nonce(),{
        state:s=>{if(!closed){set(s);if(s!=='connected')read(undefined)}},
        compare:()=>{},stale:()=>{if(!closed)read(undefined)},
        message:m=>{
          if(closed)return
          if(m.type==='session'||m.type==='permission.update'){
            read(undefined)
            const grants=m.type==='session'?m.payload.permissions:m.payload
            if(grants.includes('telemetry.read'))next.subscribe(Math.max(seconds,5))
            else set('Permission required')
          }
          if(m.type==='telemetry.update'||m.type==='telemetry.snapshot')read(m.payload)
        }
      },()=>[],{uuid:()=>native.uuid(),retry:()=>get().profile.prefs.auto})
      client=next;next.resume(endpoint)
    }).catch(()=>{if(!closed)set('unavailable')})
    return ()=>{closed=true;client?.close()}
  },[endpoint.server,seconds])
  return <Item title={peer.label+' · '+status} detail={sample?'CPU '+fmt(sample.cpuPercent,'%')+' · RAM '+fmt(sample.ramPercent,'%')+' · Battery '+fmt(sample.batteryPercent,'%')+' · '+new Date(sample.measured).toLocaleTimeString():'Last seen '+new Date(peer.last).toLocaleString()}/>
}
function Others(){
  const profile=useApp(s=>s.profile),online=useApp(s=>s.state==='connected')
  const peers=profile.peers.filter(p=>p.watch&&!p.revoked&&p.endpoint.server!==profile.preferred).slice(0,3)
  return <Card><T bold>Other computers</T>{online&&peers.length?peers.map(p=><Secondary key={p.endpoint.server} peer={p}/>):<T>Enable background cards on a computer’s Monitor page to compare it here while connected.</T>}</Card>
}
export function usePanelStream(tiles:Placement[],visible:boolean){
  const seconds=useSeconds()
  const peer=useApp(selected)
  const keys=tiles.map(t=>t.id)
  const ids=Array.from(new Set(keys.flatMap(k=>metrics[k as keyof typeof metrics]??[]))).slice(0,16)
  const top=keys.includes('Top processes'),alerts=keys.includes('Alerts'),history=keys.includes('CPU history')
  const enabled=useStream(visible&&(ids.length||top||alerts||history)?{section:'Overview',seconds,offset:0,ids,top,alerts}:undefined)
  const revision=useApp(s=>s.revision)
  useEffect(()=>{
    if(!history||!enabled||!visible||!peer?.permissions.includes('history.read'))return
    function read(){const to=Date.now();askRange({metric:'cpu.load',from:to-3600000,to})}
    read()
    const timer=setInterval(read,60000)
    return ()=>clearInterval(timer)
  },[enabled,history,visible,revision,peer?.endpoint.server])
}
export function AdvancedTile({item}:{item:Placement}){
  const p=useApp(s=>s.packet),series=useApp(s=>s.series)
  if(item.id==='Computers')return <Others/>
  const ids=metrics[item.id as keyof typeof metrics] as string[]
  return <Card><T bold>{item.id}</T>
    {item.id==='CPU history'?<><T>Last hour · {series?.points.length??0} intervals</T><Graph/></>:
      item.id==='Alerts'?<T>{p?.alerts.filter(a=>a.status==='Active').map(a=>a.text).join(' · ')||'No active alerts received'}</T>:
      item.id==='Top processes'?<T>{p?.tasks.map(t=>t.name+' '+fmt(t.cpu,'%')).join('\n')||'Needs process access'}</T>:
      ids.map(k=>{const m=p?.items.find(x=>x.id===k);return <T size={ids.length===1?22:14} key={k}>{ids.length===1?'':(m?.name??k)+' · '}{m?readable(current(m)):'Unavailable'}</T>})}
  </Card>
}
export default function Monitor(){
  const peer=useApp(selected),state=useApp(s=>s.state),packet=useApp(s=>s.packet),series=useApp(s=>s.series)
  const [section,select]=useState<Section>('Overview'),[offset,page]=useState(0),[window,set]=useState<string>('1 hour')
  const [metric,pick]=useState<Metric>(),[now,tick]=useState(Date.now())
  const seconds=useSeconds(),revision=useApp(s=>s.revision)
  const enabled=useStream({section,seconds,offset,alerts:!!peer?.permissions.includes('alerts.read')})
  useEffect(()=>{const t=setInterval(()=>tick(Date.now()),3000);return ()=>clearInterval(t)},[])
  useEffect(()=>{pick(undefined)},[revision,section,offset])
  function history(m:Metric,w:string){
    pick(m)
    const to=Date.now(),duration=windows.find(([label])=>label===w)?.[1]??3600000
    askRange({metric:m.id,from:to-duration,to})
  }
  const stale=packet&&now-packet.at>Math.max(seconds*2500,18000)
  return <Screen title="System monitor" sub="Live readings from your selected computer">
    <Selector/>
    {!peer||state!=='connected'?<Button title="Connect a computer" onPress={()=>go('Devices')}/>:<>
      <Choices items={sections} value={section} set={x=>{select(x);page(0)}}/>
      {!enabled?<Card><T>Requires an alpha.3 desktop and device.read and telemetry.read access.</T><Button title="Review permissions" onPress={()=>go('Access')}/></Card>:
        !packet?<T>Waiting for remote measurements…</T>:packet.denied?<Card><T>Access restricted. Review the device grants and the desktop monitoring privacy switches.</T><Button title="Review permissions" onPress={()=>go('Access')}/></Card>:
        stale?<T>Stale readings · reconnecting…</T>:<>
          <T>Updated {new Date(packet.at).toLocaleTimeString()} · {packet.total} readings</T>
          {!packet.total&&<T>No available readings yet. Check the source device’s hardware support and enabled categories.</T>}
          {section==='History'&&<Card><Choices items={windows.map(([k])=>k)} value={window} set={w=>{set(w);if(metric)history(metric,w)}}/>
            <T>Select a reading below.</T>{metric&&<><Graph/>{series&&<T>{evidence(metric,series.points,series.range)}</T>}</>}</Card>}
          <View style={wrap}>{packet.items.map(row=>{
            const m=current(row)
            return <Card key={m.id} style={{flexBasis:155,flexGrow:1}}><Item title={m.name} detail={m.component+' · '+readable(m)} onPress={section==='History'?()=>history(m,window):undefined}/><T small>{m.source} · {m.quality}</T></Card>
          })}</View>
          {packet.tasks.map(t=><Card key={t.pid}><Item title={t.name+' · PID '+t.pid} detail={fmt(t.cpu,'%')+' CPU · '+fmt(t.bytes,'B')+' RAM · '+(t.threads??'—')+' threads'}/></Card>)}
          {packet.alerts.filter(a=>section==='Alerts'||section==='Overview'&&a.status==='Active').map(a=><Card key={a.id}><Item title={a.severity+' · '+a.status} detail={a.text+' · '+new Date(a.at).toLocaleString()}/></Card>)}
          <View style={wrap}>{!!offset&&<Button title="Previous" onPress={()=>page(offset-10)}/>}{packet.total>offset+10&&<Button title="Next" onPress={()=>page(offset+10)}/>}</View>
        </>}
      <Card><T bold>Preferences for {peer.label}</T><Choices items={['2 s','5 s','8 s','10 s']} value={seconds+' s'} set={v=>updatePeer(peer.endpoint.server,{refresh:parseInt(v,10)})}/>
        <Toggle title="Show this computer alongside others" on={!!peer.watch} change={watch=>updatePeer(peer.endpoint.server,{watch})}/>
        {peer.permissions.includes('phone.share')&&<><Toggle title="Share this phone while connected" on={!!peer.sharing} change={sharing}/>
          <T small>Shares model, software versions, battery, thermal state and connection type{Platform.OS==='android'?', uptime, memory, storage and network totals':''} with this computer only.</T></>}
      </Card><Others/>
    </>}
  </Screen>
}
