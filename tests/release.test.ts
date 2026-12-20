import {test} from 'node:test'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {ProductivityDatabase} from '../src/main/productivity/database'
import {restoreClosed,snapshot,verifyBackup} from '../src/main/release/backups'
import {record} from '../src/main/release/log'

function fixture(){
  mkdirSync('.cache/smoke',{recursive:true})
  const dir=mkdtempSync('.cache/smoke/release-')
  return {dir,file:join(dir,'productivity.sqlite'),copy:join(dir,'copy.sqlite')}
}
test('an incomplete package fails with a useful, path-free GitHub Actions annotation',()=>{
  const {dir}=fixture()
  const verify=join(process.cwd(),'scripts','verify.cjs')
  const result=spawnSync(process.execPath,[verify],{
    cwd:dir,encoding:'utf8',windowsHide:true,timeout:30000,
    env:{...process.env,GITHUB_ACTIONS:'true'}
  })
  assert.equal(result.status,1)
  assert.match(result.stderr,/::error title=Release verification failed,file=scripts\/inspect\.cjs,line=\d+::Read the packaged ASAR/)
  assert(!result.stderr.includes(process.cwd()))
  assert(!result.stderr.includes(dir))
})
test('release snapshot, restore, rollback and corrupt input preserve original records',()=>{
  const {dir,file,copy}=fixture()
  const live=new ProductivityDatabase(file)
  const load=(title:string)=>live.execute({type:'load',legacy:[{id:title,title,done:false}]})
  load('one')
  snapshot(live.db,copy)
  assert.throws(()=>snapshot(live.db,copy))
  load('two')
  live.close()
  const broken=join(dir,'broken.sqlite')
  writeFileSync(broken,'invalid')
  const original=readFileSync(file)
  assert.throws(()=>restoreClosed(dir,broken))
  assert.deepEqual(readFileSync(file),original)
  const previous=restoreClosed(dir,copy)
  for(const [path,n] of [[file,1],[previous,2]] as const){
    const p=new ProductivityDatabase(path)
    assert.equal(p.snapshot().tasks.length,n)
    p.close()
  }
  const altered=new DatabaseSync(copy)
  altered.exec('CREATE VIEW extra AS SELECT 1')
  altered.close()
  assert.throws(()=>verifyBackup(copy))
})
test('opening a v3 profile makes a consistent pre-migration snapshot and retains records',()=>{
  const {dir,file}=fixture()
  const p=new ProductivityDatabase(file)
  p.execute({type:'load',legacy:[{id:'prior',title:'Preserved',done:false}]})
  // Only the new, disposable fixture is reduced to the previous schema.
  p.db.exec('DROP TABLE personalization_device; DROP TABLE personalization; PRAGMA user_version=3')
  p.close()
  const migrated=new ProductivityDatabase(file)
  assert.equal(migrated.snapshot().tasks[0].title,'Preserved')
  assert.equal(migrated.db.prepare('PRAGMA user_version').get()?.user_version,4)
  migrated.close()
  const copy=new DatabaseSync(join(dir,readdirSync(dir).find(f=>f.includes('.v3-'))!),{readOnly:true})
  assert.equal(copy.prepare('PRAGMA user_version').get()?.user_version,3)
  assert.equal(copy.prepare('PRAGMA integrity_check').get()?.integrity_check,'ok')
  copy.close()
})
test('diagnostics emit only allowed codes, never error text, stacks or arbitrary codes',()=>{
  const error=Object.assign(Error('private entry'),{code:'not a public error'})
  assert.ok(!/private|public/.test(record('database','warn',error)))
  error.code='ENOSPC'
  assert.equal(JSON.parse(record('database','error',error)).code,'ENOSPC')
})
import {packet,validSession} from '../src/shared/link'
import {initialProfiles,profileSet} from '../src/shared/personal/profiles'
test('pre-Devices profiles retain custom order after a single navigation addition',()=>{
  const old=initialProfiles()
  old.list[0].nav.order=old.list[0].nav.order.filter(p=>p!=='Devices').reverse()
  const migrated=profileSet.parse(old)
  assert.deepEqual(migrated.list[0].nav.order.filter(p=>p!=='Devices'),old.list[0].nav.order)
  assert.deepEqual(profileSet.parse(migrated),migrated)
})
test('device protocol rejects media negotiation, public candidates, execution and excessive files',()=>{
  const sdp=['v=0','a=fingerprint:sha-256 '+Array(32).fill('AA').join(':'),'m=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'a=candidate:1 1 udp 1024 192.168.1.4 40000 typ host generation 0',''].join('\r\n')
  assert.ok(validSession(sdp))
  assert.ok(!validSession(sdp.replace('192.168.1.4','128.0.0.1')))
  assert.ok(!validSession(sdp+'m=video 1\r\n'))
  for(const p of [{kind:'control',action:'shutdown'},{kind:'add',title:'Task',path:'private'},
    {kind:'file',name:'app.exe',size:10},{kind:'file',name:'../report.txt',size:100},{kind:'file',name:'a.pdf',size:9000000}]){
    assert.ok(!packet.safeParse(p).success)
  }
})
import {compare,checkUpdates} from '../src/main/release/updates'
test('manual updates distinguish newer stable versions, same version RC, downgrade and invalid metadata',async()=>{
  const latest={tag_name:'v1.0.0',body:'<img onerror=alert(1)>',draft:false,prerelease:false}
  assert.equal(compare('1.0.0-rc.1',latest).notes,latest.body)
  assert.equal(compare('1.0.0',latest).notes,undefined)
  assert.equal(compare('1.1.0',latest).notes,undefined)
  assert.equal(compare('0.10.0',latest).notes,latest.body)
  for(const value of [{...latest,draft:true},{...latest,prerelease:true},{...latest,tag_name:'https://unknown.invalid'}])
    assert.throws(()=>compare('0.0.1',value))
  assert.match((await checkUpdates('1.0.0',async()=>new Response(null,{status:404}))).message,/No public/)
  await assert.rejects(checkUpdates('1.0.0',async()=>new Response(null,{status:500})))
  await assert.rejects(checkUpdates('1.0.0',async()=>new Response('x'.repeat(524289))))
  const reply=await checkUpdates('0.9.0',async(url,init)=>{
    assert.equal(url,'https://api.github.com/repos/vaishnav1106/Orbit/releases/latest')
    assert.equal(init?.credentials,'omit')
    assert.equal(init?.redirect,'error')
    return Response.json(latest)
  })
  assert.match(reply.message,/1\.0\.0 is available/)
})
import {MediaLibrary} from '../src/main/media/library'
import {newTask} from '../src/shared/productivity'
test('large local profile retains task ordering, note text, library, preferences and a timed session after restore',()=>{
  const {dir,file,copy}=fixture()
  let now=Date.now()
  const live=new ProductivityDatabase(file,()=>now)
  const records=live.db.prepare('INSERT INTO records(kind,id,body,position) VALUES (?,?,?,?)')
  const tracks=live.db.prepare('INSERT INTO media_tracks(id,path,metadata,added) VALUES (?,?,?,?)')
  const library=new MediaLibrary(live.db)
  const profile=live.db.prepare('SELECT body FROM personalization WHERE id=1').get()!.body
  const first=crypto.randomUUID()
  library.transaction(()=>{
    for(let i=0;i<3000;i++) {
      const id='task-'+i
      records.run('task',id,JSON.stringify({...newTask(id),id,status:'To do',focus:0,created:now,completed:null,anchor:0,archived:false}),i)
    }
    for(let i=0;i<1000;i++){
      const id='note-'+i
      records.run('note',id,JSON.stringify({id,title:id,body:'text'.repeat(500),folder:'',tags:'',pinned:false,favorite:false,created:now,modified:now}),i)
    }
    for(let i=0;i<5000;i++){
      tracks.run(i?crypto.randomUUID():first,'sample-'+i+'.wav',JSON.stringify({title:'Test '+i,duration:180}),now+i)
    }
    live.db.prepare('INSERT INTO media_playlists VALUES(?,?,?)').run(crypto.randomUUID(),'Example',JSON.stringify([first]))
    live.db.prepare('INSERT INTO assistant_settings VALUES(?,?)').run('example','{"history":false}')
  })
  live.execute({type:'timer',action:'start'})
  snapshot(live.db,copy)
  live.close()
  restoreClosed(dir,copy)
  now+=4*60*60*1000
  const reopened=new ProductivityDatabase(file,()=>now)
  try{
    const due=reopened.tick()!
    assert.equal(due.workspace.sessions.length,1)
    assert.equal(due.workspace.tasks.length,3000)
    assert.equal(due.workspace.tasks[2999].id,'task-2999')
    assert.equal(reopened.notes().length,1000)
    assert.equal(reopened.notes()[999].body,'text'.repeat(500))
    assert.equal(reopened.snapshot().sessions[0].complete,true)
    assert(!reopened.tick())
    const music=new MediaLibrary(reopened.db).list()
    assert.equal(music.tracks.length,5000)
    assert.deepEqual(music.playlists[0].tracks,[first])
    assert.equal(reopened.db.prepare('SELECT value FROM assistant_settings WHERE name=?').get('example')?.value,'{"history":false}')
    assert.equal(reopened.db.prepare('SELECT body FROM personalization WHERE id=1').get()?.body,profile)
    assert.equal(reopened.db.prepare('PRAGMA integrity_check').get()?.integrity_check,'ok')
  }finally{reopened.close()}
})
