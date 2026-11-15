import { app, BrowserWindow, session } from 'electron'
import { join } from 'node:path'

const TITLE = 'CardForge'
const devUrl = process.env['ELECTRON_RENDERER_URL']
const smoke = process.env['CARDFORGE_SMOKE'] === '1'
const blocked: string[] = []

// Only local files and (in dev) the Vite dev server may be loaded. Everything else is cancelled.
function isAllowed(url: string): boolean {
  if (/^(file|devtools|data|blob):/.test(url)) return true
  return !!devUrl && new URL(url).host === new URL(devUrl).host
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1000,
    height: 700,
    title: TITLE,
    show: !smoke,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())

  if (smoke) {
    const timer = setTimeout(() => app.exit(1), 30000)
    win.webContents.on('did-finish-load', async () => {
      const heading = await win.webContents.executeJavaScript('document.querySelector("h1")?.textContent')
      console.log('SMOKE ' + JSON.stringify({ title: win.getTitle(), heading, blocked }))
      clearTimeout(timer)
      app.exit(0)
    })
  }

  if (devUrl) win.loadURL(devUrl)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

app.whenReady().then(() => {
  session.defaultSession.webRequest.onBeforeRequest((details, cb) => {
    const ok = isAllowed(details.url)
    if (!ok) blocked.push(details.url)
    cb({ cancel: !ok })
  })
  createWindow()
})

app.on('window-all-closed', () => app.quit())
