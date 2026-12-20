// Rasterize the vector once using the same Chromium engine as the application.
const { app, BrowserWindow } = require('electron')
const { readFileSync, writeFileSync } = require('node:fs')
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true } })
  await win.loadURL('about:blank')
  const src = 'data:image/svg+xml;base64,' + readFileSync('build/orbit.svg').toString('base64')
  const sizes = [16, 24, 32, 48, 64, 128, 256]
  const header = Buffer.alloc(6 + sizes.length * 16)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(sizes.length, 4)
  const images = [header]
  let offset = header.length
  for (const size of [...sizes, 192, 512]) {
    const data = await win.webContents.executeJavaScript(`(async () => {
      const img = new Image()
      img.src = '${src}'
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = ${size}
      canvas.getContext('2d').drawImage(img, 0, 0, ${size}, ${size})
      return canvas.toDataURL()
    })()`)
    const png = Buffer.from(data.split(',')[1], 'base64')
    if (size === 256) writeFileSync('build/icon.png', png)
    if (!sizes.includes(size)) {
      writeFileSync('mobile/public/icon-' + size + '.png', png)
      continue
    }
    const index = 6 + 16 * sizes.indexOf(size)
    header[index] = header[index + 1] = size % 256
    header.writeUInt16LE(1, index + 4)
    header.writeUInt16LE(32, index + 6)
    header.writeUInt32LE(png.length, index + 8)
    header.writeUInt32LE(offset, index + 12)
    offset += png.length
    images.push(png)
  }
  writeFileSync('build/icon.ico', Buffer.concat(images))
  app.quit()
}).catch(error => { console.error(error); app.exit(1) })
