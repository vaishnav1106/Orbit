import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import { buildWindowsHelper } from './build/windows'

export default defineConfig(({ command }) => {
  // Some editor terminals inherit this flag and would launch Electron as a Node CLI.
  delete process.env.ELECTRON_RUN_AS_NODE

  // Only the dev server needs React Refresh scripts, injected styles and a socket.
  const nonce = command === 'serve' ? randomBytes(18).toString('base64') : undefined
  const sources = nonce ? `'self' 'nonce-${nonce}'` : "'self'"
  const policy = [
    "default-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "img-src 'self' data:",
    'media-src orbit-media:',
    `script-src ${sources}`,
    `style-src ${sources}`,
    nonce ? "connect-src 'self' ws://127.0.0.1:*" : "connect-src 'none'"
  ].join('; ')

  let commit='unavailable'
  try{commit=execFileSync('git',['rev-parse','--short=12','HEAD'],{encoding:'utf8',windowsHide:true}).trim()}catch{ /* Source archive. */ }
  return {
    main: {
      define: { __BUILD__:JSON.stringify({commit,built:new Date().toISOString()}), __WINDOWS_HELPER_SHA256__: JSON.stringify(buildWindowsHelper()) },
      build: { rollupOptions: { input: { index: 'src/main/index.ts', metadata: 'src/main/media/metadata.ts' } } }
    },
    preload: {},
    renderer: {
      server: { host: '127.0.0.1' },
      html: { cspNonce: nonce },
      plugins: [
        react(),
        tailwindcss(),
        {
          name: 'orbit:content-security-policy',
          transformIndexHtml() {
            return [{
              tag: 'meta',
              attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
              injectTo: 'head-prepend'
            }]
          }
        }
      ]
    }
  }
})
