import {randomUUID} from 'node:crypto'
import {active,fmt,type Incident,type Metric} from '../../../packages/protocol/monitor'
import type {Rule} from '../../shared/monitor'

type Track={signature:string;last?:number;since?:number;trigger?:Incident;next:number}
export class AlertEngine {
  private states=new Map<string,Track>()
  constructor(private save:(a:Incident)=>void,private notify:(a:Incident)=>void){}
  configure(rules:Rule[],history:Incident[]=[]){
    const next=new Map<string,Track>()
    for(const r of rules.filter(r=>r.enabled)){
      const signature=JSON.stringify(r)
      const current=this.states.get(r.id)
      if(current?.signature===signature){next.set(r.id,current);continue}
      const prior=current?undefined:history.find(a=>a.rule===r.id&&a.metric===r.metric)
      const trigger=prior?.status==='Recovered'?undefined:prior
      next.set(r.id,{signature,trigger,next:prior?prior.at+r.cooldown*1000:0})
    }
    for(const [id,t] of this.states)if(t.trigger&&next.get(id)!==t)this.save({...t.trigger,status:'Dismissed',updated:Date.now()})
    this.states=next
  }
  reset(){this.states.clear()}
  interrupt(){for(const t of this.states.values()){t.since=undefined;t.last=undefined}}
  action(id:string,status:'Acknowledged'|'Snoozed'|'Dismissed',now:number){
    for(const t of this.states.values())if(t.trigger?.id===id){
      t.trigger={...t.trigger,status,updated:now,until:status==='Snoozed'?now+900000:0}
      this.save(t.trigger)
    }
  }
  sample(rules:Rule[],values:Metric[],now:number){
    const items=new Map(values.map(m=>[m.id,m]))
    for(const r of rules){
      const t=this.states.get(r.id),m=items.get(r.metric)
      if(!t||!r.enabled)continue
      if(!m||m.device!==r.device||typeof m.value!=='number'||!active(m,now)||m.at>now+1000){t.since=undefined;continue}
      if(t.last===m.at)continue
      if(t.last!=null&&(m.at<t.last||m.at-t.last>m.ttl)){t.since=undefined;if(m.at<t.last)t.next=0}
      t.last=m.at
      const high=r.operator==='above'
      const title=m.id.startsWith('peer.')?'Paired device online':m.name
      const value=fmt(m.value,m.unit)
      if(t.trigger){
        const a=t.trigger
        if(high?m.value<=r.recovery:m.value>=r.recovery){
          const recovered:Incident={...a,status:'Recovered',updated:now,until:0,text:(title+' recovered at '+value).slice(0,140)}
          t.trigger=undefined;t.since=undefined
          this.save(recovered)
          if(r.notify&&a.status!=='Dismissed'&&a.until<=now)this.notify(recovered)
        }else if(a.status==='Snoozed'&&a.until<=now){
          t.trigger={...a,status:'Active',updated:now,until:0}
          this.save(t.trigger)
          if(r.notify)this.notify(t.trigger)
        }
        continue
      }
      if(!(high?m.value>=r.threshold:m.value<=r.threshold)){t.since=undefined;continue}
      t.since??=m.at
      if(m.at-t.since<r.duration*1000||now<t.next)continue
      const text=title+' '+value+' · '+(high?'≥ ':'≤ ')+fmt(r.threshold,m.unit)+' for '+Math.floor((m.at-t.since)/1000)+' s'
      t.trigger={id:randomUUID(),metric:m.id,at:now,updated:now,severity:r.severity,status:'Active',until:0,rule:r.id,notify:r.notify,text:text.slice(0,140)}
      t.next=now+r.cooldown*1000
      this.save(t.trigger)
      if(r.notify)this.notify(t.trigger)
    }
  }
}
