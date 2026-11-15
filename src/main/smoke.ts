import { app, BrowserWindow, session } from 'electron'
import { APP_NAME } from '../shared/appName'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function until(cond: () => boolean | Promise<boolean>, ms = 5000): Promise<boolean> {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await cond()) return true
    await wait(50)
  }
  return false
}

// Real-window checks, driven by FATEQVIZ_SMOKE=1. Prints one "SMOKE {json}" line for tests/smoke.test.ts.
export function runSmoke(win: BrowserWindow, blocked: string[]): void {
  const timer = setTimeout(() => app.exit(1), 40000)
  const js = <T>(code: string) => win.webContents.executeJavaScript(code) as Promise<T>
  const click = (id: string) => js(`document.querySelector('[data-testid="${id}"]').click()`)
  const maxState = () => js<string>(`document.querySelector('[data-testid="btn-maximize"]').dataset.maximized`)

  let failedLoads = 0
  win.webContents.on('did-fail-load', () => failedLoads++)
  win.webContents.on('did-finish-load', async () => {
    const r: Record<string, unknown> = { title: win.getTitle(), appName: APP_NAME, failedLoads }
    r.rootChildren = await js('document.getElementById("root")?.children.length ?? 0')
    r.fateqviz = await js('typeof window.fateqviz')
    r.titlebar = await js('!!document.querySelector(\'[data-testid="titlebar"]\')')
    r.heading = await js('document.querySelector("h1")?.textContent')
    r.logo = await until(async () => await js<boolean>(`(() => { const i = document.querySelector('[data-testid="logo"]'); return !!i && i.complete && i.naturalWidth > 0 })()`))
    r.frameless = JSON.stringify(win.getSize()) === JSON.stringify(win.getContentSize())

    r.testids = await js(`['btn-minimize','btn-maximize','btn-close'].map(i => !!document.querySelector('[data-testid="'+i+'"]'))`)
    r.regions = await js(`(() => {
      const g = (s) => getComputedStyle(document.querySelector(s)).getPropertyValue('-webkit-app-region')
      return { bar: g('[data-testid="titlebar"]'), buttons: ['btn-minimize','btn-maximize','btn-close'].map(i => g('[data-testid="'+i+'"]')) }
    })()`)
    r.noPageScroll = await js('document.documentElement.scrollHeight <= window.innerHeight')

    // fonts
    r.fonts = await js(`Promise.all(['400 16px "Yeseva One"','400 16px "Underdog"','400 16px "Literata"','700 16px "Literata"'].map(async f => ({ f, n: (await document.fonts.load(f, 'Привет Hello')).length, ok: document.fonts.check(f, 'Привет Hello') })))`)

    // window buttons (window is shown only here)
    win.show()
    await wait(300)
    await click('btn-maximize')
    const max1 = await until(() => win.isMaximized())
    const icon1 = await until(async () => (await maxState()) === 'true')
    await click('btn-maximize')
    const max2 = await until(() => !win.isMaximized())
    const icon2 = await until(async () => (await maxState()) === 'false')
    await click('btn-minimize')
    const min = await until(() => win.isMinimized())
    win.restore()
    r.buttons = { max1, icon1, max2, icon2, min }

    // network: page fetch must be rejected by CSP; a probe through the session must be recorded in blocked
    r.pageFetchRejected = await js(`fetch('https://example.com').then(() => false, () => true)`)
    await session.defaultSession.fetch('https://example.com/probe').catch(() => undefined)
    r.blocked = blocked

    console.log('SMOKE ' + JSON.stringify(r))
    clearTimeout(timer)
    app.exit(0)
  })
}
