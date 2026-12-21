export type Mode='Lightweight'|'Balanced'|'Detailed'
export type Job='inventory'|'activity'|'sensors'|'processes'|'power'
export const cadence:Record<Job,number>={inventory:3600000,activity:4000,sensors:10000,processes:6500,power:20000}
export class Scheduler {
  private due=new Map<Job,number>()
  private running=false
  private stopped=false
  private controller=new AbortController()
  private previous=0
  reset(){
    this.controller.abort()
    this.controller=new AbortController()
    this.due.clear()
    this.previous=0
  }
  close(){this.stopped=true;this.reset()}
  async collect(at:number,mode:Mode,background:boolean,jobs:Job[],run:(key:Job,signal:AbortSignal)=>Promise<boolean>){
    if(this.running||this.stopped)return
    if(at<this.previous)this.reset()
    this.previous=at
    this.running=true
    const signal=this.controller.signal
    try{
      for(const job of jobs){
        if(signal.aborted)break
        if((this.due.get(job)??0)>at)continue
        const ok=await run(job,signal).catch(()=>false)
        if(signal.aborted)break
        const factor=background?4:mode==='Lightweight'?2:mode==='Detailed'?0.65:1
        this.due.set(job,at+(ok?Math.max(job==='processes'?5000:2000,cadence[job]*factor):30000))
      }
    }finally{this.running=false}
  }
}
export function difference(a:number,b:number,elapsed:number,limit=60000){
  return Number.isFinite(a)&&Number.isFinite(b)&&b>=a&&a>=0&&elapsed>0&&elapsed<=limit?(b-a)*1000/elapsed:null
}
export function processShare(before:number,after:number,elapsed:number,logical:number){
  const rate=difference(before,after,elapsed,150000)
  return rate==null||logical<=0?null:Math.min(100,rate/(10*logical))
}
export function health(full:number,design:number){
  return design>0&&design<4294967295&&full>0&&full<=design?100*full/design:null
}
