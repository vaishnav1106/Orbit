const { execFileSync } = require('node:child_process')
const { resolve } = require('node:path')
if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('Use a Windows x64 build host')
const run = (file, ...args) => execFileSync(process.execPath, [file, ...args], {
  windowsHide: true, stdio: 'inherit', env: {
    ...process.env, ELECTRON_BUILDER_COMPRESSION_LEVEL: '1', CSC_IDENTITY_AUTO_DISCOVERY: 'false', NO_UPDATE_NOTIFIER: '1',
    ELECTRON_CACHE: resolve('.cache/electron'), ELECTRON_BUILDER_CACHE: resolve('.cache/builder')
  }
})
run('node_modules/electron-builder/cli.js', '--config','electron-builder.cjs','--win','--x64','--publish','never')
