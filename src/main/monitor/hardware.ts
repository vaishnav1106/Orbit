import {createHash} from 'node:crypto'
import type {Group,Metric} from '../../../packages/protocol/monitor'
import type {SystemSnapshot} from '../../shared/system'
import {fields} from '../system/metrics'
import {difference,health,type Job} from './schedule'

type Row=Record<string,unknown>
export const list=(x:unknown,limit=128):Row[]=>Array.isArray(x)?x.slice(0,limit).map(fields):[]
const rows=(x:unknown,limit=64)=>list(fields(x).rows,limit)
const reason=(x:unknown):Metric['state']=>{
  const s=fields(x).status
  return s==='denied'||s==='error'||s==='unsupported'?s:'unavailable'
}
export const number=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null
const n=(x:unknown)=>number(x)??NaN
const str=(x:unknown)=>typeof x==='string'?x.trim().replace(/[\u0000-\u001f]/g,' ').slice(0,90):''
const tag=(x:unknown)=>createHash('sha256').update(String(x)).digest('hex').slice(0,12)
const asMB=(x:unknown)=>n(x)*1048576
const capacity=(x:unknown)=>n(x)>0&&n(x)<4294967295?n(x):null
const validTemp=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)&&x>-80&&x<260?x:null

export function batch(device:string,at:number,ttl:number,source:string){
  const items:Metric[]=[]
  function add(category:Group,id:string,name:string,value:unknown,unit='',quality:Metric['quality']='reported',
    fail:Metric['state']='unsupported',origin=source){
    if(items.length>=800)return
    const v=typeof value==='number'&&Number.isFinite(value)&&!(unit==='%'&&(value<0||value>100))?value:str(value)||null
    const component=id.split('.').slice(0,-1).join('.')
    items.push({version:1,device,component,id,name:name.slice(0,80),value:v,unit,at,ttl,category,source:origin,
      quality:v==null?'unknown':quality,state:v==null?fail:quality==='estimated'?'estimated':'available',
      ...(v==null&&fail==='error'?{error:'Provider did not return a valid measurement'}:{})})
  }
  return {items,add}
}

export class Hardware {
  private inventory:Row={}
  private io:Row={}
  private previous=new Map<string,{row:Row;at:number;since:number}>()
  private sets=new Map<string,Metric[]>()
  constructor(readonly device:string){}
  reset(){this.io={};this.previous.clear();this.sets.clear();this.inventory={}}
  get metrics(){return [...this.sets.values()].flat()}
  basic(s:SystemSnapshot,raw:Row,ttl=12000){
    const {items,add}=batch(this.device,s.at,ttl,'Windows')
    add('CPU','cpu.load','Processor load',s.cpu,'%','derived','unavailable','OS time deltas')
    add('CPU','cpu.idle','Idle',s.cpu==null?null:100-s.cpu,'%','derived')
    add('CPU','cpu.frequency','Current reported clock',s.frequency,'MHz','reported','unsupported','Processor power API')
    add('CPU','cpu.logical','Logical processors',s.logical||null)
    add('CPU','system.uptime','Uptime',s.uptime,'s')
    s.cores.slice(0,256).forEach((v,i)=>add('CPU','core.'+i+'.load','Logical CPU '+i,v,'%','derived','unavailable','OS time deltas'))
    add('Memory','memory.load','Memory use',s.memory?.percent,'%','derived')
    add('Memory','memory.used','Used physical',s.memory?.used,'B','derived')
    add('Memory','memory.free','Available physical',s.memory?.available,'B')
    add('Memory','memory.total','Total physical',s.memory?.total,'B')
    add('Memory','memory.commit','Committed',s.commit?.used,'B')
    add('Memory','memory.limit','Commit limit',s.commit?.limit,'B')
    add('Memory','memory.cache','System cache',fields(raw.commit).cache,'B')
    add('Memory','memory.pressure','Commit pressure',100*n(s.commit?.used)/n(s.commit?.limit),'%','derived')
    const b=s.battery
    add('Battery','battery.present','Battery present',b?b.present?'Yes':'No':null)
    add('Battery','battery.level','Charge',b?.percent,'%')
    add('Battery','battery.charging','Charging',b?.charging==null?null:Number(b.charging),'flag')
    add('Battery','battery.ac','AC power',b?.ac==null?null:Number(b.ac),'flag')
    add('Battery','battery.runtime','Remaining runtime',b?.seconds,'s','estimated')
    add('Battery','battery.untilFull','Time to full',null,'s')
    const net=s.network
    add('Network','network.connected','Connected',net?Number(net.connected):null,'flag')
    add('Network','network.down','Active route ↓',net?.connected?net.down:null,'B/s','derived','unavailable')
    add('Network','network.up','Active route ↑',net?.connected?net.up:null,'B/s','derived','unavailable')
    const next=new Map<string,{row:Row;at:number;since:number}>()
    for(const row of list(raw.interfaces,48)){
      const id='adapter.'+tag(row.id), prior=this.previous.get(id)
      const delta=prior?s.at-prior.at:0, same=prior?.row.up&&row.up&&delta>0&&delta<=60000
      const since=same?prior!.since:s.at
      next.set(id,{row,at:s.at,since})
      const label=str(row.name)
      add('Network',id+'.name','Interface',label)
      add('Network',id+'.type','Type',row.type)
      add('Network',id+'.connected','Connected',Number(!!row.up),'flag')
      add('Network',id+'.speed','Link speed',row.up&&n(row.speed)>0?n(row.speed)/1e6:null,'Mbps')
      add('Network',id+'.duration','Observed connection',row.up?(s.at-since)/1000:null,'s','derived')
      for(const [k,title] of [['received','Received'],['sent','Sent'],['incoming','Unicast in'],['outgoing','Unicast out'],['errors','Packet errors']]){
        const bytes=k==='received'||k==='sent'
        add('Network',id+'.'+k,title,number(row[k]),bytes?'B':'count')
        if(bytes)add('Network',id+'.'+(k==='sent'?'up':'down'),k==='sent'?'Upload':'Download',
          same?difference(n(prior!.row[k]),n(row[k]),delta):null,'B/s','derived','unavailable')
      }
    }
    this.previous=next
    this.sets.set('basic',items)
    if(s.drivesAt&&this.sets.get('volumes')?.[0]?.at!==s.drivesAt){
      const volumes=batch(this.device,s.drivesAt,125000,'DriveInfo')
      const free=s.drives?.flatMap(d=>d.capacity?[d.capacity.available]:[])
      volumes.add('Storage','storage.free','Free across mounted volumes',free?.length?free.reduce((a,b)=>a+b,0):null,'B')
      for(const d of s.drives??[]){
        const key='volume.'+tag(d.id)
        volumes.add('Storage',key+'.mount','Volume',d.id)
        volumes.add('Storage',key+'.label','Local label',d.label)
        volumes.add('Storage',key+'.free','Free',d.capacity?.available,'B')
        volumes.add('Storage',key+'.used','Used',d.capacity?.used,'B')
        volumes.add('Storage',key+'.size','Capacity',d.capacity?.total,'B')
        volumes.add('Storage',key+'.load','Space used',d.capacity?.percent,'%','derived')
      }
      this.sets.set('volumes',volumes.items)
    }
  }

