const {readFileSync, readdirSync, writeFileSync} = require('node:fs')
const lock = require('../package-lock.json')
let text = '# Third-party notices\n\nThis inventory covers desktop and web runtime packages, their peer types and bundled assets. Electron and Chromium also ship license files alongside the Windows program. These terms cover the respective dependencies only.\n'
for (const [dir, pkg] of Object.entries(lock.packages)) {
  if (!dir || (pkg.dev && !/^node_modules\/(uqr|jsqr|sql\.js|electron|tailwindcss)$/.test(dir))) continue
  const name = dir.slice(dir.lastIndexOf('node_modules/')+13)
  text += '\n## ' + name + ' ' + pkg.version + ' (' + pkg.license + ')\n\n'
  const licenses = readdirSync(dir).filter(item=>/^license(?:\.txt|\.md|-mpl)?$/i.test(item))
  if(!licenses.length) throw Error('Review missing notice for ' + name)
  for(const item of licenses) text += '\n````text\n' + readFileSync(dir+'/'+item,'utf8').trim().replace(/[ \t]+$/gm,'').replaceAll('\r','') + '\n````\n'
}
writeFileSync('THIRD_PARTY_NOTICES.md',text)
