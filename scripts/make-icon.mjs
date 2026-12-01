// Deterministic Windows .ico and derived PNG generator from assets/icon-source.{png,jpg} using headless Electron (zero extra npm deps).
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SIZES = [16, 32, 48, 64, 128, 256]
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const root = fileURLToPath(new URL('..', import.meta.url))

function resolveIconSource() {
  const pngPath = join(root, 'assets', 'icon-source.png')
  const jpgPath = join(root, 'assets', 'icon-source.jpg')
  const hasPng = existsSync(pngPath)
  const hasJpg = existsSync(jpgPath)

  if (hasPng && hasJpg) {
    throw new Error('Both assets/icon-source.png and assets/icon-source.jpg exist. Keep exactly one master icon file.')
  }
  if (!hasPng && !hasJpg) {
    throw new Error('Missing master icon source: expected assets/icon-source.png or assets/icon-source.jpg.')
  }

  return hasPng ? { path: pngPath, mime: 'image/png' } : { path: jpgPath, mime: 'image/jpeg' }
}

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
    const source = resolveIconSource()
    const sourceBase64 = readFileSync(source.path).toString('base64')
    const sourceDataUrl = `data:${source.mime};base64,${sourceBase64}`
    const dataUrls = await win.webContents.executeJavaScript(`
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const w = img.naturalWidth;
          const h = img.naturalHeight;
          if (!w || !h) {
            reject(new Error('Master icon image has invalid dimensions'));
            return;
          }
          const side = Math.min(w, h);
          const sx = Math.floor((w - side) / 2);
          const sy = Math.floor((h - side) / 2);
          const sizes = ${JSON.stringify(SIZES)};
          const out = {};
          for (const size of sizes) {
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Failed to create 2D canvas context'));
              return;
            }
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.clearRect(0, 0, size, size);
            ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
            out[size] = canvas.toDataURL('image/png');
          }
          resolve({ width: w, height: h, frames: out });
        };
        img.onerror = () => reject(new Error('Failed to decode master icon image'));
        img.src = ${JSON.stringify(sourceDataUrl)};
      })
    `)

    const frames = []
    const prefix = 'data:image/png;base64,'
    for (const size of SIZES) {
      const dataUrl = dataUrls?.frames?.[size]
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
    const icoPath = join(root, 'assets', 'icon.ico')
    const png256Path = join(root, 'assets', 'icon-256.png')
    const png64Path = join(root, 'assets', 'icon-64.png')
    const frame256 = frames.find((f) => f.size === 256)
    const frame64 = frames.find((f) => f.size === 64)
    if (!frame256 || !frame64) {
      throw new Error('Missing required 256 px or 64 px PNG frame')
    }

    writeFileSync(icoPath, ico)
    writeFileSync(png256Path, frame256.png)
    writeFileSync(png64Path, frame64.png)

    const previewPath = process.env['FATEQVIZ_ICON_PREVIEW']
    if (previewPath) {
      writeFileSync(previewPath, frame256.png)
    }

    console.log(
      `icon: source ${source.path} (${dataUrls.width}x${dataUrls.height}) -> icon.ico (${ico.length} bytes, sizes: ${SIZES.join(', ')}), icon-256.png (${frame256.png.length} bytes), icon-64.png (${frame64.png.length} bytes)`
    )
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
  // Validate source before launching Electron so missing/duplicate errors fail fast and clearly.
  resolveIconSource()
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