  accept(job:Exclude<Job,'processes'>,payload:unknown,s:SystemSnapshot,at=Date.now()){
    const raw=fields(payload)
    const {add,items}=batch(this.device,at,{inventory:28800000,activity:18000,sensors:45000,power:90000}[job],'Windows WMI')
    if(job==='inventory'){
      this.inventory=raw
      const h=s.hardware
      for(const [k,label,v] of [['maker','Manufacturer',h?.manufacturer],['model','Model',h?.model],['os','Operating system',h?.windows],['arch','Architecture',h?.architecture],['cpu','Processor',h?.processor]] as const)
        add('Hardware','system.'+k,label,v)
      const cpu=rows(raw.processors)[0]??{}
      add('CPU','cpu.model','Model',cpu.Name??h?.processor)
      add('CPU','cpu.vendor','Manufacturer',h?.vendor??cpu.Manufacturer)
      add('CPU','cpu.cores','Physical cores',h?.cores??cpu.NumberOfCores)
      add('CPU','cpu.max','Maximum reported clock',capacity(cpu.MaxClockSpeed),'MHz')
      add('CPU','cpu.base','Advertised base frequency',null,'MHz')
      for(const level of ['L2','L3'])add('CPU','cpu.'+level,level+' cache',n(capacity(cpu[level+'CacheSize']))*1024,'B')
      const modules=rows(raw.modules)
      add('Hardware','ram.count','Memory modules',modules.length||null)
      modules.forEach((m,i)=>{
        const id='module.'+i
        const kind:Record<number,string>={24:'DDR3',26:'DDR4',29:'LPDDR3',30:'LPDDR4',34:'DDR5',35:'LPDDR5'}
        add('Hardware',id+'.type','Memory technology',kind[n(m.SMBIOSMemoryType)])
        add('Hardware',id+'.capacity','Module capacity',m.Capacity,'B')
        add('Hardware',id+'.speed','Configured speed',capacity(m.ConfiguredClockSpeed),'MHz')
        add('Hardware',id+'.vendor','Module maker',m.Manufacturer)
      })
      rows(raw.board).forEach((m,i)=>add('Hardware','board.'+i+'.model','Motherboard',[m.Manufacturer,m.Product].join(' ')))
      rows(raw.bios).forEach((m,i)=>add('Hardware','bios.'+i+'.version','Firmware',[m.Manufacturer,m.SMBIOSBIOSVersion].join(' ')))
      list(raw.screens).forEach((m,i)=>add('Hardware','screen.'+i+'.mode',m.primary?'Primary display':'Display',m.width+' × '+m.height))
      const drivers=rows(raw.graphics),adapters=list(raw.adapters)
      for(const [i,a] of (adapters.length?adapters:drivers).entries()){
        const id='gpu.'+i,driver=drivers.find(d=>d.Name===a.name)??(adapters.length?{}:a)
        add('Hardware',id+'.model','Graphics adapter',a.name??a.Name)
        add('GPU',id+'.model','Graphics adapter',a.name??a.Name)
        add('GPU',id+'.vendor','Manufacturer',driver.AdapterCompatibility)
        add('GPU',id+'.driver','Driver',driver.DriverVersion)
        add('GPU',id+'.dedicated','Dedicated video capacity',a.dedicated,'B','reported','unsupported','DXGI')
        add('GPU',id+'.shared','Shared system limit',a.shared,'B','reported','unsupported','DXGI')
        add('GPU',id+'.class','Integrated or discrete',null)
      }
      const bus:Record<number,string>={7:'USB',8:'RAID',10:'SAS',11:'SATA',14:'Virtual',15:'File backed',16:'Spaces',17:'NVMe'}
      const media:Record<number,string>={3:'HDD',4:'SSD',5:'Storage class memory'}
      for(const disk of rows(raw.disks)){
        if(!/^\d+$/.test(String(disk.DeviceId)))continue
        const id='disk.'+disk.DeviceId
        add('Hardware',id+'.model','Physical drive',disk.FriendlyName)
        add('Storage',id+'.model','Physical drive',disk.FriendlyName)
        add('Storage',id+'.bus','Interface',bus[n(disk.BusType)])
        add('Storage',id+'.medium','Medium',media[n(disk.MediaType)])
        add('Storage',id+'.capacity','Physical capacity',disk.Size,'B')
        add('Storage',id+'.health','Health · 0 normal, 1 warning, 2 unhealthy',[0,1,2].includes(n(disk.HealthStatus))?disk.HealthStatus:null,'code')
      }
      for(const [i,design] of rows(raw.design).entries()){
        const match=(k:string)=>rows(raw[k]).find(x=>x.InstanceName===design.InstanceName)
        const full=capacity(match('full')?.FullChargedCapacity),rated=capacity(design.DesignedCapacity)
        const id='pack.'+i
        add('Hardware',id+'.design','Design capacity',rated,'mWh')
        add('Battery',id+'.design','Design capacity',rated,'mWh')
        add('Battery',id+'.full','Full charge capacity',full,'mWh')
        add('Battery',id+'.health','Capacity health',health(n(full),n(rated)),'%','estimated')
        add('Battery',id+'.cycles','Reported cycle count',capacity(match('cycles')?.CycleCount))
      }
    }
    if(job==='activity'){
      const previous=this.io
      this.io=raw
      const elapsed=n(raw.ticks)-n(previous.ticks)
      for(const d of rows(raw.disks)){
        const index=str(d.Name).match(/^\d+/)?.[0]
        if(!index)continue
        const id='disk.'+index
        const old=rows(previous.disks).find(r=>r.Name===d.Name)
        const delta=(key:string)=>n(d[key])-n(old?.[key])
        for(const [k,label,field,unit] of [['read','Read','DiskReadBytesPersec','B/s'],['write','Write','DiskWriteBytesPersec','B/s'],['reads','Reads','DiskReadsPersec','IOPS'],['writes','Writes','DiskWritesPersec','IOPS']])
          add('Storage',id+'.'+k,label,difference(n(old?.[field]),n(d[field]),elapsed),unit,'derived','unavailable','Windows performance counters')
        const idle=100*delta('PercentIdleTime')/delta('Timestamp_Sys100NS')
        add('Storage',id+'.activity','Disk activity',elapsed>0&&elapsed<=60000&&idle>=0?Math.max(0,100-idle):null,'%','derived','unavailable')
        const count=delta('AvgDisksecPerTransfer_Base'),time=delta('AvgDisksecPerTransfer')
        add('Storage',id+'.latency','Mean transfer latency',count>0&&time>=0&&elapsed<=60000?1000*time/n(d.Frequency_PerfTime)/count:null,'ms','derived','unavailable')
      }
      const adapters=list(this.inventory.adapters)
      if(!adapters.length)add('GPU','gpu.0.load','GPU activity',null,'%')
      for(const [i,a] of adapters.entries()){
        const id='gpu.'+i, matches=(r:Row)=>!!a.token&&str(r.Name).toLowerCase().includes(String(a.token))
        const memory=rows(raw.graphics).find(matches)
        const engines=new Map<string,number>()
        for(const e of rows(raw.engines,1024).filter(matches)){
          const key=str(e.Name).match(/eng_(\d+)_engtype_(.+)/i)
          if(!key||number(e.UtilizationPercentage)==null)continue
          const name=key[1]+' '+key[2]
          engines.set(name,Math.min(100,(engines.get(name)??0)+n(e.UtilizationPercentage)))
        }
        add('GPU',id+'.load','Busiest GPU engine',engines.size?Math.max(...engines.values()):null,'%','derived',reason(raw.engines),'GPU Engine counters')
        add('GPU',id+'.vram','Dedicated in use',memory?.DedicatedUsage,'B','reported',reason(raw.graphics))
        const free=n(a.dedicated)-n(memory?.DedicatedUsage)
        add('GPU',id+'.free','Dedicated capacity less usage',free>=0?free:null,'B','derived')
        add('GPU',id+'.sharedUsed','Shared in use',memory?.SharedUsage,'B')
        for(const [k,v] of engines)add('GPU',id+'.engine'+tag(k),'Engine '+k,v,'%','derived')
      }
    }
    if(job==='power'){
      const pages=rows(raw.pages)
      for(const [k,label] of [['CurrentUsage','Page file used'],['AllocatedBaseSize','Allocated page files']])
        add('Memory','page.'+k,label,pages.length?pages.reduce((s,p)=>s+asMB(p[k]),0):null,'B','reported',reason(raw.pages))
      for(const [i,pack] of rows(raw.packs).entries()){
        const id='battery.'+i
        for(const [k,label,unit] of [['RemainingCapacity','Remaining capacity','mWh'],['Voltage','Voltage','mV'],['ChargeRate','Charge rate','mW'],['DischargeRate','Discharge rate','mW']])
          add('Battery',id+'.'+k,label,n(pack[k])<4294967295?pack[k]:null,unit)
        const temp=rows(raw.temperatures).find(x=>x.InstanceName===pack.InstanceName)
        add('Thermal',id+'.temperature','Battery temperature',validTemp(n(temp?.Temperature)/10-273.15),'°C','measured',reason(raw.temperatures))
      }
    }
    if(job==='sensors'){
      for(const d of rows(raw.drives)){
        if(!/^\d+$/.test(String(d.DeviceId)))continue
        const id='disk.'+d.DeviceId
        add('Thermal',id+'.temperature','Drive temperature',validTemp(capacity(d.Temperature)),'°C')
        add('Storage',id+'.wear','Drive wear',d.Wear,'%')
        add('Storage',id+'.readErrors','Uncorrected read errors',d.ReadErrorsUncorrected,'count')
        add('Storage',id+'.writeErrors','Uncorrected write errors',d.WriteErrorsUncorrected,'count')
      }
      if(!rows(raw.drives).length)add('Storage','disk.sensors','Reliability counters',null,'','reported',reason(raw.drives))
      for(const sensor of rows(raw.sensors,240)){
        const path=str(sensor.Identifier),label=str(sensor.Name),kind=str(sensor.SensorType)
        if(!path||!label)continue
        const unit=({Temperature:'°C',Fan:'RPM',Power:'W',Clock:'MHz'} as Record<string,string>)[kind]
        if(!unit)continue
        const cpu=/\/(amd)?cpu|\/intelcpu/i.test(path),gpu=/\/gpu-/i.test(path)
        const id=cpu&&kind==='Temperature'&&/^CPU Package$/i.test(label)?'cpu.temperature':gpu&&/^GPU Core$/i.test(label)&&kind==='Temperature'?'gpu.0.temperature':'sensor.'+tag(path)
        const reliable=id==='gpu.0.temperature'&&list(this.inventory.adapters).length!==1?'sensor.'+tag(path):id
        const key=items.some(x=>x.id===reliable)?'sensor.'+tag(path):reliable
        add(kind==='Temperature'||kind==='Fan'?'Thermal':cpu?'CPU':gpu?'GPU':'Thermal',key,label,kind==='Temperature'?validTemp(sensor.Value):number(sensor.Value),unit,'measured',reason(raw.sensors),'LibreHardwareMonitor WMI')
      }
      for(const [id,label,unit] of [['cpu.temperature','CPU package','°C'],['gpu.0.temperature','GPU core','°C'],['gpu.hotspot','GPU hotspot','°C'],['board.temperature','Motherboard','°C'],['fan.speed','Fan speed','RPM']])
        if(!items.some(m=>m.id===id||(unit==='RPM'&&m.unit===unit)))add('Thermal',id,label,null,unit,'reported',reason(raw.sensors),'Identified hardware sensors')
    }
    this.sets.set(job,items)
  }
}
