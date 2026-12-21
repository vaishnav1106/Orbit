import {useId} from 'react'
import {fmt,type Point,summarize} from '../../../../packages/protocol/monitor'

export function Trace({points,compare=[],name,unit,style,imperial=false,gap=30000}:{points:Point[];compare?:Point[];name:string;unit:string;style:string;imperial?:boolean;gap?:number}){
  const id=useId(),summary=summarize(points)
  if(!summary.count)return <p className="subtle">Waiting for measurements · missing samples are excluded.</p>
  const values=[...points,...compare].flatMap(p=>p.avg??[])
  const low=Math.min(0,...values),high=Math.max(unit==='%'?100:1,...values)
  const show=(v:number|null)=>fmt(v,unit,imperial)
  function plot(data:Point[],other:boolean){
    if(!data.length)return
    const min=data[0].at,span=Math.max(1,data[data.length-1].at-min)
    const x=(t:number)=>12+576*(t-min)/span
    const y=(v:number)=>138-123*(v-low)/(high-low)
    const color=other?'var(--color-warning)':'var(--color-accent)'
    return data.map(({at,avg},i)=>{
      const prev=data[i-1]
      if(avg==null)return null
      const px=x(at),py=y(avg),join=prev?.avg!=null&&at-prev.at<=gap
      const content=new Date(at).toLocaleString()+' · '+show(avg)
      return <g key={at}>
        {style==='Bars'&&!other?<rect x={px-2} y={py} height={138-py} width="4" fill={color}/>:join&&<>
          {style==='Area'&&!other&&<polygon points={[x(prev.at),138,x(prev.at),y(prev.avg!),px,py,px,138].join(' ')} fill={'url(#'+id+')'}/>}
          <line x1={x(prev.at)} y1={y(prev.avg!)} x2={px} y2={py} strokeWidth="2.25" stroke={color} strokeDasharray={other?'4 4':undefined}/>
        </>}
        <circle cx={px} cy={py} r={join?1.4:3} fill={color}/>
        <circle cx={px} cy={py} r="8" fill="transparent"><title>{content}</title></circle>
      </g>
    })
  }
  return <figure className="trace">
    <figcaption className="suite-line"><b>{name}</b><span>Low {show(summary.min)}　 Mean {show(summary.avg)}　 Peak {show(summary.max)}</span></figcaption>
    <svg viewBox="0 0 600 150" role="img" aria-label={name+' average '+show(summary.avg)+' peak '+show(summary.max)}>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop stopColor="var(--color-accent)" stopOpacity=".32"/><stop offset="1" stopColor="var(--color-accent)" stopOpacity=".03"/></linearGradient></defs>
      {[15,56,97,138].map(y=><line key={y} x1="12" y1={y} x2="588" y2={y} stroke="var(--color-line)"/>)}
      {plot(points,false)}{plot(compare,true)}
    </svg>
    <div className="suite-line subtle"><time>{new Date(points[0].at).toLocaleString()}</time>{compare.length>0&&<span className="text-warning">Previous period · relative time</span>}<time>{new Date(points[points.length-1].at).toLocaleString()}</time></div>
  </figure>
}
