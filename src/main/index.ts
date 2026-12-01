import { app, BrowserWindow, clipboard, ipcMain, nativeImage, protocol, session } from 'electron'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import appIconPath from '../../assets/icon-256.png?asset'
import { APP_NAME } from '../shared/appName'
import type { Result } from '../shared/dbTypes'
import { MEDIA_PROTOCOL } from '../shared/media'
import { registerBackupIpc } from './backupIpc'
import { registerMediaIpc, registerMediaProtocol } from './mediaIpc'
import { isAllowedRequestUrl } from './security'
import { runSmoke } from './smoke'
import { closeDb, openAppDb } from './db/connection'
import { registerDbIpc } from './db/ipc'
import { resolveDataDir } from './dataDir'

const devUrl = process.env['ELECTRON_RENDERER_URL']
const smoke = process.env['FATEQVIZ_SMOKE'] === '1'
const blocked: string[] = []

protocol.registerSchemesAsPrivileged([
  {
    scheme: MEDIA_PROTOCOL,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: false,
      bypassCSP: false
    }
  }
])

// Test/smoke override only. Must run before app 'ready' so Chromium caches land in the same folder.
// A smoke run without FATEQVIZ_DATA_DIR exits here, before any database, window or file is created.
try {
  const dir = resolveDataDir(process.env, app.getPath('userData'))
  app.setPath('userData', dir)
  app.setPath('sessionData', dir)
} catch (e) {
  console.error(`[fateqviz] ${(e as Error).message}`)
  process.exit(2)
}

function loadAppIcon() {
  try {
    const img = nativeImage.createFromBuffer(readFileSync(appIconPath))
    return img.isEmpty() ? undefined : img
  } catch {
    return undefined
  }
}

function createWindow(): void {
  const icon = loadAppIcon()
  const win = new BrowserWindow({
    width: 1000,
    height: 700,
    minWidth: 800,
    minHeight: 560,
    resizable: true,
    frame: false,
    backgroundColor: '#D8C29A',
    title: APP_NAME,
    icon,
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
  win.webContents.on('will-attach-webview', (e) => e.preventDefault())

  // Handlers act on the window that sent the message; only this one window exists for now.
  ipcMain.on('win:minimize', () => win.minimize())
  ipcMain.on('win:toggle-maximize', () => (win.isMaximized() ? win.unmaximize() : win.maximize()))
  ipcMain.on('win:close', () => win.close())
  ipcMain.handle('win:is-maximized', () => win.isMaximized())
  win.on('maximize', () => win.webContents.send('win:maximized', true))
  win.on('unmaximize', () => win.webContents.send('win:maximized', false))

  if (smoke) runSmoke(win, blocked)

  if (devUrl) {
    devDiagnostics(win)
    win.loadURL(devUrl).catch(() => undefined) // failure is logged and retried by devDiagnostics
  } else win.loadFile(join(__dirname, '../renderer/index.html'))
}

// Dev only: make a blank window visible in the terminal.
function devDiagnostics(win: BrowserWindow): void {
  const wc = win.webContents
  const log = (...a: unknown[]) => console.log('[dev]', ...a)
  let tries = 0
  wc.on('did-fail-load', (_e, code, desc, url, isMainFrame) => {
    log('did-fail-load', { code, desc, url, isMainFrame })
    // Dev server may not accept connections yet: retry the main frame a few times.
    if (isMainFrame && code !== -3 && tries++ < 10) setTimeout(() => void wc.loadURL(url).catch(() => undefined), 300)
  })
  wc.on('render-process-gone', (_e, d) => log('render-process-gone', d))
  wc.on('preload-error', (_e, path, err) => log('preload-error', path, err.message))
  wc.on('console-message', (e) => {
    if (e.level === 'warning' || e.level === 'error') log('console', e.level, e.message)
  })
  wc.on('did-finish-load', async () => {
    const dom = await wc.executeJavaScript(
      `({ rootChildren: document.getElementById('root')?.children.length, bodyTextLength: document.body.innerText.length, fateqviz: typeof window.fateqviz, h1: document.querySelector('h1')?.textContent, titlebar: !!document.querySelector('[data-testid="titlebar"]') })`
    )
    log('DOM', JSON.stringify(dom))
  })
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, cb) => cb(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  session.defaultSession.webRequest.onBeforeRequest((details, cb) => {
    const ok = isAllowedRequestUrl(details.url, devUrl)
    if (!ok) blocked.push(details.url)
    cb({ cancel: !ok })
  })
  const getDataDir = () => app.getPath('userData')
  openAppDb(getDataDir())
  registerMediaProtocol(getDataDir)
  registerDbIpc(getDataDir) // once, not per window
  registerMediaIpc(getDataDir)
  registerBackupIpc(getDataDir, () => app.getVersion())
  const MAX_COPY_TEXT_LEN = 20_000
  ipcMain.handle('app:copy-text', async (_event, text: unknown): Promise<Result<true>> => {
    if (typeof text !== 'string' || text.length === 0 || text.length > MAX_COPY_TEXT_LEN) {
      return { ok: false, error: 'Invalid input' }
    }
    try {
      await clipboard.writeText(text)
      return { ok: true, data: true }
    } catch {
      return { ok: false, error: 'Clipboard error' }
    }
  })
  createWindow()
})

app.on('will-quit', closeDb)

app.on('window-all-closed', () => app.quit())
