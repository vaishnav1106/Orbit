// Read-only checks against the APK, the release dependency graph and optionally the signed build.
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const assert = require('node:assert/strict')
const {version} = require('../package.json')
assert.equal(version,require('../../../package.json').version)
const build = path.resolve(__dirname,'../android/app/build')
const sdk = path.join(process.env.ANDROID_HOME,'build-tools/36.0.0')
const signed = process.argv.includes('--signed')
const file = signed ? path.resolve(__dirname,'../../../release/ORBIT-Mobile-'+version+'.apk')
                    : path.join(build,'outputs/apk/release/app-release-unsigned.apk')
const exe = process.platform==='win32'?'.exe':''
const run = (name,...args)=>execFileSync(name+exe,args,{encoding:'utf8',windowsHide:true})
const java = name=>path.join(process.env.JAVA_HOME,'bin',name)
const apk = run(path.join(sdk,'aapt'),'dump','badging',file)
const id = 'com.orbit.controlcenter.mobile.alpha'
for(const label of [
  "package: name='"+id+"' versionCode='2000002' versionName='"+version+"'",
  "sdkVersion:'29'","targetSdkVersion:'36'","native-code: 'arm64-v8a'",
  "launchable-activity: name='com.orbit.controlcenter.mobile.MainActivity'"
])assert(apk.includes(label),label)
assert(!apk.includes('application-debuggable'))
const expected = ['INTERNET','ACCESS_NETWORK_STATE','CAMERA','POST_NOTIFICATIONS'].map(k=>'android.permission.'+k)
const uses = Array.from(apk.matchAll(/^uses-permission(?:-sdk-\d+)?: name='([^']+)'/gm),m=>m[1])
assert.deepEqual(uses.filter(n=>n!==id+'.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION').sort(),expected.sort())
const entries = (archive)=>run(java('jar'),'tf',archive).split(/\r?\n/)
const contents = entries(file)
for(const name of ['assets/index.android.bundle','lib/arm64-v8a/libhermesvm.so','lib/arm64-v8a/libappmodules.so'])assert(contents.includes(name),name)
assert(!contents.some(p=>/\.(?:map|sqlite|dpapi|jks|p12|keystore|pem|key|log)$/i.test(p)))
const map = JSON.parse(fs.readFileSync(path.join(build,'intermediates/sourcemaps/react/release/index.android.bundle.packager.map'),'utf8'))
assert(map.sources.some(p=>p.replaceAll('\\','/').includes('packages/sdk/client')))
assert(!map.sources.some(p=>/(?:^|[/\\])(?:css-what|css-select|electron|packages[/\\]sdk[/\\]node)(?:[/\\]|$)/.test(p)))
console.log('PASS mobile metadata, permissions, ARM64, native libraries, embedded bundle and dependency checks')
if(signed){
  const status = run(java('java'),'-jar',path.join(sdk,'lib/apksigner.jar'),'verify','--verbose','--print-certs',file)
  assert(/Verified using v[23] scheme .*true/.test(status))
  console.log(status.split(/\r?\n/).filter(line=>line.includes('certificate SHA-256 digest')).join('\n'))
  const bundle = path.join(build,'outputs/bundle/release/app-release.aab')
  const modules = entries(bundle)
  assert(modules.includes('base/assets/index.android.bundle'))
  assert(modules.includes('base/lib/arm64-v8a/libappmodules.so'))
  assert(!modules.some(name=>/^META-INF\/[^/]+\.(?:RSA|DSA|EC|SF)$/i.test(name)))
  console.log('PASS signed personal APK and unsigned Android App Bundle')
}
