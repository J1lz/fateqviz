// Deterministic Android launcher icons and splash logo generator from assets/icon-source.{png,jpg}
// using headless Electron offscreen canvas (zero extra npm dependencies).
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const root = fileURLToPath(new URL('..', import.meta.url))
const resDir = join(root, 'android', 'app', 'src', 'main', 'res')

const DENSITIES = [
  { name: 'mdpi', legacy: 48, adaptive: 108 },
  { name: 'hdpi', legacy: 72, adaptive: 162 },
  { name: 'xhdpi', legacy: 96, adaptive: 216 },
  { name: 'xxhdpi', legacy: 144, adaptive: 324 },
  { name: 'xxxhdpi', legacy: 192, adaptive: 432 }
]

const ADAPTIVE_SCALE = 0.72
const SPLASH_CANVAS_SIZE = 576
const SPLASH_BADGE_DIAMETER = 310
const SPLASH_RING_COLOR = '#2B1F17'
const SPLASH_RING_WIDTH = 6

const LEGACY_SPLASH_DIRS = [
  'drawable-land-mdpi',
  'drawable-land-hdpi',
  'drawable-land-xhdpi',
  'drawable-land-xxhdpi',
  'drawable-land-xxxhdpi',
  'drawable-port-mdpi',
  'drawable-port-hdpi',
  'drawable-port-xhdpi',
  'drawable-port-xxhdpi',
  'drawable-port-xxxhdpi'
]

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

function decodeAndValidatePng(dataUrl, expectedSize, label) {
  const prefix = 'data:image/png;base64,'
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(prefix)) {
    throw new Error(`Unexpected PNG data URL for ${label}`)
  }
  const png = Buffer.from(dataUrl.slice(prefix.length), 'base64')
  if (png.length < 24 || !png.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error(`Invalid PNG signature for ${label}`)
  }
  const ihdrWidth = png.readUInt32BE(16)
  const ihdrHeight = png.readUInt32BE(20)
  if (ihdrWidth !== expectedSize || ihdrHeight !== expectedSize) {
    throw new Error(`Expected ${expectedSize}x${expectedSize} PNG for ${label}, got ${ihdrWidth}x${ihdrHeight}`)
  }
  return png
}

function writeFileEnsuringDir(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, content)
}

function removeIfEmptyDir(dirPath) {
  if (!existsSync(dirPath)) return
  if (readdirSync(dirPath).length === 0) {
    rmdirSync(dirPath)
  }
}

