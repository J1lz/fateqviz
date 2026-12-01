// Deterministic Windows .ico generator from assets/logo.svg using headless Electron (zero extra npm deps).
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SIZES = [16, 32, 48, 64, 128, 256]
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const root = fileURLToPath(new URL('..', import.meta.url))

function packIco(frames) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type = ICO
  header.writeUInt16LE(frames.length, 4)

  const dirSize = frames.length * 16
  let offset = header.length + dirSize
  const entries = []

  for (const { size, png } of frames) {
    const entry = Buffer.alloc(16)
    entry.writeUInt8(size === 256 ? 0 : size, 0) // width (0 means 256)
    entry.writeUInt8(size === 256 ? 0 : size, 1) // height (0 means 256)
    entry.writeUInt8(0, 2) // color count
    entry.writeUInt8(0, 3) // reserved
    entry.writeUInt16LE(1, 4) // color planes
    entry.writeUInt16LE(32, 6) // bits per pixel
    entry.writeUInt32LE(png.length, 8)
    entry.writeUInt32LE(offset, 12)
    entries.push(entry)
    offset += png.length
  }

  return Buffer.concat([header, ...entries, ...frames.map((f) => f.png)])
}

async function runInElectron() {
  const electron = await import('electron')
  const { app, BrowserWindow } = electron

  const tmpUserData = process.env['FATEQVIZ_ICON_USER_DATA']
  if (!tmpUserData) {
    throw new Error('FATEQVIZ_ICON_USER_DATA is required so %APPDATA% is never touched')
  }
  app.setPath('userData', tmpUserData)
  app.setPath('sessionData', tmpUserData)
  app.disableHardwareAcceleration()

  await app.whenReady()

  const win = new BrowserWindow({
    width: 256,
    height: 256,
    show: false,
    transparent: true,
    webPreferences: {
      offscreen: true,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  try {
    await win.loadURL('data:text/html;charset=utf-8,<!doctype html><html><body style="margin:0;background:transparent"></body></html>')
    const svgRaw = readFileSync(join(root, 'assets', 'logo.svg'), 'utf8')
    const frames = []

    for (const size of SIZES) {
      const sizedSvg = svgRaw.replace(/<svg\b([^>]*)>/, `<svg$1 width="${size}" height="${size}">`)
      const svgBase64 = Buffer.from(sizedSvg, 'utf8').toString('base64')
      const dataUrl = await win.webContents.executeJavaScript(`
        new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = ${size};
            canvas.height = ${size};
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, ${size}, ${size});
            ctx.drawImage(img, 0, 0, ${size}, ${size});
            resolve(canvas.toDataURL('image/png'));
          };
          img.onerror = () => reject(new Error('Failed to load SVG at size ${size}'));
          img.src = 'data:image/svg+xml;base64,${svgBase64}';
        })
      `)

      const prefix = 'data:image/png;base64,'
      if (typeof dataUrl !== 'string' || !dataUrl.startsWith(prefix)) {
        throw new Error(`Unexpected data URL for size ${size}`)
      }
      const png = Buffer.from(dataUrl.slice(prefix.length), 'base64')
      if (!png.subarray(0, 8).equals(PNG_SIG)) {
        throw new Error(`Invalid PNG signature for size ${size}`)
      }
      const ihdrWidth = png.readUInt32BE(16)
      const ihdrHeight = png.readUInt32BE(20)
      if (ihdrWidth !== size || ihdrHeight !== size) {
        throw new Error(`Expected ${size}x${size} PNG, got ${ihdrWidth}x${ihdrHeight}`)
      }
      frames.push({ size, png })
    }

    const ico = packIco(frames)
    const outPath = join(root, 'assets', 'icon.ico')
    writeFileSync(outPath, ico)

    const previewPath = process.env['FATEQVIZ_ICON_PREVIEW']
    if (previewPath) {
      const frame256 = frames.find((f) => f.size === 256)
      if (frame256) writeFileSync(previewPath, frame256.png)
    }

    console.log(`icon: wrote ${outPath} (${ico.length} bytes, sizes: ${SIZES.join(', ')})`)
  } finally {
    if (!win.isDestroyed()) win.destroy()
    app.quit()
  }
}

if (process.versions.electron) {
  runInElectron().catch((err) => {
    console.error(err)
    process.exit(1)
  })
} else {
  const electronPath = createRequire(import.meta.url)('electron')
  const tmpDir = mkdtempSync(join(tmpdir(), 'fateqviz-icon-'))
  try {
    const env = { ...process.env, FATEQVIZ_ICON_USER_DATA: tmpDir }
    delete env.ELECTRON_RUN_AS_NODE
    const res = spawnSync(electronPath, [fileURLToPath(import.meta.url)], {
      cwd: root,
      env,
      stdio: 'inherit',
      timeout: 60000
    })
    if (res.error) throw res.error
    process.exit(res.status ?? 1)
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
}
