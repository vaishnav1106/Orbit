import {type Capability,type Command,type Sessions,type Telemetry,telemetry,capabilities} from '../../../packages/protocol'
import type {Target} from '../../../packages/sdk'
import type {SystemMonitor} from '../system/monitor'
import type {MediaSessions} from '../media/sessions'

type Control=Sessions[number]['controls'][number]
const actions=['play','pause','previous','next'] as const
const fresh=(at=0,period=10000)=>at>0&&Date.now()>=at&&Date.now()-at<=period

// Read only the existing caches. Never forward the native snapshot or media metadata.
export function desktopTarget(device:string,monitor:Pick<SystemMonitor,'snapshot'|'setAudio'|'setBrightness'>,
  media:Pick<MediaSessions,'state'|'control'|'measured'>):Target{
  const sessions=():Sessions|null=>fresh(media.measured,55000)&&media.state?
    media.state.slice(0,24).map(s=>({id:s.id,status:s.status,controls:actions.filter(a=>s.capabilities.includes(a))})):null
  function describe():Capability[]{
    const s=monitor.snapshot, current=fresh(s.at), players=sessions()
    const outputs=Math.min(64,s.displays?.length??0)
    const feature=(id:Capability['id'],available:boolean,operations:Capability['operations'],
      permissions:Capability['permissions'],limitation:string,stale=false):Capability=>({
        id,available,state:available?'ready':stale?'stale':'unavailable',operations:available?operations:[],permissions,limitation
      })
    return capabilities.parse([
      feature('system',current&&s.memory!==null,['system.snapshot'],['telemetry.read'],'Only aggregate metrics',!current),
      feature('audio',current&&!!s.audio,['audio.mute','audio.volume'],['audio.control'],'Default output only',!current),
      {...feature('display',current&&outputs>0,['display.brightness'],['display.control'],'Windows WMI or DDC/CI',!current),
        configuration:{outputs:current?outputs:0}},
      feature('media',!!players,['media.list',...actions.filter(a=>players?.some(p=>p.controls.includes(a))).map(a=>`media.${a}` as const)],
        ['media.read','media.control'],'Controls vary by session',!!media.measured&&!fresh(media.measured,55000)),
      feature('gpu',false,[],[],'No verified GPU utilization provider')
    ])
  }
  function snapshot(includeMedia:boolean,levels?:{audio:boolean;display:boolean}):Telemetry{
    const s=monitor.snapshot, current=fresh(s.at)
    const volumes=fresh(s.drivesAt,90000)?s.drives?.flatMap(v=>v.capacity?[v.capacity]:[]):null
    const players=includeMedia?sessions():null
    const link=current&&s.network?.connected?s.network:null
    return telemetry.parse({
      ...(levels?.audio&&current&&s.audio?{audio:{level:s.audio.volume,muted:s.audio.muted}}:{}),
      ...(levels?.display&&current&&s.displays?{brightness:s.displays.slice(0,64).map(d=>d.brightness)}:{}),
      device,measured:s.at,stale:!current,storageAt:volumes?.length?s.drivesAt:null,mediaAt:players?media.measured:null,
      cpuPercent:current?s.cpu:null,ramPercent:current?s.memory?.percent??null:null,uptimeSeconds:current?s.uptime:null,
      batteryPercent:current?s.battery?.percent??null:null,charging:current?s.battery?.charging??null:null,
      storageBytes:volumes?.length?volumes.reduce((t,v)=>t+v.total,0):null,
      freeBytes:volumes?.length?volumes.reduce((t,v)=>t+v.available,0):null,
      downBytesPerSecond:link?.down??null,upBytesPerSecond:link?.up??null,
      playback:players?.find(p=>p.status==='Playing')?.status??players?.[0]?.status??null,
      available:describe().filter(c=>c.available&&(includeMedia||c.id!=='media')).map(c=>c.id)
    })
  }
  async function execute(c:Command,signal:AbortSignal){
    if(signal.aborted)return false
    if(c.action==='media.list')return sessions()??false
    if('sessionId' in c){
      const action=c.action.slice(6) as Control
      if(!sessions()?.some(s=>s.id===c.sessionId&&s.controls.includes(action)))return false
      return await media.control({id:c.sessionId,action},signal)&&!signal.aborted
    }
    if(!fresh(monitor.snapshot.at))return false
    if(c.action==='audio.volume')return await monitor.setAudio('volume',c.level,signal)&&!signal.aborted&&monitor.snapshot.audio?.volume===c.level
    if(c.action==='audio.mute')return await monitor.setAudio('mute',c.muted,signal)&&!signal.aborted&&monitor.snapshot.audio?.muted===c.muted
    if(c.action==='display.brightness'){
      const id=monitor.snapshot.displays?.[c.output]?.id
      if(!id||!await monitor.setBrightness(id,c.level,signal))return false
      return !signal.aborted&&monitor.snapshot.displays?.find(s=>s.id===id)?.brightness===c.level
    }
    return false
  }
  return {capabilities:describe,snapshot,execute}
}