function cleanupLegacyResources() {
  const removed = []
  const legacySplashRoot = join(resDir, 'drawable', 'splash.png')
  if (existsSync(legacySplashRoot)) {
    rmSync(legacySplashRoot)
    removed.push('drawable/splash.png')
  }

  for (const dirName of LEGACY_SPLASH_DIRS) {
    const dirPath = join(resDir, dirName)
    const splashPng = join(dirPath, 'splash.png')
    if (existsSync(splashPng)) {
      rmSync(splashPng)
      removed.push(`${dirName}/splash.png`)
    }
    removeIfEmptyDir(dirPath)
  }

  const unusedBgVector = join(resDir, 'drawable', 'ic_launcher_background.xml')
  if (existsSync(unusedBgVector)) {
    rmSync(unusedBgVector)
    removed.push('drawable/ic_launcher_background.xml')
  }

  const unusedFgVector = join(resDir, 'drawable-v24', 'ic_launcher_foreground.xml')
  if (existsSync(unusedFgVector)) {
    rmSync(unusedFgVector)
    removed.push('drawable-v24/ic_launcher_foreground.xml')
  }
  removeIfEmptyDir(join(resDir, 'drawable-v24'))

  return removed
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
    width: SPLASH_CANVAS_SIZE,
    height: SPLASH_CANVAS_SIZE,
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

    const rendered = await win.webContents.executeJavaScript(`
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

          function makeCanvas(size) {
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              throw new Error('Failed to create 2D canvas context');
            }
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            return { canvas, ctx };
          }

          // Sample the four corners of the cropped master icon to match its background seamlessly.
          const sampleSize = 128;
          const { ctx: sampleCtx } = makeCanvas(sampleSize);
          sampleCtx.drawImage(img, sx, sy, side, side, 0, 0, sampleSize, sampleSize);
          const inset = 4;
          const points = [
            [inset, inset],
            [sampleSize - 1 - inset, inset],
            [inset, sampleSize - 1 - inset],
            [sampleSize - 1 - inset, sampleSize - 1 - inset]
          ];
          let rSum = 0;
          let gSum = 0;
          let bSum = 0;
          for (const [px, py] of points) {
            const d = sampleCtx.getImageData(px, py, 1, 1).data;
            rSum += d[0];
            gSum += d[1];
            bSum += d[2];
          }
          const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
          const bgHex = '#' + toHex(rSum / points.length) + toHex(gSum / points.length) + toHex(bSum / points.length);

          const densities = ${JSON.stringify(DENSITIES)};
          const adaptiveScale = ${ADAPTIVE_SCALE};
          const outputs = {};

          for (const d of densities) {
            // Legacy square icon
            {
              const { canvas, ctx } = makeCanvas(d.legacy);
              ctx.clearRect(0, 0, d.legacy, d.legacy);
              ctx.drawImage(img, sx, sy, side, side, 0, 0, d.legacy, d.legacy);
              outputs['mipmap-' + d.name + '/ic_launcher.png'] = {
                size: d.legacy,
                dataUrl: canvas.toDataURL('image/png')
              };
            }

            // Round icon (clean circular clip)
            {
              const { canvas, ctx } = makeCanvas(d.legacy);
              ctx.clearRect(0, 0, d.legacy, d.legacy);
              ctx.save();
              ctx.beginPath();
              ctx.arc(d.legacy / 2, d.legacy / 2, d.legacy / 2, 0, Math.PI * 2);
              ctx.closePath();
              ctx.clip();
              ctx.drawImage(img, sx, sy, side, side, 0, 0, d.legacy, d.legacy);
              ctx.restore();
              outputs['mipmap-' + d.name + '/ic_launcher_round.png'] = {
                size: d.legacy,
                dataUrl: canvas.toDataURL('image/png')
              };
            }

            // Adaptive foreground icon (108dp canvas filled with seamless bgHex, icon scaled into 66dp safe zone)
            {
              const { canvas, ctx } = makeCanvas(d.adaptive);
              ctx.fillStyle = bgHex;
              ctx.fillRect(0, 0, d.adaptive, d.adaptive);
              const drawSize = Math.round(d.adaptive * adaptiveScale);
              const offset = Math.round((d.adaptive - drawSize) / 2);

              // Feather only the outer empty parchment margin of the source onto bgHex so zero square seam appears.
              const { canvas: fgCanvas, ctx: fgCtx } = makeCanvas(drawSize);
              fgCtx.drawImage(img, sx, sy, side, side, 0, 0, drawSize, drawSize);
              const r = drawSize / 2;
              const mask = fgCtx.createRadialGradient(r, r, r * 0.78, r, r, r);
              mask.addColorStop(0, 'rgba(0,0,0,1)');
              mask.addColorStop(1, 'rgba(0,0,0,0)');
              fgCtx.globalCompositeOperation = 'destination-in';
              fgCtx.fillStyle = mask;
              fgCtx.fillRect(0, 0, drawSize, drawSize);

              ctx.drawImage(fgCanvas, offset, offset);
              outputs['mipmap-' + d.name + '/ic_launcher_foreground.png'] = {
                size: d.adaptive,
                dataUrl: canvas.toDataURL('image/png')
              };
            }
          }

          // Splash icon (576x576 transparent canvas with centered circular badge ~54% diameter)
          {
            const canvasSize = ${SPLASH_CANVAS_SIZE};
            const badgeDiameter = ${SPLASH_BADGE_DIAMETER};
            const ringWidth = ${SPLASH_RING_WIDTH};
            const ringColor = ${JSON.stringify(SPLASH_RING_COLOR)};
            const { canvas, ctx } = makeCanvas(canvasSize);
            ctx.clearRect(0, 0, canvasSize, canvasSize);
            const cx = canvasSize / 2;
            const cy = canvasSize / 2;
            const clipRadius = badgeDiameter / 2 - ringWidth / 2;

            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, clipRadius, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();
            const drawSide = clipRadius * 2;
            ctx.drawImage(img, sx, sy, side, side, cx - clipRadius, cy - clipRadius, drawSide, drawSide);
            ctx.restore();

            ctx.beginPath();
            ctx.arc(cx, cy, clipRadius, 0, Math.PI * 2);
            ctx.lineWidth = ringWidth;
            ctx.strokeStyle = ringColor;
            ctx.stroke();

            outputs['drawable-xxxhdpi/ic_splash_logo.png'] = {
              size: canvasSize,
              dataUrl: canvas.toDataURL('image/png')
            };
          }

          resolve({ width: w, height: h, bgHex, outputs });
        };
        img.onerror = () => reject(new Error('Failed to decode master icon image'));
        img.src = ${JSON.stringify(sourceDataUrl)};
      })
    `)

    if (typeof rendered?.bgHex !== 'string' || !/^#[0-9A-F]{6}$/.test(rendered.bgHex)) {
      throw new Error(`Invalid sampled background color: ${String(rendered?.bgHex)}`)
    }

    const writtenPngs = []
    for (const [relPath, entry] of Object.entries(rendered.outputs)) {
      const png = decodeAndValidatePng(entry.dataUrl, entry.size, relPath)
      writeFileEnsuringDir(join(resDir, relPath), png)
      writtenPngs.push(`${relPath} (${entry.size}x${entry.size}, ${png.length} bytes)`)
    }

    const bgXml = `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${rendered.bgHex}</color>\n</resources>\n`
    writeFileEnsuringDir(join(resDir, 'values', 'ic_launcher_background.xml'), bgXml)

    const adaptiveXml =
      '<?xml version="1.0" encoding="utf-8"?>\n' +
      '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n' +
      '    <background android:drawable="@color/ic_launcher_background" />\n' +
      '    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n' +
      '</adaptive-icon>\n'
    writeFileEnsuringDir(join(resDir, 'mipmap-anydpi-v26', 'ic_launcher.xml'), adaptiveXml)
    writeFileEnsuringDir(join(resDir, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'), adaptiveXml)

    const removed = cleanupLegacyResources()

    console.log(
      `android:icons: source ${source.path} (${rendered.width}x${rendered.height}), sampled bg ${rendered.bgHex}, wrote ${writtenPngs.length} PNGs, removed ${removed.length} legacy files`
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
  const tmpDir = mkdtempSync(join(tmpdir(), 'fateqviz-android-icon-'))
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
