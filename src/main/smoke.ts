import { app, BrowserWindow, session } from 'electron'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { APP_NAME } from '../shared/appName'
import { cardCountLabel } from '../shared/plural'
import { STRINGS, langOf } from '../renderer/strings'
import { DB_FILE, closeDb } from './db/connection'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function until(cond: () => boolean | Promise<boolean>, ms = 5000): Promise<boolean> {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await cond()) return true
    await wait(50)
  }
  return false
}

const SET_TITLE = 'Smoke set'
const TERMS = ['T1', 'T2', 'T3', 'T4', 'T5']
type Row = { id: number; title: string; card_count: number }

// Real-window checks, driven by FATEQVIZ_SMOKE=1. FATEQVIZ_SMOKE_PHASE: "1" (default) window checks + create scenario,
// "2" persistence + delete scenario in a new process, "shots" screenshots into FATEQVIZ_SHOTS_DIR.
// Prints one "SMOKE {json}" line for tests/smoke.test.ts and scripts/smoke-dev.mjs.
export function runSmoke(win: BrowserWindow, blocked: string[]): void {
  const phase = process.env['FATEQVIZ_SMOKE_PHASE'] ?? '1'
  const timer = setTimeout(() => app.exit(1), 90000)
  const wc = win.webContents
  const js = <T>(code: string) => wc.executeJavaScript(code) as Promise<T>
  const q = (id: string) => `document.querySelector('[data-testid="${id}"]')`
  const row = (i: number, id: string) => `document.querySelectorAll('[data-testid="card-row"]')[${i}].querySelector('[data-testid="${id}"]')`
  const click = (id: string) => js(`${q(id)}.click()`)
  const focus = (id: string) => js(`${q(id)}.focus()`)
  const exists = (id: string) => js<boolean>(`!!${q(id)}`)
  const text = (id: string) => js<string | null>(`${q(id)}?.textContent ?? null`)
  const count = (id: string) => js<number>(`document.querySelectorAll('[data-testid="${id}"]').length`)
  const waitFor = (id: string) => until(() => exists(id), 8000)
  const gone = (id: string) => until(async () => !(await exists(id)), 8000)
  // Controlled React inputs: native value setter, then a real input event.
  const setValue = (el: string, v: string) =>
    js(`(() => { const e = ${el}; const p = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(p, 'value').set.call(e, ${JSON.stringify(v)}); e.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  const terms = () => js<string[]>(`[...document.querySelectorAll('[data-testid="card-term"]')].map(e => e.value)`)
  const defs = () => js<string[]>(`[...document.querySelectorAll('[data-testid="card-def"]')].map(e => e.value)`)
  const termsAre = (want: string[]) => until(async () => JSON.stringify(await terms()) === JSON.stringify(want))
  const activeId = () => js<string>(`document.activeElement?.dataset?.testid ?? document.activeElement?.tagName ?? ''`)
  const key = async (keyCode: string, char?: string) => {
    wc.sendInputEvent({ type: 'keyDown', keyCode })
    if (char) wc.sendInputEvent({ type: 'char', keyCode: char })
    wc.sendInputEvent({ type: 'keyUp', keyCode })
    await wait(60)
  }
  const tabs = async (n: number) => {
    const seen: string[] = []
    for (let i = 0; i < n; i++) {
      await key('Tab')
      seen.push(await activeId())
    }
    return seen
  }
  const sets = () => js<{ ok: boolean; data: Row[] }>('window.fateqviz.db.listSets()')
  const cards = (id: number) => js<{ ok: boolean; data: { term: string; definition: string }[] }>(`window.fateqviz.db.listCards(${id})`)
  const homeLoaded = () => until(() => js<boolean>(`${q('home')}?.dataset.loaded === 'true'`))
  const editorLoaded = () => until(() => js<boolean>(`${q('editor')}?.dataset.loaded === 'true'`))
  const tile = async () => ({ title: await text('deck-title'), count: await text('deck-count'), tiles: await count('deck') })
  const reloaded = async () => {
    const p = new Promise<void>((r) => wc.once('did-finish-load', () => r()))
    wc.reload()
    await p
  }
  const shot = async (dir: string, name: string) => {
    await wait(250)
    writeFileSync(join(dir, name), (await wc.capturePage()).toPNG())
  }

  let failedLoads = 0
  wc.on('did-fail-load', () => failedLoads++)

  async function scenarioA(S: (typeof STRINGS)['en'], lang: 'en' | 'ru') {
    const a: Record<string, unknown> = {}
    await homeLoaded()
    a.emptyShown = await exists('empty')
    await js('document.activeElement.blur()')
    a.homeTabs = await tabs(8)

    // dialog: role, aria, focus in, trap, Escape, focus back to the opener
    await focus('btn-new-set')
    await click('btn-new-set')
    a.dialogOpened = await waitFor('dialog')
    a.dialogAttrs = await js(`(() => { const d = ${q('dialog')}; return { role: d.getAttribute('role'), modal: d.getAttribute('aria-modal'), label: document.getElementById(d.getAttribute('aria-labelledby'))?.textContent } })()`)
    a.focusInDialog = await js(`${q('dialog')}.contains(document.activeElement)`)
    await tabs(7)
    a.focusTrapped = await js(`${q('dialog')}.contains(document.activeElement)`)
    await key('Escape')
    a.escapeClosed = await gone('dialog')
    a.focusReturned = (await activeId()) === 'btn-new-set'

    // empty title: inline error with icon, then a real create
    await click('btn-new-set')
    await waitFor('dialog')
    await click('new-create')
    a.emptyTitleError = (await waitFor('new-error')) && (await text('new-error')) === S.errTitleEmpty
    a.emptyTitleErrorIcon = await js(`!!${q('new-error')}?.querySelector('svg')`)
    await setValue(q('new-title'), SET_TITLE)
    await setValue(q('new-description'), 'for the smoke test')
    await click('new-create')
    a.editorOpened = (await waitFor('editor')) && (await editorLoaded())
    a.editorHeading = await js('document.querySelector("h1")?.textContent')

    // 5 cards; Enter in the definition field adds
    for (let i = 0; i < TERMS.length; i++) {
      await setValue(q('add-term'), TERMS[i])
      await setValue(q('add-def'), 'D' + (i + 1))
      await focus('add-def')
      await key('Enter', '\r')
      await until(async () => (await count('card-row')) === i + 1)
    }
    a.afterAdd = await terms()
    a.addRefocused = (await activeId()) === 'add-term'
    a.addCleared = await js(`${q('add-term')}.value === '' && ${q('add-def')}.value === ''`)
    await click('add-submit')
    a.addEmptyError = (await waitFor('add-error')) && (await text('add-error')) === S.errBothRequired

    // accessible names, disabled ends, Tab order through the editor
    a.namesOk = await js(`[...document.querySelectorAll('[data-testid="card-row"] input, [data-testid="card-row"] button')].every(e => (e.getAttribute('aria-label') || '').length > 0)`)
    a.upDisabledFirst = await js(`${row(0, 'card-up')}.disabled`)
    a.downDisabledLast = await js(`${row(TERMS.length - 1, 'card-down')}.disabled`)
    await focus('btn-back')
    a.editorTabs = await tabs(32)

    // edit row 3 (blur saves); an empty definition is rejected and restored
    await js(`${row(2, 'card-term')}.focus()`)
    await setValue(row(2, 'card-term'), 'T3 edited')
    await js(`${row(2, 'card-term')}.blur()`)
    a.editStored = await until(async () => {
      const id = (await sets()).data[0].id
      return (await cards(id)).data[2]?.term === 'T3 edited'
    })
    await js(`${row(0, 'card-def')}.focus()`)
    await setValue(row(0, 'card-def'), '')
    await js(`${row(0, 'card-def')}.blur()`)
    a.emptyCardError = await waitFor('card-error')
    a.emptyCardRestored = await until(async () => (await defs())[0] === 'D1')

    // delete T2, move T5 up, move T1 down
    await js(`${row(1, 'card-delete')}.click()`)
    a.afterDelete = (await termsAre(['T1', 'T3 edited', 'T4', 'T5'])) && (await text('editor-count')) === cardCountLabel(4, lang)
    await js(`${row(3, 'card-up')}.click()`)
    await termsAre(['T1', 'T3 edited', 'T5', 'T4'])
    await js(`${row(0, 'card-down')}.click()`)
    a.afterMoves = await termsAre(['T3 edited', 'T1', 'T5', 'T4'])

    await click('btn-back')
    await homeLoaded()
    await until(async () => (await count('deck')) === 1)
    a.tile = await tile()
    a.expectedTile = { title: SET_TITLE, count: cardCountLabel(4, lang), tiles: 1 }
    return a
  }

  async function scenarioB(S: (typeof STRINGS)['en'], lang: 'en' | 'ru') {
    const b: Record<string, unknown> = {}
    await homeLoaded()
    await until(async () => (await count('deck')) === 1)
    b.tile = await tile()
    b.expectedTile = { title: SET_TITLE, count: cardCountLabel(4, lang), tiles: 1 }
    await js('document.activeElement.blur()')
    b.homeTabs = await tabs(8)
    await click('deck')
    b.editorOpened = (await waitFor('editor')) && (await editorLoaded())
    b.terms = await terms()
    b.defs = await defs()

    // cancel first: nothing changes, focus returns to the opener
    await focus('btn-delete-set')
    await click('btn-delete-set')
    b.confirmOpened = await waitFor('dialog')
    b.confirmBody = await text('confirm-body')
    b.expectedBody = S.confirmDeleteBody.replace('{title}', SET_TITLE).replace('{count}', cardCountLabel(4, lang))
    b.confirmAttrs = await js(`(() => { const d = ${q('dialog')}; return { role: d.getAttribute('role'), modal: d.getAttribute('aria-modal'), label: document.getElementById(d.getAttribute('aria-labelledby'))?.textContent } })()`)
    await click('confirm-cancel')
    b.cancelClosed = await gone('dialog')
    b.focusReturned = (await activeId()) === 'btn-delete-set'
    b.stillThere = (await sets()).data.length === 1 && (await cards((await sets()).data[0].id)).data.length === 4

    // Escape also cancels
    await click('btn-delete-set')
    await waitFor('dialog')
    await key('Escape')
    b.escapeClosed = await gone('dialog')

    await click('btn-delete-set')
    await waitFor('dialog')
    await click('confirm-ok')
    await homeLoaded()
    b.emptyAfterDelete = await waitFor('empty')
    b.setsLeft = (await sets()).data.length
    return b
  }

  async function shots(S: (typeof STRINGS)['en']) {
    const dir = process.env['FATEQVIZ_SHOTS_DIR']
    if (!dir) throw new Error('FATEQVIZ_SHOTS_DIR is not set')
    mkdirSync(dir, { recursive: true })
    win.setSize(1000, 700)
    await wait(300)
    await homeLoaded()
    await shot(dir, 'stage2-empty.png')
    const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ term: `Term ${i + 1}`, definition: `Definition ${i + 1}` }))
    const seed: [string, number][] = [
      ['Biology', 0],
      ['Introduction to organic chemistry and the nomenclature of hydrocarbons for second-year students', 1],
      ['Слова', 2],
      ['Неправильные глаголы английского языка и их формы для подготовки к экзамену', 5],
      ['Capitals of Europe', 21],
      ['История', 120]
    ]
    for (const [title, n] of seed) {
      await js(`window.fateqviz.db.createSet(${JSON.stringify({ title, description: '', cards: mk(n) })})`)
    }
    await reloaded()
    await homeLoaded()
    await until(async () => (await count('deck')) === 6)
    await js('document.activeElement.blur()')
    await shot(dir, 'stage2-home.png')
    // editor with 5 cards: pick the tile by its title (list order is the db's business)
    await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.startsWith('Неправильные')).click()`)
    await waitFor('editor')
    await editorLoaded()
    await until(async () => (await count('card-row')) === 5)
    await shot(dir, 'stage2-editor.png')
    await click('btn-delete-set')
    await waitFor('dialog')
    await shot(dir, 'stage2-confirm.png')
    void S
    return { dir, tiles: 6 }
  }

  wc.once('did-finish-load', async () => {
    const r: Record<string, unknown> = { phase }
    try {
      win.show()
      wc.focus()
      await wait(300)
      const lang = langOf(await js<string>('navigator.language'))
      const S = STRINGS[lang]
      r.lang = lang
      r.title = win.getTitle()
      r.appName = APP_NAME
      r.failedLoads = failedLoads
      r.userData = app.getPath('userData')
      r.dbFile = DB_FILE
      r.rootChildren = await js('document.getElementById("root")?.children.length ?? 0')
      r.fateqviz = await js('typeof window.fateqviz')
      r.titlebar = await js(`!!${q('titlebar')}`)
      r.titlebarText = await text('titlebar')
      await homeLoaded()
      r.heading = await js('document.querySelector("h1")?.textContent')
      r.expectedHeading = S.mySets
      r.logo = await until(() => js<boolean>(`(() => { const i = ${q('logo')}; return !!i && i.complete && i.naturalWidth > 0 })()`))
      r.testids = await js(`['btn-minimize','btn-maximize','btn-close'].map(i => !!document.querySelector('[data-testid="'+i+'"]'))`)

      if (phase === 'shots') r.shots = await shots(S)
      else if (phase === '2') r.scenario = await scenarioB(S, lang)
      else {
        r.scenario = await scenarioA(S, lang)
        r.frameless = JSON.stringify(win.getSize()) === JSON.stringify(win.getContentSize())
        r.regions = await js(`(() => {
          const g = (s) => getComputedStyle(document.querySelector(s)).getPropertyValue('-webkit-app-region')
          return { bar: g('[data-testid="titlebar"]'), buttons: ['btn-minimize','btn-maximize','btn-close'].map(i => g('[data-testid="'+i+'"]')) }
        })()`)
        r.noPageScroll = await js('document.documentElement.scrollHeight <= window.innerHeight')
        r.fonts = await js(`Promise.all(['400 16px "Yeseva One"','400 16px "Underdog"','400 16px "Literata"','700 16px "Literata"'].map(async f => ({ f, n: (await document.fonts.load(f, 'Привет Hello')).length, ok: document.fonts.check(f, 'Привет Hello') })))`)

        // window buttons
        const maxState = () => js<string>(`${q('btn-maximize')}.dataset.maximized`)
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
      }
    } catch (e) {
      r.crash = String(e)
    }
    console.log('SMOKE ' + JSON.stringify(r))
    clearTimeout(timer)
    closeDb() // app.exit() skips will-quit
    app.exit(r.crash ? 1 : 0)
  })
}
