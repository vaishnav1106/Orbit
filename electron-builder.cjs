const { readFileSync, readdirSync } = require('node:fs')
const { createHash } = require('node:crypto')
const { join } = require('node:path')
const entry = readFileSync('out/main/index.js', 'utf8')
const matches = readdirSync('out/native').filter(name => /^[a-f0-9]{64}$/.test(name) && entry.includes(name))
if (matches.length !== 1) throw Error('Rebuild to select one Windows helper')
const digest = matches[0]
const helper = join('out/native',digest,'Orbit.Windows.exe')
if (createHash('sha256').update(readFileSync(helper)).digest('hex') !== digest) throw Error('Windows helper changed')

module.exports = {
  appId: 'com.orbit.controlcenter',
  productName: 'ORBIT Control Center',
  directories: { output: 'release' },
  electronDist: 'node_modules/electron/dist',
  npmRebuild: false,
  async afterPack({ appOutDir }) {
    // The local Electron distribution contains the example launcher. Keep it outside the release.
    const fs = require('node:fs')
    const demo = join(appOutDir,'resources','default_app.asar')
    if(fs.existsSync(demo)) {
      fs.mkdirSync('.cache/builder',{recursive:true})
      fs.renameSync(demo,join('.cache/builder','example-'+require('node:crypto').randomUUID()+'.asar'))
    }
  },
  publish: null,
  asar: true,
  electronFuses: {
    runAsNode: false, enableNodeOptionsEnvironmentVariable: false, enableNodeCliInspectArguments: false,
    onlyLoadAppFromAsar: true, enableEmbeddedAsarIntegrityValidation: true
  },
  files: [
    'out/main/**','out/preload/**','out/renderer/**','package.json',
    '!**/*.{map,ts,tsx,mts,cts,md}', '!**/{test,tests,fixtures,examples,__tests__}/**',
    '!node_modules/{react,react-dom,scheduler,marked,dompurify,lucide-react,zustand,csstype,@types}/**'
  ],
  extraResources: [
    { from: helper, to: 'native/' + digest + '/Orbit.Windows.exe' },
    { from: 'build/icon.png', to: 'icon.png' },
    { from: 'THIRD_PARTY_NOTICES.md', to: 'THIRD_PARTY_NOTICES.md' }
  ],
  win: {
    executableName: 'ORBIT', icon: 'build/icon.ico', requestedExecutionLevel: 'asInvoker',
    signExecutable: false, target: [{ target: 'nsis', arch: ['x64'] },{ target: 'portable', arch: ['x64'] }]
  },
  nsis: {
    oneClick: false, perMachine: false, allowElevation: false, allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true, createStartMenuShortcut: true, runAfterFinish: true,
    deleteAppDataOnUninstall: false, packElevateHelper: false, differentialPackage: false,
    artifactName: 'ORBIT-Setup-${version}-${arch}.${ext}'
  },
  portable: {
    requestExecutionLevel: 'user',
    artifactName: 'ORBIT-Portable-${version}-${arch}.${ext}'
  }
}
