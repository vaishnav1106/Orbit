import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import {createHash} from 'node:crypto'
import {copyFileSync,readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'

const output=resolve('out/mobile')
export default defineConfig({
  root:'mobile',base:'./',build:{outDir:output,emptyOutDir:true,sourcemap:false},
  plugins:[react(),tailwindcss(),{
    name:'orbit-offline',apply:'build',
    closeBundle(){
      copyFileSync(resolve('THIRD_PARTY_NOTICES.md'),join(output,'THIRD_PARTY_NOTICES.md'))
      const files=readdirSync(output,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()&&e.name!=='sw.js')
        .map(e=>join(e.parentPath,e.name).slice(output.length+1).replaceAll('\\','/')).sort()
      const hash=createHash('sha256')
      for(const file of files)hash.update(readFileSync(join(output,file)))
      writeFileSync(join(output,'sw.js'),`const cacheName='orbit-web-${hash.digest('hex').slice(0,16)}'
const assets=${JSON.stringify(files)}
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(c=>c.addAll(assets))))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('orbit-web-')&&k!==cacheName).map(k=>caches.delete(k))))))
self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return
  event.respondWith(caches.open(cacheName).then(async c=>(await c.match(req.mode==='navigate'&&!req.url.endsWith('.md')?'index.html':req))||fetch(req)))
})`)
    }
  }]
})
