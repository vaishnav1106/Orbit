// Optional private HTTPS hosting. No directory listing, write endpoint or pairing service.
const { createServer } = require('node:https')
const { readFileSync, readdirSync } = require('node:fs')
const { resolve, join, extname } = require('node:path')
const { isIP } = require('node:net')
const [host,cert,key] = process.argv.slice(2)
if (!isIP(host) || ['0.0.0.0','::'].includes(host) || !cert || !key)
  throw Error('Supply a specific interface IP, trusted certificate file and private key file')
const root = resolve(__dirname,'../out/mobile')
const type = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.wasm':'application/wasm',
  '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp', '.md':'text/plain' }
const assets = new Map()
for (const item of readdirSync(root,{recursive:true,withFileTypes:true})) {
  if (!item.isFile() || !Object.hasOwn(type,extname(item.name))) continue
  const path = join(item.parentPath,item.name)
  const url = path.slice(root.length).replaceAll('\\','/')
  assets.set(url, { mime:type[extname(item.name)], bytes:readFileSync(path) })
}
const server = createServer({ cert:readFileSync(cert), key:readFileSync(key), minVersion:'TLSv1.2' }, (req,res) => {
  const file = assets.get(req.url === '/' ? '/index.html' : req.url)
  if (!file || (req.method!=='GET' && req.method!=='HEAD')) {
    res.writeHead(404)
    return res.end()
  }
  res.writeHead(200, { 'Content-Type':file.mime, 'Cache-Control':'no-cache',
    'X-Content-Type-Options':'nosniff','Content-Security-Policy':"frame-ancestors 'none'",
    'Referrer-Policy':'no-referrer', 'Permissions-Policy':'camera=(), microphone=(), geolocation=()' })
  res.end(req.method==='HEAD' ? undefined : file.bytes)
})
server.listen(8443, host, () => console.log('ORBIT web files available on port 8443. Use the HTTPS name on your certificate.'))
