const fs = require('node:fs')
const assert = require('node:assert/strict')
const {join} = require('node:path')
const os = require('node:os')
const {execFileSync} = require('node:child_process')
const {inspect,hash,run,checkContent} = require('./inspect.cjs')
const {version,devDependencies,author} = require('../package.json')

// Only emit fixed check labels and a source location in public Actions annotations.
// The underlying exception may include local paths or content from an artifact.
let currentCheck = 'Initialize the release verifier'
function stage(name) {
  currentCheck = name
  console.log('Checking release · ' + name)
}

async function verify(){
  const result = await inspect(stage)
  stage('Check publisher metadata, default launcher exclusion and embedded icons')
  assert.equal(result.info.company,author)
  assert(!fs.existsSync('release/win-unpacked/resources/default_app.asar'))
  const exe = fs.readFileSync('release/win-unpacked/ORBIT.exe')
  const icon = fs.readFileSync('build/icon.ico')
  assert.equal(icon.readUInt16LE(4),7)
  for(let i=0;i<7;i++){
    const offset=icon.readUInt32LE(18+i*16)
    const size=icon.readUInt32LE(14+i*16)
    assert(size>100 && exe.includes(icon.subarray(offset,offset+size)),'Missing embedded Windows icon')
  }
  stage('Match the packaged revision and version to the checked-out source')
  const commit=run('git',['rev-parse','HEAD'])
  assert(commit.startsWith(result.commit),'Rebuild from the current commit')
  assert.equal(require('../package-lock.json').version,version)
  const mobile='ORBIT-Web-'+version+'.zip'
  const sbom='ORBIT-'+version+'.cdx.json'
  const dist = name=>join('release',name)
  stage('Check web files for private data')
  for(const entry of fs.readdirSync('out/mobile',{recursive:true,withFileTypes:true})){
    if(entry.isDirectory())continue
    assert(entry.isFile())
    checkContent(entry.name,fs.readFileSync(join(entry.parentPath,entry.name)))
  }
  stage('Create the web ZIP and verify the offline assets')
  run('tar.exe',['-a','-cf',dist(mobile),'-C','out/mobile','.'])
  const contents = run('tar.exe',['-tf',dist(mobile)])
  for(const name of ['index.html','manifest.webmanifest','icon-192.png','icon-512.png','sw.js','THIRD_PARTY_NOTICES.md','.wasm'])assert(contents.includes(name),name)
  stage('Generate and validate the CycloneDX dependency inventory')
  const inventory=JSON.parse(execFileSync(process.execPath,[process.env.npm_execpath,'sbom','--package-lock-only','--sbom-format=cyclonedx'],
    {encoding:'utf8',maxBuffer:16*1024*1024,windowsHide:true}))
  assert(inventory.components.length>0 && inventory.bomFormat==='CycloneDX')
  inventory.metadata.component={...inventory.metadata.component,type:'application',name:'orbit-control-center',version}
  const json=JSON.stringify(inventory,null,2)
  checkContent(sbom,json)
  fs.writeFileSync(dist(sbom),json+'\n')
  stage('Write release metadata and SHA-256 checksums')
  for(const name of [mobile,sbom])result.artifacts.push({name,bytes:fs.statSync(dist(name)).size,sha256:hash(dist(name))})
  const manifest={...result,commit,dirty:!!run('git',['status','--porcelain']),channel:version.includes('-')?'candidate':'stable',
    environment:{platform:os.platform(),release:os.release(),arch:process.arch,node:process.versions.node,
      electron:devDependencies.electron,builder:devDependencies['electron-builder']},updates:'manual'}
  fs.writeFileSync(dist('manifest.json'),JSON.stringify(manifest,null,2)+'\n')
  fs.writeFileSync(dist('SHA256SUMS.txt'),[...result.artifacts,{name:'manifest.json',sha256:hash(dist('manifest.json'))}]
    .map(({name,sha256})=>sha256+'  '+name+'\n').join(''))
  console.log(manifest)
}
verify().catch(error=>{
  if(process.env.GITHUB_ACTIONS==='true'){
    const location=error?.stack?.match(/[/\\]scripts[/\\](inspect|verify)\.cjs:(\d+):\d+/)
    const source=location ? ',file=scripts/'+location[1]+'.cjs,line='+location[2] : ''
    console.error('::error title=Release verification failed'+source+'::'+currentCheck)
  }else console.error(error)
  process.exitCode=1
})
