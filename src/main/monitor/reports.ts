import {summarize,type Metric,type Incident,type Range,type Point} from '../../../packages/protocol/monitor'
import type {reports,formats} from '../../shared/monitor'

const iso=(at:number)=>new Date(at).toISOString()
const escape=(v:unknown)=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const cell=(v:unknown)=>'"'+(typeof v==='string'&&/^\s*[=+\-@]/.test(v)?"'":'')+String(v??'').replaceAll('"','""')+'"'
export const safeField=(m:Metric)=>m.category!=='Processes'&&!m.id.startsWith('peer.')&&!/\.(name|label|mount|ip|address)$/.test(m.id)
export function renderReport(kind:typeof reports[number],format:typeof formats[number],r:Range,metrics:Metric[],alerts:Incident[],history:(id:string)=>Point[],now=Date.now()){
  const meta={report:kind,generated:iso(now),source:'Local Windows host',from:iso(r.from),to:iso(r.to),
    limitations:'Current values reflect collection time. Statistics cover retained samples only. Transfer totals are estimates. Private names and identifiers omitted.'}
  const rows:Record<string,unknown>[]=kind==='Alerts'?alerts.filter(a=>!a.metric.startsWith('peer.')&&a.at>=r.from&&a.at<r.to).map(a=>({at:iso(a.at),metric:a.metric,severity:a.severity,status:a.status})):
    metrics.filter(m=>safeField(m)&&(kind==='Snapshot'||(kind==='History'?m.id===r.metric:m.category===kind))).slice(0,512).map(m=>{
      const stats=summarize(kind==='Hardware'||kind==='Snapshot'?[]:history(m.id))
      return {component:m.component,metric:m.id,name:m.name,at:iso(m.at),value:m.value,unit:m.unit,state:m.state,quality:m.quality,provider:m.source,
        min:stats.min,mean:stats.avg,max:stats.max,samples:stats.count,missing:stats.missing,coverageMs:stats.covered,estimatedBytes:stats.total}
    })
  if(format==='JSON')return JSON.stringify({...meta,rows},null,2)
  const keys=Object.keys(rows[0]??{})
  const table=[keys,...rows.map(row=>keys.map(k=>row[k]))]
  if(format==='CSV')return [...Object.entries(meta),...table].map(row=>row.map(cell).join(',')).join('\r\n')
  return '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>ORBIT</title><style>body{font:14px system-ui;color:#192a40}article{break-inside:avoid;border-top:1px solid #abc;padding:10px 0}span{display:inline-block;margin:3px 10px 3px 0;overflow-wrap:anywhere}</style><h1>ORBIT · '+escape(kind)+'</h1>'+
    Object.values(meta).slice(1).map(value=>'<p>'+escape(value)+'</p>').join('')+
    rows.map(row=>'<article>'+Object.entries(row).map(([k,v])=>'<span><b>'+escape(k)+'</b> '+escape(v??'—')+'</span>').join('')+'</article>').join('')
}
