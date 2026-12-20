const assert = require('node:assert/strict')
const fs = require('node:fs')
const {join,normalize,resolve} = require('node:path')
const {createHash} = require('node:crypto')
const {execFileSync} = require('node:child_process')
const asar = require('@electron/asar')
const { FuseState, FuseV1Options, getCurrentFuseWire } = require('@electron/fuses')
const {version,productName,devDependencies} = require('../package.json')
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const run = (bin,args)=>execFileSync(bin,args,{encoding:'utf8',windowsHide:true,timeout:120000}).trim()
function metadata(file) {
  // Use the runner's own PowerShell edition so its loaded modules match the host.
  const shell = process.env.GITHUB_ACTIONS === 'true' && process.env.RUNNER_OS === 'Windows'
    ? 'pwsh.exe' : 'powershell.exe'
  const info = JSON.parse(run(shell,[
    '-NoProfile','-NonInteractive','-File',join(__dirname,'windows-metadata.ps1'),resolve(file)
  ]))
  assert.equal(info.name,productName)
  assert.equal(info.version,version)
  assert.equal(info.signature,'NotSigned','Revisit release trust and signing policy before changing the signing mode')
  return info
}
function checkContent(path,bytes) {
  assert(!/(?:^|[\\/])(?:\.env.*|tests?|fixtures|\.git|\.npmrc)(?:[\\/]|$)|\.(?:sqlite.*|db|log|map|ts|tsx|pem|pfx|key|node)$/i.test(path),path)
  if(/\.(?:js|cjs|mjs|html|json|css)$/i.test(path)) {
    // These verified dependencies build PEM output at runtime. Recognize only their
    // empty header literals, and still scan the entire file for embedded secrets.
    let source=bytes.toString()
    const file=path.replaceAll('\\','/')
    if(file==='node_modules/selfsigned/index.js'||/^node_modules\/@peculiar\/webcrypto\/build\/webcrypto(?:\.es)?\.js$/.test(file)){
      assert(bytes.equals(fs.readFileSync(file)),'Unexpected certificate dependency')
      source=source.replace(/-----BEGIN PRIVATE KEY-----(?=\/,[ ]*''\)|\\n' \+|\\n\$\{(?:internalKey|key)\.data\.toString\("base64"\)\})/g,'')
    }
    assert(!/(?:gh[pousr]_[\w-]{24,}|github_pat_\w{30,}|sk-[\w-]{30,}|BEGIN [A-Z ]*PRIVATE KEY|[A-Z]:[\\/]+Users[\\/])/i.test(source),'Private data pattern in '+path)
    const text=bytes.toString().replaceAll('\\\\','/').replaceAll('\\','/').toLowerCase()
    assert(!text.includes(resolve('.').replaceAll('\\','/').toLowerCase()),'Local build directory in '+path)
  }
}
async function inspect(stage = () => {}) {
  stage('Read the packaged ASAR and check for private files')
  const unpacked = 'release/win-unpacked'
  const exe = join(unpacked,'ORBIT.exe')
  const resources = join(unpacked,'resources')
  const archive = join(resources,'app.asar')
  const read = path => asar.extractFile(archive,normalize(path))
  const list = asar.listPackage(archive)
  for(const path of list) {
    const name = path.slice(1)
    if(!asar.statFile(archive,name).files) checkContent(name,read(name))
  }
  stage('Check desktop entry points and production content security policy')
  for(const name of ['out/main/index.js','out/main/metadata.js','out/preload/index.js','out/renderer/index.html',
      'node_modules/music-metadata/package.json','node_modules/ws/package.json','node_modules/selfsigned/index.js','node_modules/zod/package.json'])assert.ok(read(name).length)
  assert.equal(JSON.parse(read('package.json')).version,version)
  const code = read('out/main/index.js').toString()
  const html = read('out/renderer/index.html').toString()
  assert(!/ELECTRON_RENDERER_URL|@vite\/client/.test(code+html))
  assert(html.includes('Content-Security-Policy') && html.replaceAll('&#39;',"'").includes("connect-src 'none'"))
  stage('Match the native helper, icon, notices and Electron runtime to the build')
  const helpers = fs.readdirSync(join(resources,'native'))
  assert.equal(helpers.length,1)
  const [helper] = helpers
  assert.equal(hash(join(resources,'native',helper,'Orbit.Windows.exe')),helper)
  assert(code.includes(helper))
  assert.equal(hash(join(resources,'icon.png')),hash('build/icon.png'))
  assert.equal(hash(join(resources,'THIRD_PARTY_NOTICES.md')),hash('THIRD_PARTY_NOTICES.md'))
  assert.equal(fs.readFileSync(join(unpacked,'version'),'utf8').trim(),devDependencies.electron)
  stage('Verify Electron security fuses')
  const wire = await getCurrentFuseWire(exe)
  for(const name of ['RunAsNode','EnableNodeOptionsEnvironmentVariable','EnableNodeCliInspectArguments'])
    assert.equal(wire[FuseV1Options[name]],FuseState.DISABLE,name)
  for(const name of ['EnableEmbeddedAsarIntegrityValidation','OnlyLoadAppFromAsar'])
    assert.equal(wire[FuseV1Options[name]],FuseState.ENABLE,name)
  stage('Validate ORBIT.exe version and Authenticode status')
  const info = metadata(exe)
  stage('Find the 7-Zip tool bundled by electron-builder')
  const seven = fs.readdirSync('.cache/builder',{recursive:true}).find(p=>p.endsWith('bin\\7za.exe'))
  assert.ok(seven)
  const artifacts = []
  for(const kind of ['Setup','Portable']) {
    stage('Validate '+kind+' size, version and Authenticode status')
    const name = 'ORBIT-'+kind+'-'+version+'-x64.exe'
    const file = join('release',name)
    const size = fs.statSync(file).size
    assert(size>60*1024*1024 && size<300*1024*1024)
    const meta = metadata(file)
    stage('Inspect '+kind+' archive contents and checksum')
    // NSIS wraps the 7z payload with launcher and installer records.
    const content = run(join('.cache/builder',seven),['l',file])
    for(const required of ['ORBIT.exe','resources\\app.asar',helper+'\\Orbit.Windows.exe','THIRD_PARTY_NOTICES.md'])
      assert(content.includes(required),required)
    assert(!/(?:\.sqlite|\.env\b|\.pfx\b|\.map\b)/i.test(content))
    artifacts.push({name,bytes:size,sha256:hash(file),signature:meta.signature})
  }
  stage('Read the embedded source revision and build date')
  const commit = code.match(/"commit":\s*"([a-f0-9]{12})"/)?.[1]
  const built = code.match(/"built":\s*"([0-9T:.Z-]+)"/)?.[1]
  assert(commit && built)
  return {version,commit,built,helper,info,artifacts}
}
module.exports = { inspect,hash,run,checkContent }
if(require.main===module)inspect().then(console.log)
