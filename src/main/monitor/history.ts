import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {active,recordable,series,type Metric,type Point,type Range,type Incident,alertRow} from '../../../packages/protocol/monitor'
import {preferences,initial,type Preferences} from '../../shared/monitor'

const day=86400000
export class Archive{
  readonly db:DatabaseSync
  readonly device:string
  prefs:Preferences=initial
  private seen=new Map<string,number>()
  private lastClean=0
  private last=0
  private insert
  private aggregate
  private define
  private component
  issue=''
  constructor(path:string){
    const db=this.db=new DatabaseSync(path)
    try{
      db.exec('PRAGMA auto_vacuum=INCREMENTAL; PRAGMA busy_timeout=300; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA wal_autocheckpoint=128; PRAGMA journal_size_limit=1048576')
      const version=db.prepare('PRAGMA user_version').get()!.user_version
      if(version!==0&&version!==1)throw Error('Unsupported monitoring database')
      if(version===0){
        db.exec(`BEGIN IMMEDIATE;
        CREATE TABLE devices(id TEXT PRIMARY KEY);
        CREATE TABLE components(id TEXT PRIMARY KEY,category TEXT);
        CREATE TABLE definitions(id TEXT PRIMARY KEY,component TEXT,unit TEXT,name TEXT);
        CREATE TABLE preferences(id INTEGER PRIMARY KEY,body TEXT);
        CREATE TABLE samples(metric TEXT,at INTEGER,value REAL,covered INTEGER,total REAL,PRIMARY KEY(metric,at)) WITHOUT ROWID;
        CREATE INDEX samples_time ON samples(at);
        CREATE TABLE aggregates(metric TEXT,step INTEGER,at INTEGER,low REAL,high REAL,sum REAL,count INTEGER,missing INTEGER,covered INTEGER,total REAL,PRIMARY KEY(metric,step,at)) WITHOUT ROWID;
        CREATE INDEX aggregates_time ON aggregates(step,at);
        CREATE TABLE events(at INTEGER,message TEXT);
        CREATE TABLE rules(id TEXT PRIMARY KEY,body TEXT);
        CREATE TABLE incidents(id TEXT PRIMARY KEY,at INTEGER,body TEXT);
        CREATE TABLE reports(at INTEGER,kind TEXT,format TEXT);
        CREATE TABLE sessions(start INTEGER PRIMARY KEY,end INTEGER,charging INTEGER,first INTEGER,last INTEGER);
        PRAGMA user_version=1;`)
        db.prepare('INSERT INTO devices VALUES(?)').run(randomUUID())
        db.exec('COMMIT')
      }
      this.device=String(db.prepare('SELECT id FROM devices').get()!.id)
      const body=db.prepare('SELECT body FROM preferences').get()?.body
      if(body)this.prefs=preferences.parse({...JSON.parse(String(body)),rules:db.prepare('SELECT body FROM rules').all().map(r=>JSON.parse(String(r.body)))})
      this.insert=db.prepare('INSERT OR IGNORE INTO samples VALUES(?,?,?,?,?)')
      this.aggregate=db.prepare(`INSERT INTO aggregates VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(metric,step,at) DO UPDATE SET
        low=CASE WHEN excluded.count=0 THEN low WHEN count=0 THEN excluded.low ELSE min(low,excluded.low) END,
        high=CASE WHEN excluded.count=0 THEN high WHEN count=0 THEN excluded.high ELSE max(high,excluded.high) END,
        sum=sum+excluded.sum,count=count+excluded.count,missing=missing+excluded.missing,covered=covered+excluded.covered,
        total=CASE WHEN total IS NULL AND excluded.total IS NULL THEN NULL ELSE coalesce(total,0)+coalesce(excluded.total,0) END`)
      this.define=db.prepare('INSERT OR IGNORE INTO definitions VALUES(?,?,?,?)')
      this.component=db.prepare('INSERT OR IGNORE INTO components VALUES(?,?)')
    }catch(e){db.close();throw e}
  }
  private transaction(fn:()=>void){
    this.db.exec('BEGIN IMMEDIATE')
    try{fn();this.db.exec('COMMIT')}catch(e){if(this.db.isTransaction)this.db.exec('ROLLBACK');throw e}
  }
  save(next:Preferences){
    const clean=preferences.parse(next)
    this.transaction(()=>{
      this.db.prepare('INSERT OR REPLACE INTO preferences VALUES(1,?)').run(JSON.stringify({...clean,rules:[]}))
      this.db.exec('DELETE FROM rules')
      for(const rule of clean.rules)this.db.prepare('INSERT INTO rules VALUES(?,?)').run(rule.id,JSON.stringify(rule))
    })
    this.prefs=clean;this.seen.clear();this.lastClean=0;this.cleanup(Date.now())
  }
  get bytes(){
    const query=(p:string)=>Number(Object.values(this.db.prepare('PRAGMA '+p).get()!)[0])
    return (query('page_count')-query('freelist_count'))*query('page_size')
  }
  record(metrics:Metric[],now:number){
    if(!this.prefs.record)return
    if(this.last>now){this.seen.clear();this.lastClean=0}
    this.last=now
    if(!metrics.some(m=>recordable(m)&&m.state!=='unsupported'&&m.state!=='denied'&&m.at-(this.seen.get(m.id)??-10000)>=9500))return
    const updated=new Map<string,number>()
    try{
      this.transaction(()=>{
        const selected=metrics.filter(m=>m.device===this.device&&recordable(m)&&m.state!=='unsupported'&&m.state!=='denied')
          .sort((a,b)=>Number(a.id.startsWith('core.')||a.id.startsWith('adapter.'))-Number(b.id.startsWith('core.')||b.id.startsWith('adapter.')))
        for(const m of selected.slice(0,96)){
          const prev=this.seen.get(m.id)
          if(m.at>now+1000||m.at<now-m.ttl||m.at<=(prev??-1)||prev!=null&&m.at-prev<9500)continue
          const v=active(m,now)&&typeof m.value==='number'?m.value:null
          const elapsed=prev==null?0:m.at-prev
          const covered=v!=null&&elapsed>0&&elapsed<=Math.max(20000,m.ttl)?elapsed:0
          const total=m.unit==='B/s'&&v!=null&&covered?v*covered/1000:null
          if(!prev){this.component.run(m.component,m.category);this.define.run(m.id,m.component,m.unit,m.name)}
          if(!this.insert.run(m.id,m.at,v,covered,total).changes)continue
          for(const step of [60000,3600000,day])
            this.aggregate.run(m.id,step,Math.floor(m.at/step)*step,v,v,v??0,v==null?0:1,v==null?1:0,covered,total)
          updated.set(m.id,m.at)
        }
        if(updated.has('battery.level')){
          const charge=metrics.find(m=>m.id==='battery.charging')?.value,percent=metrics.find(m=>m.id==='battery.level')?.value
          if(typeof charge==='number'&&typeof percent==='number'){
            const prior=this.db.prepare('SELECT * FROM sessions ORDER BY start DESC LIMIT 1').get()
            if(prior&&prior.charging===charge&&now>Number(prior.end)&&now-Number(prior.end)<60000)
              this.db.prepare('UPDATE sessions SET end=?,last=? WHERE start=?').run(now,percent,prior.start)
            else this.db.prepare('INSERT OR IGNORE INTO sessions VALUES(?,?,?,?,?)').run(now,now,charge,percent,percent)
          }
        }
      })
      updated.forEach((at,id)=>this.seen.set(id,at))
      if(now-this.lastClean>60000||this.bytes>this.prefs.budget*1048576)this.cleanup(now)
    }catch{this.issue='History write interrupted. Live readings remain available.'}
  }
  cleanup(now:number){
    this.lastClean=now
    const db=this.db,days=this.prefs.days
    this.transaction(()=>{
      db.prepare('DELETE FROM samples WHERE at<?').run(now-Math.min(days*day,this.prefs.rawHours*3600000))
      for(const [step,limit] of [[60000,7],[3600000,90],[day,365]])
        db.prepare('DELETE FROM aggregates WHERE step=? AND at<?').run(step,now-Math.min(days,limit)*day)
      for(const table of ['sessions','events','incidents','reports']){
        const key=table==='sessions'?'start':'at'
        db.prepare('DELETE FROM '+table+' WHERE '+key+'<?').run(now-days*day)
      }
      const limit=this.prefs.budget*1048576
      for(const table of ['samples','aggregates']){
        for(let i=0;i<8&&this.bytes>limit;i++){
          const cutoff=db.prepare('SELECT min(at) AS at FROM '+table).get()?.at
          if(cutoff==null)break
          db.prepare('DELETE FROM '+table+' WHERE at<=?').run(Number(cutoff)+Math.max(3600000,(now-Number(cutoff))/4))
        }
      }
    })
    if(Number(db.prepare('PRAGMA freelist_count').get()?.freelist_count)>256)db.exec('PRAGMA incremental_vacuum(512)')
  }
  range(r:Range,limit=96,now=Date.now()):Point[]{
    const duration=r.to-r.from
    const step=duration<=3600000&&r.from>=now-this.prefs.rawHours*3600000?0:
      now-r.from<=7*day&&duration<=2*day?60000:now-r.from<=90*day?3600000:day
    const sql=step?`SELECT at,low AS min,high AS max,sum/nullif(count,0) AS avg,count,missing,covered,total FROM aggregates WHERE metric=? AND step=? AND at>=? AND at<? ORDER BY at LIMIT 4000`:
      `SELECT at,value AS min,value AS max,value AS avg,value IS NOT NULL AS count,value IS NULL AS missing,covered,total FROM samples WHERE metric=? AND at>=? AND at<? ORDER BY at LIMIT 4000`
    const rows=this.db.prepare(sql).all(r.metric,...(step?[step]:[]),r.from,r.to) as unknown as Point[]
    return series(rows,limit)
  }
  sessions(){return this.db.prepare('SELECT * FROM sessions ORDER BY start DESC LIMIT 20').all().map(s=>({start:Number(s.start),end:Number(s.end),first:Number(s.first),last:Number(s.last),charging:!!s.charging}))}
  addEvent(at:number,message:string){
    if(this.prefs.record)this.db.prepare('INSERT INTO events VALUES(?,?)').run(at,message)
  }
  events(){return this.db.prepare('SELECT * FROM events ORDER BY at DESC LIMIT 80').all().map(r=>({at:Number(r.at),message:String(r.message)}))}
  incident(a:Incident){this.db.prepare('INSERT OR REPLACE INTO incidents VALUES(?,?,?)').run(a.id,a.at,JSON.stringify(a))}
  alerts(){return this.db.prepare('SELECT body FROM incidents ORDER BY at DESC LIMIT 100').all().map(r=>alertRow.parse(JSON.parse(String(r.body))))}
  report(kind:string,format:string){this.db.prepare('INSERT INTO reports VALUES(?,?,?)').run(Date.now(),kind,format)}
  clear(){
    this.transaction(()=>this.db.exec('DELETE FROM samples;DELETE FROM aggregates;DELETE FROM sessions;DELETE FROM events;DELETE FROM reports;DELETE FROM incidents;DELETE FROM definitions;DELETE FROM components'))
    this.seen.clear()
    this.db.exec('PRAGMA incremental_vacuum; PRAGMA wal_checkpoint(TRUNCATE)')
  }
  close(){this.db.close()}
}
