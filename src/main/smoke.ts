import { app, BrowserWindow, clipboard, session } from 'electron'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { buildAiImportPrompt } from '../shared/aiImport'
import { APP_NAME } from '../shared/appName'
import { cardCountLabel, folderCountLabel, mediaCountLabel, setCountLabel } from '../shared/plural'
import { STRINGS, langOf } from '../renderer/strings'
import { setSmokeDialogResolver } from './backupIpc'
import { setSmokeMediaDialogResolver } from './mediaIpc'
import { DB_FILE, closeDb, getDb } from './db/connection'

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function pngCrc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii')
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(pngCrc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crc])
}

// Programmatically generates an original 1930s-palette geometric momentum diagram PNG (zero external assets).
function makeOriginalDiagramPng(width: number, height: number): Buffer {
  const rgba = Buffer.alloc(width * height * 4)
  const setPx = (x: number, y: number, r: number, g: number, b: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return
    const off = (y * width + x) * 4
    rgba[off] = r
    rgba[off + 1] = g
    rgba[off + 2] = b
    rgba[off + 3] = 255
  }
  const fillRect = (x0: number, y0: number, w: number, h: number, r: number, g: number, b: number) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) setPx(x, y, r, g, b)
  }
  const fillCircle = (cx: number, cy: number, rad: number, r: number, g: number, b: number) => {
    const r2 = rad * rad
    for (let y = Math.floor(cy - rad); y <= Math.ceil(cy + rad); y++) {
      for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x++) {
        const dx = x - cx
        const dy = y - cy
        if (dx * dx + dy * dy <= r2) setPx(x, y, r, g, b)
      }
    }
  }

  // Cream paper background (#F5EAD0) and ink border (#2B1F17)
  fillRect(0, 0, width, height, 0xf5, 0xea, 0xd0)
  const bw = Math.max(2, Math.round(Math.min(width, height) * 0.03))
  fillRect(0, 0, width, bw, 0x2b, 0x1f, 0x17)
  fillRect(0, height - bw, width, bw, 0x2b, 0x1f, 0x17)
  fillRect(0, 0, bw, height, 0x2b, 0x1f, 0x17)
  fillRect(width - bw, 0, bw, height, 0x2b, 0x1f, 0x17)

  // Baseline track in soft ink (#5B4636)
  const trackY = Math.round(height * 0.72)
  fillRect(Math.round(width * 0.1), trackY, Math.round(width * 0.8), Math.max(2, Math.round(height * 0.03)), 0x5b, 0x46, 0x36)

  // Two geometric spheres with teal (#1E6B73) and gold (#E3AE3F) fills and ink outlines
  const r1 = Math.max(4, Math.round(height * 0.18))
  const r2 = Math.max(3, Math.round(height * 0.14))
  const c1x = Math.round(width * 0.3)
  const c2x = Math.round(width * 0.68)
  const cy = Math.round(height * 0.48)
  fillCircle(c1x, cy, r1 + 2, 0x2b, 0x1f, 0x17)
  fillCircle(c1x, cy, r1, 0x1e, 0x6b, 0x73)
  fillCircle(c2x, cy, r2 + 2, 0x2b, 0x1f, 0x17)
  fillCircle(c2x, cy, r2, 0xe3, 0xae, 0x3f)

  // Momentum vector arrows between spheres
  const barH = Math.max(2, Math.round(height * 0.04))
  const ax0 = c1x + r1 + 4
  const ax1 = Math.round(width * 0.54)
  if (ax1 > ax0) {
    fillRect(ax0, cy - Math.floor(barH / 2), ax1 - ax0, barH, 0x2b, 0x1f, 0x17)
    for (let i = 0; i < Math.max(3, Math.round(height * 0.07)); i++) {
      fillRect(ax1 - i, cy - i, 2, i * 2 + 1, 0x2b, 0x1f, 0x17)
    }
  }

  const raw = Buffer.alloc(height * (1 + width * 4))
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4)
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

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
const SET_TWO = 'Second set'
const SET_THREE = 'Folder set'
const FOLDER_ONE = 'Работа'
const FOLDER_RENAMED = 'Работа 2026'
const FOLDER_OTHER = 'Архив'
const TERMS = ['T1', 'T2', 'T3', 'T4', 'T5']
type Row = { id: number; folder_id: number | null; title: string; card_count: number }

// Real-window checks, driven by FATEQVIZ_SMOKE=1. FATEQVIZ_SMOKE_PHASE: "1" (default) window checks + create scenario,
// "2" persistence + delete scenario in a new process, "shots" screenshots into FATEQVIZ_SHOTS_DIR.
// Prints one "SMOKE {json}" line for tests/smoke.test.ts and scripts/smoke-dev.mjs.
export function runSmoke(win: BrowserWindow, blocked: string[]): void {
  const phase = process.env['FATEQVIZ_SMOKE_PHASE'] ?? '1'
  const timer = setTimeout(() => app.exit(1), 90000)
  const wc = win.webContents
  const js = async <T>(code: string) => {
    try {
      return (await wc.executeJavaScript(code)) as T
    } catch (e) {
      throw new Error(`${String(e)} in: ${code.slice(0, 120)}`)
    }
  }
  const q = (id: string) => `document.querySelector('[data-testid="${id}"]')`
  const row = (i: number, id: string) => `document.querySelectorAll('[data-testid="card-row"]')[${i}].querySelector('[data-testid="${id}"]')`
  const click = (id: string) => js(`${q(id)}.click()`)
  const focus = (id: string) => js(`${q(id)}.focus()`)
  const exists = (id: string) => js<boolean>(`!!${q(id)}`)
  const text = (id: string) => js<string | null>(`${q(id)}?.textContent ?? null`)
  const count = (id: string) => js<number>(`document.querySelectorAll('[data-testid="${id}"]').length`)
  const waitFor = (id: string) => until(() => exists(id), 8000)
  const gone = (id: string) => until(async () => !(await exists(id)), 8000)
  // Controlled React inputs: native value setter, real input event, then yield a macrotask so React flushes before the next step.
  const setValue = (el: string, v: string) =>
    js(`new Promise((r) => { const e = ${el}; const p = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(p, 'value').set.call(e, ${JSON.stringify(v)}); e.dispatchEvent(new Event('input', { bubbles: true })); setTimeout(r, 0) })`)
  const setSelect = (el: string, v: string) =>
    js(`(() => { const e = ${el}; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(e, ${JSON.stringify(v)}); e.dispatchEvent(new Event('change', { bubbles: true })) })()`)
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
  const folders = () => js<{ ok: boolean; data: { id: number; name: string }[] }>('window.fateqviz.db.listFolders()')
  const cards = (id: number) =>
    js<{ ok: boolean; data: { id: number; term: string; definition: string; image_path: string | null; starred: 0 | 1 }[] }>(`window.fateqviz.db.listCards(${id})`)
  const homeLoaded = () => until(() => js<boolean>(`${q('home')}?.dataset.loaded === 'true'`))
  const editorLoaded = () => until(() => js<boolean>(`${q('editor')}?.dataset.loaded === 'true'`))
  const flashcardsLoaded = () => until(() => js<boolean>(`${q('flashcards')}?.dataset.loaded === 'true'`))
  const learnLoaded = () => until(() => js<boolean>(`${q('learn')}?.dataset.loaded === 'true'`))
  const testLoaded = () => until(() => js<boolean>(`${q('test')}?.dataset.loaded === 'true'`))
  const reviewLoaded = () => until(() => js<boolean>(`${q('review')}?.dataset.loaded === 'true'`))
  const matchLoaded = () => until(() => js<boolean>(`${q('match')}?.dataset.loaded === 'true'`))
  const statsLoaded = () => until(() => js<boolean>(`${q('stats')}?.dataset.loaded === 'true'`))
  const settingsLoaded = () => until(() => js<boolean>(`${q('settings')}?.dataset.loaded === 'true'`))
  const importLoaded = () => until(() => js<boolean>(`${q('import')}?.dataset.loaded === 'true'`))
  const tile = async () => ({ title: await text('deck-title'), count: await text('deck-count'), tiles: await count('deck') })
  const tileTitles = () => js<string[]>(`[...document.querySelectorAll('[data-testid="deck-title"]')].map(e => e.textContent)`)
  const pillCounts = () =>
    js<{ all: string | null; unsorted: string | null; folders: { name: string | null; count: string | null; pressed: string | null }[] }>(
      `({ all: ${q('pill-all-count')}?.textContent ?? null, unsorted: ${q('pill-unsorted-count')}?.textContent ?? null, folders: [...document.querySelectorAll('[data-testid="pill-folder"]')].map(b => ({ name: b.querySelector('[data-testid="pill-folder-name"]')?.textContent ?? null, count: b.querySelector('[data-testid="pill-folder-count"]')?.textContent ?? null, pressed: b.getAttribute('aria-pressed') })) })`
    )
  const reloaded = async () => {
    const p = new Promise<void>((r) => wc.once('did-finish-load', () => r()))
    wc.reload()
    await p
  }
  const shot = async (dir: string, name: string) => {
    await wait(80)
    await js(`Promise.all(document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})))`)
    await wait(120)
    writeFileSync(join(dir, name), (await wc.capturePage()).toPNG())
  }

  let failedLoads = 0
  wc.on('did-fail-load', () => failedLoads++)

  async function scenarioA(S: (typeof STRINGS)['en'], lang: 'en' | 'ru') {
    const a: Record<string, unknown> = {}
    await homeLoaded()
    a.emptyShown = await exists('empty')
    a.emptyImportBtnVisible = await exists('btn-empty-import')
    await js('document.activeElement?.blur()')
    a.homeTabs = await tabs(16)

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
    a.studyDisabledEmpty = await js<boolean>(`${q('btn-study')}.disabled`)
    a.learnDisabledEmpty = await js<boolean>(`${q('btn-learn')}.disabled`)
    a.testDisabledEmpty = await js<boolean>(`${q('btn-test')}.disabled`)
    a.reviewDisabledEmpty = await js<boolean>(`${q('btn-review-set')}.disabled`)
    a.matchDisabledEmpty = await js<boolean>(`${q('btn-match')}.disabled`)
    a.statsEnabledEmpty = await js<boolean>(`!${q('btn-set-stats')}.disabled`)
    a.exportDisabledEmpty = await js<boolean>(`${q('btn-export-set')}.disabled`)
    a.editorEmptyShown = await exists('editor-empty')

    // 5 cards; Enter in the definition field adds
    for (let i = 0; i < TERMS.length; i++) {
      await setValue(q('add-term'), TERMS[i])
      await setValue(q('add-def'), 'D' + (i + 1))
      await focus('add-def')
      await key('Enter', '\r')
      await until(async () => (await count('card-row')) === i + 1)
      if (i === 0) a.matchDisabledOneCard = await js<boolean>(`${q('btn-match')}.disabled`)
      if (i === 1) a.matchEnabledTwoCards = await js<boolean>(`!${q('btn-match')}.disabled`)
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
    a.editorTabs = await tabs(54)
    win.setSize(800, 560)
    await wait(120)
    a.editorNoHorizOverflowMin = await js<boolean>('document.documentElement.scrollWidth <= window.innerWidth')
    win.setSize(1000, 700)
    await wait(120)

    // edit row 3 (blur saves); an empty definition is rejected and restored
    await js(`${row(2, 'card-term')}.focus()`)
    await setValue(row(2, 'card-term'), 'T3 edited')
    await js(`${row(2, 'card-term')}.blur()`)
    a.editStored = await until(async () => {
      const id = (await sets()).data[0].id
      return (await cards(id)).data[2]?.term === 'T3 edited'
    })
    if (!a.editStored) {
      const id = (await sets()).data[0]?.id
      a.editStoredDebug = {
        hasFocus: await js<boolean>('document.hasFocus()'),
        domTerm: await js<string | null>(`${row(2, 'card-term')}?.value ?? null`),
        dbTerm: id != null ? (await cards(id)).data[2]?.term ?? null : null
      }
    }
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

    // Stage 11 part 1: Attach a valid PNG image to card 0 of Smoke set and verify thumbnail, media file, a11y, and 800x560 fit
    const smokePngPath = join(app.getPath('userData'), 'smoke-card-image.png')
    writeFileSync(smokePngPath, makeOriginalDiagramPng(48, 32))
    setSmokeMediaDialogResolver(() => smokePngPath)
    await js(`${row(0, 'card-add-image')}.click()`)
    a.imageThumbLoaded = await until(() =>
      js<boolean>(`(() => { const img = ${row(0, 'card-image-thumb')}; return !!img && img.complete && img.naturalWidth > 0 })()`)
    )
    const smokeSetId = (await sets()).data.find((x) => x.title === SET_TITLE)?.id
    const card0ImagePath = smokeSetId != null ? (await cards(smokeSetId)).data[0]?.image_path ?? null : null
    a.imageDbFilenameOk = typeof card0ImagePath === 'string' && /^img-[a-f0-9]{24}\.png$/.test(card0ImagePath)
    a.imageCopiedToMediaDir =
      typeof card0ImagePath === 'string' && existsSync(join(app.getPath('userData'), 'media', card0ImagePath))
    a.imageNamesOk = await js<boolean>(
      `[...document.querySelectorAll('[data-testid="card-row"] input, [data-testid="card-row"] button')].every(e => (e.getAttribute('aria-label') || '').length > 0)`
    )
    await js(`${row(0, 'card-def')}.focus()`)
    a.editorImageTabs = await tabs(8)
    win.setSize(800, 560)
    await wait(120)
    a.editorImageNoHorizOverflowMin = await js<boolean>('document.documentElement.scrollWidth <= window.innerWidth')
    win.setSize(1000, 700)
    await wait(120)
    setSmokeMediaDialogResolver(null)

    // Stage 4: Flashcards mode (cards in set: ['T3 edited'/'D3', 'T1'/'D1', 'T5'/'D5', 'T4'/'D4'])
    const readMotion = () =>
      js<{
        reducedMatch: boolean
        durFlip: string
        durTransition: string
        durCorrect: string
        durWrong: string
        durFast: string
        durSlide: string
        durStagger: string
        rotatorTransition: string
        cardTransition: string
      }>(`(() => {
        const root = getComputedStyle(document.documentElement)
        const rot = document.querySelector('[data-testid="flashcard-rotator"]')
        const card = document.querySelector('[data-testid="flashcard"]')
        return {
          reducedMatch: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          durFlip: root.getPropertyValue('--dur-flip').trim(),
          durTransition: root.getPropertyValue('--dur-transition').trim(),
          durCorrect: root.getPropertyValue('--dur-correct').trim(),
          durWrong: root.getPropertyValue('--dur-wrong').trim(),
          durFast: root.getPropertyValue('--dur-fast').trim(),
          durSlide: root.getPropertyValue('--dur-slide').trim(),
          durStagger: root.getPropertyValue('--dur-stagger').trim(),
          rotatorTransition: rot ? getComputedStyle(rot).transitionDuration : '',
          cardTransition: card ? getComputedStyle(card).transitionDuration : ''
        }
      })()`)

    a.studyEnabled = await js<boolean>(`!${q('btn-study')}.disabled`)
    await click('btn-study')
    a.studyOpened = (await waitFor('flashcards')) && (await flashcardsLoaded())
    a.motionNormal = await readMotion()
    a.studyHeading = await text('study-heading')
    a.expectedStudyHeading = S.studyHeading
    a.studyProgressInitial = await text('study-progress')
    a.studyFrontSide = await js<string>(`${q('flashcard')}?.dataset.side ?? ''`)
    a.studyFrontText = await text('flashcard-text')
    a.studyFrontBadge = await text('flashcard-side')
    a.expectedFrontBadge = S.sideFront
    a.studyNoBackHeaderOnFront = !(await exists('flashcard-back-header'))
    a.studyNoImageOnTermFront = !(await exists('flashcard-image'))
    a.studyPrevDisabledAtStart = await js<boolean>(`${q('btn-prev')}.disabled`)
    a.studyNextEnabledAtStart = await js<boolean>(`!${q('btn-next')}.disabled`)
    a.studySpeakEnabled = await js<boolean>(`!${q('btn-speak')}.disabled`)

    // Stage 11: verify btn-speak is Tab-reachable and does not flip the card when clicked on English front text
    await focus('btn-prev')
    a.studyTabs = await tabs(6)
    await js(`(() => {
      window.__smokeSpoken = []
      const synth = window.speechSynthesis
      if (synth && !window.__smokeOrigSpeak) {
        window.__smokeOrigSpeak = synth.speak.bind(synth)
        synth.speak = (u) => {
          window.__smokeSpoken.push({ text: u.text, lang: u.lang })
          setTimeout(() => { u.onend && u.onend(new Event('end')) }, 20)
        }
      }
    })()`)
    await click('btn-speak')
    await wait(60)
    a.studySpeakDidNotFlipCard = (await js<string>(`${q('flashcard')}?.dataset.side`)) === 'front'
    a.studySpeakEnResult = await js<{ spoken: { text: string; lang: string }[]; notice: boolean; noticeIcon: boolean }>(
      `({ spoken: window.__smokeSpoken ?? [], notice: !!${q('tts-notice')}, noticeIcon: !!${q('tts-notice')}?.querySelector('svg') })`
    )

    // Flip with Space, verify back answer, compact front-title header, AND card image on definition side
    await focus('flashcard')
    await key('Space', ' ')
    a.studyFlippedWithSpace = await until(async () => (await js<string>(`${q('flashcard')}?.dataset.side`)) === 'back')
    a.studyBackText = await text('flashcard-text')
    a.studyBackFrontTitle = await text('flashcard-front-title')
    a.studyBackBadge = await text('flashcard-side')
    a.expectedBackBadge = S.sideBack
    a.studyBackImageLoaded = await until(() =>
      js<boolean>(`(() => { const img = ${q('flashcard-image')}; return !!img && img.complete && img.naturalWidth > 0 })()`)
    )

    // Verify 800x560 fit on back side with card image + btn-speak visible
    win.setSize(800, 560)
    await wait(120)
    a.studyBackImageFitsMinSize = await js<boolean>(
      `['btn-study-back','flashcard','flashcard-image','btn-prev','btn-star','btn-speak','btn-next','study-hint'].every(id => { const r = document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect(); return !!r && r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth }) && document.documentElement.scrollWidth <= window.innerWidth`
    )
    win.setSize(1000, 700)
    await wait(120)

    // Navigate with Right and Left arrow keys (Electron sendInputEvent keyCodes: 'Right' / 'Left' -> DOM 'ArrowRight' / 'ArrowLeft')
    await key('Right')
    a.studyMovedNext = await until(async () => (await text('study-progress')) === '2 / 4')
    a.studyNextResetFront = (await js<string>(`${q('flashcard')}?.dataset.side`)) === 'front' && (await text('flashcard-text')) === 'T1'
    a.studyPrevEnabledSecond = await js<boolean>(`!${q('btn-prev')}.disabled`)
    await key('Left')
    a.studyMovedPrev = await until(async () => (await text('study-progress')) === '1 / 4')
    a.studyPrevBackAtFirst = (await text('flashcard-text')) === 'T3 edited' && (await js<boolean>(`${q('btn-prev')}.disabled`))

    // Toggle front side (definition first), verify flip resets to front and definition is shown as prompt
    await click('flashcard')
    await until(async () => (await js<string>(`${q('flashcard')}?.dataset.side`)) === 'back')
    await click('btn-front-side')
    a.studyDefFirstPressed = await js<boolean>(`${q('btn-front-side')}?.getAttribute('aria-pressed') === 'true'`)
    a.studyDefFirstFront = (await js<string>(`${q('flashcard')}?.dataset.side`)) === 'front' && (await text('flashcard-text')) === 'D3'
    a.studyDefFirstFrontImageLoaded = await until(() =>
      js<boolean>(`(() => { const img = ${q('flashcard-image')}; return !!img && img.complete && img.naturalWidth > 0 })()`)
    )
    await click('flashcard')
    await until(async () => (await js<string>(`${q('flashcard')}?.dataset.side`)) === 'back')
    a.studyDefFirstBack = (await text('flashcard-front-title')) === 'D3' && (await text('flashcard-text')) === 'T3 edited'
    a.studyDefFirstBackNoImage = !(await exists('flashcard-image'))
    await click('btn-front-side')
    a.studyTermFirstRestored =
      (await js<boolean>(`${q('btn-front-side')}?.getAttribute('aria-pressed') === 'false'`)) &&
      (await text('flashcard-text')) === 'T3 edited'

    // Button focus guard: pressing Enter on a focused button activates only that button and does not flip the card
    await focus('btn-star')
    await key('Enter', '\r')
    a.studyStarredPressed = await until(() => js<boolean>(`${q('btn-star')}?.getAttribute('aria-pressed') === 'true'`))
    a.studyCardStayedFrontOnButtonKey = (await js<string>(`${q('flashcard')}?.dataset.side`)) === 'front'

    // Shuffle on and off: state stays valid across all 4 cards and restores original order + star when turned off
    await click('btn-shuffle')
    a.studyShufflePressed = await js<boolean>(`${q('btn-shuffle')}?.getAttribute('aria-pressed') === 'true'`)
    const validTerms = ['T3 edited', 'T1', 'T5', 'T4']
    a.studyShuffledValid =
      (await text('study-progress')) === '1 / 4' && validTerms.includes((await text('flashcard-text')) ?? '')
    await click('btn-shuffle')
    a.studyUnshuffledOrder =
      (await js<boolean>(`${q('btn-shuffle')}?.getAttribute('aria-pressed') === 'false'`)) &&
      (await text('study-progress')) === '1 / 4' &&
      (await text('flashcard-text')) === 'T3 edited' &&
      (await js<boolean>(`${q('btn-star')}?.getAttribute('aria-pressed') === 'true'`))

    // Stage 4a: emulate prefers-reduced-motion: reduce via CDP, verify 0ms/0s durations and clean Space flip
    const attachedHere = !wc.debugger.isAttached()
    if (attachedHere) wc.debugger.attach('1.3')
    try {
      await wc.debugger.sendCommand('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
      })
      await until(async () => (await readMotion()).reducedMatch)
      a.motionReduced = await readMotion()

      await focus('flashcard')
      await key('Space', ' ')
      a.reducedFlipBack =
        (await until(async () => (await js<string>(`${q('flashcard')}?.dataset.side`)) === 'back')) &&
        (await text('flashcard-text')) === 'D3' &&
        (await text('flashcard-front-title')) === 'T3 edited'

      await key('Space', ' ')
      a.reducedFlipFront =
        (await until(async () => (await js<string>(`${q('flashcard')}?.dataset.side`)) === 'front')) &&
        (await text('flashcard-text')) === 'T3 edited'
    } finally {
      await wc.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [] }).catch(() => undefined)
      if (attachedHere && wc.debugger.isAttached()) wc.debugger.detach()
    }
    a.motionRestored = await until(async () => (await readMotion()).durFlip === '450ms')

    // Escape returns to editor; re-opening and clicking study back button also returns cleanly
    win.setSize(800, 560)
    await wait(120)
    a.studyFitsMinSize = await js<boolean>(
      `['btn-study-back','flashcard','btn-prev','btn-star','btn-speak','btn-next','study-hint'].every(id => { const r = document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect(); return !!r && r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth }) && document.documentElement.scrollWidth <= window.innerWidth`
    )
    win.setSize(1000, 700)
    await wait(120)

    await key('Escape')
    a.studyEscapeReturned = (await waitFor('editor')) && (await editorLoaded())
    await click('btn-study')
    await waitFor('flashcards')
    await flashcardsLoaded()
    await click('btn-study-back')
    a.studyBackBtnReturned = (await waitFor('editor')) && (await editorLoaded())

    // Stage 11 part 2: Russian TTS voice selection + explicit missing-voice notice check in real renderer
    await setValue(q('add-term'), 'Привет мир')
    await setValue(q('add-def'), 'Hello world')
    await click('add-submit')
    await until(async () => (await count('card-row')) === 5)
    await click('btn-study')
    await waitFor('flashcards')
    await flashcardsLoaded()
    for (let i = 0; i < 4; i++) await click('btn-next')
    await until(async () => (await text('study-progress')) === '5 / 5')
    await js(`(() => {
      window.__smokeSpokenRu = []
      const synth = window.speechSynthesis
      if (synth) {
        if (!window.__smokeOrigSpeak) window.__smokeOrigSpeak = synth.speak.bind(synth)
        synth.speak = (u) => {
          window.__smokeSpokenRu.push({ text: u.text, lang: u.lang })
          setTimeout(() => { u.onend && u.onend(new Event('end')) }, 20)
        }
      }
    })()`)
    await click('btn-speak')
    await wait(60)
    a.studySpeakRuNativeResult = await js<{ spoken: { text: string; lang: string }[]; notice: boolean; noticeIcon: boolean }>(
      `({ spoken: window.__smokeSpokenRu ?? [], notice: !!${q('tts-notice')}, noticeIcon: !!${q('tts-notice')}?.querySelector('svg') })`
    )

    // Explicitly verify missing-lang-voice notice path (English-only voice list for Russian text)
    await js(`(() => {
      const synth = window.speechSynthesis
      if (synth) {
        window.__smokeOrigGetVoices = synth.getVoices.bind(synth)
        synth.getVoices = () => [{ voiceURI: 'mock-en', name: 'Mock English', lang: 'en-US', localService: true, default: true }]
      }
    })()`)
    await click('btn-speak')
    a.studyTtsMissingNoticeShown = await waitFor('tts-notice')
    a.studyTtsMissingNoticeText = await text('tts-notice')
    a.expectedTtsMissingRuNotice = S.ttsErrMissingRuVoice
    a.studyTtsMissingNoticeIcon = await js<boolean>(`!!${q('tts-notice')}?.querySelector('svg')`)

    // Flipping to English back side clears notice, and speaking invokes en-US
    await click('flashcard')
    await until(async () => (await js<string>(`${q('flashcard')}?.dataset.side`)) === 'back')
    a.studyTtsNoticeClearedOnFlip = !(await exists('tts-notice'))
    await js(`window.__smokeSpokenRu = []`)
    await click('btn-speak')
    await wait(60)
    a.studySpeakEnWithMockVoice = await js<{ text: string; lang: string }[]>(`window.__smokeSpokenRu ?? []`)

    // Restore speechSynthesis methods, return to editor, and delete temporary 5th card
    await js(`(() => {
      const synth = window.speechSynthesis
      if (synth) {
        if (window.__smokeOrigGetVoices) { synth.getVoices = window.__smokeOrigGetVoices; delete window.__smokeOrigGetVoices }
        if (window.__smokeOrigSpeak) { synth.speak = window.__smokeOrigSpeak; delete window.__smokeOrigSpeak }
      }
    })()`)
    await click('btn-study-back')
    await waitFor('editor')
    await editorLoaded()
    await js(`${row(4, 'card-delete')}.click()`)
    await until(async () => (await count('card-row')) === 4)

    // Stage 5: Learn mode (4 cards: ['T3 edited'/'D3', 'T1'/'D1', 'T5'/'D5', 'T4'/'D4'])
    a.learnEnabled = await js<boolean>(`!${q('btn-learn')}.disabled`)
    await click('btn-learn')
    a.learnOpened = (await waitFor('learn')) && (await learnLoaded())
    a.learnHeading = await text('learn-heading')
    a.expectedLearnHeading = S.learnHeading
    a.learnInitialBar = await js<{ min: string | null; max: string | null; now: string | null }>(
      `(() => { const b = ${q('learn-progress-bar')}; return { min: b?.getAttribute('aria-valuemin') ?? null, max: b?.getAttribute('aria-valuemax') ?? null, now: b?.getAttribute('aria-valuenow') ?? null } })()`
    )

    win.setSize(800, 560)
    await wait(120)
    a.learnMcqFitsMinSize = await js<boolean>(
      `['btn-learn-back','learn-progress-bar','learn-prompt','learn-hint'].every(id => { const r = document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect(); return !!r && r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth }) && [...document.querySelectorAll('[data-testid="learn-option"]')].every(el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth })`
    )
    win.setSize(1000, 700)
    await wait(120)

    const defByTerm: Record<string, string> = { 'T3 edited': 'D3', T1: 'D1', T5: 'D5', T4: 'D4' }
    const firstLearnPrompt = (await text('learn-prompt')) ?? ''
    const firstExpected = defByTerm[firstLearnPrompt] ?? ''
    // Intentionally pick a wrong MCQ choice first
    await js(
      `[...document.querySelectorAll('[data-testid="learn-option"]')].find(b => b.querySelector('.learn__opt-text')?.textContent !== ${JSON.stringify(firstExpected)}).click()`
    )
    a.learnWrongBadge = await waitFor('feedback-wrong')
    a.learnWrongBadgeIcon = await js<boolean>(`!!${q('feedback-wrong')}?.querySelector('svg')`)
    a.learnWrongExpected = await text('learn-expected')
    a.learnExpectedFirst = firstExpected
    a.learnOptionsDisabledAfterPick = await js<boolean>(
      `[...document.querySelectorAll('[data-testid="learn-option"]')].every(b => b.disabled)`
    )
    a.learnOptionIcons = await js<{ correct: boolean; wrong: boolean }>(
      `({ correct: !!document.querySelector('[data-option-state="correct"] svg'), wrong: !!document.querySelector('[data-option-state="wrong"] svg') })`
    )
    await click('learn-continue')
    await gone('learn-feedback')
    a.learnWrongNotImmediate = (await text('learn-prompt')) !== firstLearnPrompt

    let learnReturnedWrongCard = false
    let learnMixedCaseCorrect = false
    let learnMixedCaseIcon = false
    let learnSteps = 0
    while (!(await exists('learn-finish')) && learnSteps < 20) {
      learnSteps++
      const prompt = (await text('learn-prompt')) ?? ''
      const expected = defByTerm[prompt] ?? ''
      const isMcq = (await count('learn-option')) > 0
      if (isMcq) {
        if (prompt === firstLearnPrompt) learnReturnedWrongCard = true
        await js(
          `[...document.querySelectorAll('[data-testid="learn-option"]')].find(b => b.querySelector('.learn__opt-text')?.textContent === ${JSON.stringify(expected)}).click()`
        )
        await waitFor('feedback-correct')
        await click('learn-continue')
        await until(async () => (await exists('learn-finish')) || !(await exists('learn-feedback')))
      } else {
        const answer = prompt === 'T3 edited' ? '  d3  ' : expected
        await waitFor('learn-input')
        await setValue(q('learn-input'), answer)
        await click('learn-submit')
        const ok = await waitFor('feedback-correct')
        if (prompt === 'T3 edited') {
          learnMixedCaseCorrect = ok
          learnMixedCaseIcon = await js<boolean>(`!!${q('feedback-correct')}?.querySelector('svg')`)
        }
        await click('learn-continue')
        await until(async () => (await exists('learn-finish')) || !(await exists('learn-feedback')))
      }
    }

    a.learnReturnedWrongCard = learnReturnedWrongCard
    a.learnMixedCaseCorrect = learnMixedCaseCorrect
    a.learnMixedCaseIcon = learnMixedCaseIcon
    a.learnFinished = await waitFor('learn-finish')
    a.learnStats = {
      mastered: await text('learn-stat-mastered'),
      correct: await text('learn-stat-correct'),
      wrong: await text('learn-stat-wrong'),
      accuracy: await text('learn-stat-accuracy')
    }
    a.learnFinalBarNow = await js<string | null>(`${q('learn-progress-bar')}?.getAttribute('aria-valuenow') ?? null`)

    win.setSize(800, 560)
    await wait(120)
    a.learnFinishFitsMinSize = await js<boolean>(
      `['btn-learn-back','learn-progress-bar','learn-finish','btn-learn-restart','btn-learn-done'].every(id => { const r = document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect(); return !!r && r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth })`
    )
    win.setSize(1000, 700)
    await wait(120)

    await click('btn-learn-done')
    a.learnReturnedToEditor = (await waitFor('editor')) && (await editorLoaded())

    // Stage 6: Test mode (4 cards: ['T3 edited'/'D3', 'T1'/'D1', 'T5'/'D5', 'T4'/'D4'])
    a.testEnabled = await js<boolean>(`!${q('btn-test')}.disabled`)
    await click('btn-test')
    a.testOpened = (await waitFor('test')) && (await testLoaded())
    a.testHeading = await text('test-heading')
    a.expectedTestHeading = S.testHeading

    // Uncheck all 4 question types -> inline validation error with icon
    for (const id of ['test-type-mcq', 'test-type-truefalse', 'test-type-written', 'test-type-matching']) {
      await click(id)
    }
    await click('btn-test-start')
    a.testConfigError = (await waitFor('test-config-error')) && (await text('test-config-error')) === S.testConfigErrTypes
    a.testConfigErrorIcon = await js<boolean>(`!!${q('test-config-error')}?.querySelector('svg')`)

    // Re-enable mcq, truefalse, written with count = 4 and start
    for (const id of ['test-type-mcq', 'test-type-truefalse', 'test-type-written']) {
      await click(id)
    }
    await setValue(q('test-count'), '4')
    await click('btn-test-start')
    a.testQuestionsShown = await waitFor('test-questions')

    win.setSize(800, 560)
    await wait(120)
    a.testNoHorizOverflowMin = await js<boolean>(
      `document.documentElement.scrollWidth <= window.innerWidth && (${q('test')}?.scrollWidth ?? 0) <= window.innerWidth`
    )
    win.setSize(1000, 700)
    await wait(120)

    // Answer questions: 1 intentional wrong MCQ, rest right (written with mixed case + extra spaces)
    const testMissed = await js<{ prompt: string; expected: string }>(`(() => {
      const defByTerm = ${JSON.stringify(defByTerm)}
      const cards = [...document.querySelectorAll('[data-testid="test-question"]')]
      let missed = { prompt: '', expected: '' }
      let madeWrong = false
      for (const card of cards) {
        const type = card.getAttribute('data-question-type')
        const prompt = card.querySelector('[data-testid="test-prompt"]')?.textContent ?? ''
        const expected = defByTerm[prompt] ?? ''
        if (type === 'mcq') {
          const opts = [...card.querySelectorAll('[data-testid="test-mcq-option"]')]
          if (!madeWrong) {
            const wrongOpt = opts.find(b => b.getAttribute('data-choice') !== expected)
            wrongOpt?.click()
            missed = { prompt, expected }
            madeWrong = true
          } else {
            const rightOpt = opts.find(b => b.getAttribute('data-choice') === expected)
            rightOpt?.click()
          }
        } else if (type === 'truefalse') {
          const shown = card.querySelector('.test-tf-shown__text')?.textContent ?? ''
          const want = shown === expected ? 'test-tf-true' : 'test-tf-false'
          card.querySelector('[data-testid="' + want + '"]')?.click()
        } else if (type === 'written') {
          const inp = card.querySelector('[data-testid="test-written-input"]')
          if (inp) {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, '  ' + expected.toLowerCase() + '  ')
            inp.dispatchEvent(new Event('input', { bubbles: true }))
          }
        }
      }
      return missed
    })()`)
    await wait(50)
    await click('btn-test-submit')
    a.testResultsShown = await waitFor('test-results')
    a.testScore = await text('test-score')
    a.testPercent = await text('test-percent')
    a.testWrongCount = await count('test-wrong-item')
    const wrongReviewText = (await text('test-wrong-review')) ?? ''
    a.testWrongListsMissed =
      testMissed.prompt.length > 0 &&
      wrongReviewText.includes(testMissed.prompt) &&
      wrongReviewText.includes(testMissed.expected)
    a.testAnswerIcons = await js<{ correct: boolean; wrong: boolean }>(
      `({ correct: !!document.querySelector('[data-answer-state="correct"] svg'), wrong: !!document.querySelector('[data-answer-state="wrong"] svg') })`
    )

    // Matching-only test via btn-test-new
    await click('btn-test-new')
    await waitFor('test-config')
    await js(`(() => {
      const want = { 'test-type-mcq': false, 'test-type-truefalse': false, 'test-type-written': false, 'test-type-matching': true }
      for (const [id, checked] of Object.entries(want)) {
        const el = document.querySelector('[data-testid="' + id + '"]')
        if (el && el.checked !== checked) el.click()
      }
    })()`)
    await setValue(q('test-count'), '4')
    await click('btn-test-start')
    await waitFor('test-questions')
    await js(`(() => {
      const defByTerm = ${JSON.stringify(defByTerm)}
      for (const row of document.querySelectorAll('[data-testid="test-match-row"]')) {
        const term = row.querySelector('[data-testid="test-match-term"]')?.textContent ?? ''
        const sel = row.querySelector('[data-testid="test-match-select"]')
        const expected = defByTerm[term] ?? ''
        if (sel) {
          Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, expected)
          sel.dispatchEvent(new Event('change', { bubbles: true }))
        }
      }
    })()`)
    await wait(50)
    await click('btn-test-submit')
    await waitFor('test-results')
    a.testMatchScore = await text('test-score')
    a.testMatchPercent = await text('test-percent')

    await click('btn-test-done')
    a.testReturnedToEditor = (await waitFor('editor')) && (await editorLoaded())

    // Stage 10: Match game on Smoke set (4 cards -> 8 tiles)
    a.matchEnabled = await js<boolean>(`!${q('btn-match')}.disabled`)
    await click('btn-match')
    a.matchOpened = (await waitFor('match')) && (await matchLoaded())
    a.matchHeading = await text('match-heading')
    a.expectedMatchHeading = S.matchHeading
    a.matchTileCount = await count('match-tile')
    a.matchInitialBestAttr = await js<string | null>(`${q('match-best')}?.getAttribute('data-best-ms') ?? null`)

    win.setSize(800, 560)
    await wait(120)
    a.matchFitsMinSize = await js<boolean>(
      `['btn-match-back','match-timer','match-best','match-board','match-hint'].every(id => { const r = document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect(); return !!r && r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth }) && [...document.querySelectorAll('[data-testid="match-tile"]')].every(el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth }) && document.documentElement.scrollWidth <= window.innerWidth`
    )
    win.setSize(1000, 700)
    await wait(120)

    // Pick two mismatched tiles first -> verify wrong state with SVG icon and penalty indicator with SVG icon
    const wrongCheck = await js<{ wrongCount: number; wrongIcons: boolean; penaltyShown: boolean; penaltyIcon: boolean }>(`new Promise((resolve) => {
      const tiles = [...document.querySelectorAll('[data-testid="match-tile"]')]
      const first = tiles[0]
      const firstCardId = first.getAttribute('data-card-id')
      const mismatch = tiles.find(t => t.getAttribute('data-card-id') !== firstCardId)
      first.click()
      setTimeout(() => {
        mismatch.click()
        setTimeout(() => {
          const wrongTiles = [...document.querySelectorAll('[data-testid="match-tile"][data-state="wrong"]')]
          const penalty = document.querySelector('[data-testid="match-penalty"]')
          resolve({
            wrongCount: wrongTiles.length,
            wrongIcons: wrongTiles.length === 2 && wrongTiles.every(t => !!t.querySelector('svg')),
            penaltyShown: !!penalty,
            penaltyIcon: !!penalty?.querySelector('svg')
          })
        }, 40)
      }, 30)
    })`)
    a.matchWrongCheck = wrongCheck
    a.matchWrongReset = await until(
      async () => (await js<number>(`document.querySelectorAll('[data-testid="match-tile"][data-state="wrong"]').length`)) === 0
    )

    // Match all 4 pairs
    const pairCardIds = await js<string[]>(
      `[...new Set([...document.querySelectorAll('[data-testid="match-tile"]')].map(t => t.getAttribute('data-card-id')))]`
    )
    for (const cid of pairCardIds) {
      await js(`document.querySelector('[data-testid="match-tile"][data-card-id="${cid}"][data-kind="term"]')?.click()`)
      await wait(30)
      await js(`document.querySelector('[data-testid="match-tile"][data-card-id="${cid}"][data-kind="definition"]')?.click()`)
      await wait(40)
    }

    a.matchFinished = await waitFor('match-finish')
    a.matchFinalTime = (await text('match-final-time'))?.trim() ?? ''
    a.matchFinishBest = (await text('match-finish-best'))?.trim() ?? ''
    a.matchMismatches = (await text('match-mismatches'))?.trim() ?? ''
    a.matchNewBestShown = await exists('match-new-best')
    a.matchNewBestIcon = await js<boolean>(`!!${q('match-new-best')}?.querySelector('svg')`)
    a.matchBestMsAfter = await js<string | null>(`${q('match-best')}?.getAttribute('data-best-ms') ?? null`)

    // Verify match session persisted directly in SQLite
    const matchDbRows = getDb()
      .prepare("SELECT id, mode, score FROM sessions WHERE mode = 'match' ORDER BY id")
      .all() as { id: number; mode: string; score: number }[]
    a.matchDbCount = matchDbRows.length
    a.matchDbScore = matchDbRows[0]?.score ?? 0

    // Click Play again -> fresh round with 8 idle tiles, then Escape returns to SetEditor
    await click('btn-match-again')
    a.matchAgainStarted = (await waitFor('match-board')) && (await gone('match-finish'))
    a.matchAgainIdleCount = await js<number>(
      `document.querySelectorAll('[data-testid="match-tile"][data-state="idle"]').length`
    )
    await key('Escape')
    a.matchEscapeReturned = (await waitFor('editor')) && (await editorLoaded())

    // Stage 8 part 1: Export Smoke set (4 cards, card 0 starred) to CSV and JSON via ExportDialog
    const smokeExportDir = join(app.getPath('userData'), 'smoke-export')
    const exportCsvPath = join(smokeExportDir, 'smoke-set.csv')
    const exportJsonPath = join(smokeExportDir, 'smoke-set.json')
    const backupZipPath = join(smokeExportDir, 'smoke-backup.zip')
    setSmokeDialogResolver((req) => {
      if (req.kind === 'save') {
        if (req.ext === 'csv') return exportCsvPath
        if (req.ext === 'json') return exportJsonPath
        if (req.ext === 'zip') return backupZipPath
      }
      return null
    })

    a.exportEnabled = await js<boolean>(`!${q('btn-export-set')}.disabled`)
    await click('btn-export-set')
    a.exportDialogOpened = await waitFor('dialog')
    win.setSize(800, 560)
    await wait(100)
    a.exportDialogNoOverflowMin = await js<boolean>('document.documentElement.scrollWidth <= window.innerWidth')
    win.setSize(1000, 700)
    await wait(100)

    await click('btn-export-csv')
    a.exportCsvSuccess = await until(async () => ((await text('export-success')) ?? '').includes('smoke-set.csv'))
    a.exportCsvIcon = await js<boolean>(`!!${q('export-success')}?.querySelector('svg')`)
    a.exportCsvExists = existsSync(exportCsvPath)

    await click('btn-export-json')
    a.exportJsonSuccess = await until(async () => ((await text('export-success')) ?? '').includes('smoke-set.json'))
    a.exportJsonIcon = await js<boolean>(`!!${q('export-success')}?.querySelector('svg')`)
    a.exportJsonExists = existsSync(exportJsonPath)

    await click('btn-export-close')
    a.exportDialogClosed = await gone('dialog')

    await click('btn-back')
    await homeLoaded()
    await until(async () => (await count('deck')) === 1)
    a.tile = await tile()
    a.expectedTile = { title: SET_TITLE, count: cardCountLabel(4, lang), tiles: 1 }

    // Stage 3: folders. Create a second set so we have two unsorted sets.
    await click('btn-new-set')
    await waitFor('dialog')
    await setValue(q('new-title'), SET_TWO)
    await click('new-create')
    await waitFor('editor')
    await editorLoaded()
    await click('btn-back')
    await homeLoaded()
    await until(async () => (await count('deck')) === 2)

    // Create a folder "Работа" through the dialog (with empty-name validation first)
    await focus('btn-new-folder')
    await click('btn-new-folder')
    a.folderDialogOpened = await waitFor('dialog')
    await click('folder-save')
    a.folderEmptyError = (await waitFor('folder-error')) && (await text('folder-error')) === S.errFolderEmpty
    a.folderEmptyErrorIcon = await js(`!!${q('folder-error')}?.querySelector('svg')`)
    await setValue(q('folder-name'), FOLDER_ONE)
    await click('folder-save')
    await gone('dialog')
    await until(async () => (await text('home-heading')) === FOLDER_ONE)
    a.newFolderSelected = await js(`${q('pill-folder')}?.getAttribute('aria-pressed') === 'true'`)
    a.newFolderEmpty = (await exists('empty')) && (await count('deck')) === 0

    // Create a set while the folder is selected: it lands inside the folder
    await click('btn-new-set')
    await waitFor('dialog')
    await setValue(q('new-title'), SET_THREE)
    await click('new-create')
    await waitFor('editor')
    await editorLoaded()
    const folderId = (await folders()).data[0].id
    a.createdInFolder = await js(`${q('set-folder-select')}.value === ${JSON.stringify(String(folderId))}`)
    await click('btn-back')
    await homeLoaded()
    await until(async () => (await count('deck')) === 1)
    a.folderStaySelected = (await text('home-heading')) === FOLDER_ONE && (await text('deck-title')) === SET_THREE

    // Switch to "All sets" (3 sets), open the second set, move it into the folder through the editor select
    await click('pill-all')
    await until(async () => (await count('deck')) === 3)
    a.allShowsThree = (await tileTitles()).sort()
    await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.includes(${JSON.stringify(SET_TWO)})).click()`)
    await waitFor('editor')
    await editorLoaded()
    await setSelect(q('set-folder-select'), String(folderId))
    a.movedInDb = await until(async () => (await sets()).data.find((x) => x.title === SET_TWO)?.folder_id === folderId)
    await click('btn-back')
    await homeLoaded()
    await until(async () => (await count('deck')) === 3)
    a.keptAllFilter = await js(`${q('pill-all')}?.getAttribute('aria-pressed') === 'true'`)

    // Check pill counts, Unsorted (only SET_TITLE), and folder view (SET_TWO and SET_THREE)
    a.pillsAfterMove = await pillCounts()
    await click('pill-unsorted')
    await until(async () => (await count('deck')) === 1)
    a.unsortedTitles = await tileTitles()
    await click('pill-folder')
    await until(async () => (await count('deck')) === 2)
    a.folderTitles = (await tileTitles()).sort()

    // Rename the folder; also try a duplicate name and see the error
    const otherRes = await js<{ ok: boolean; data: { id: number } }>(`window.fateqviz.db.createFolder(${JSON.stringify(FOLDER_OTHER)})`)
    await reloaded()
    await homeLoaded()
    await js(`[...document.querySelectorAll('[data-testid="pill-folder"]')].find(b => b.textContent.startsWith(${JSON.stringify(FOLDER_ONE)})).click()`)
    await until(async () => (await text('home-heading')) === FOLDER_ONE)
    await click('btn-rename-folder')
    await waitFor('dialog')
    a.renamePrefilled = await js(`${q('folder-name')}.value === ${JSON.stringify(FOLDER_ONE)}`)
    await setValue(q('folder-name'), FOLDER_OTHER.toLowerCase())
    await click('folder-save')
    a.duplicateFolderError = (await waitFor('folder-error')) && (await text('folder-error')) === S.errFolderDuplicate
    await setValue(q('folder-name'), FOLDER_RENAMED)
    await click('folder-save')
    await gone('dialog')
    a.renamedHeading = await until(async () => (await text('home-heading')) === FOLDER_RENAMED)
    await js(`window.fateqviz.db.deleteFolder(${otherRes.data.id})`)
    await reloaded()
    await homeLoaded()
    await until(async () => (await count('deck')) === 3)

    // Accessible names and Tab reachability on home with folder selected
    await click('pill-folder')
    await until(async () => (await count('deck')) === 2)
    await js('document.activeElement?.blur()')
    a.folderHomeTabs = await tabs(20)
    a.noHorizOverflow = await js('document.documentElement.scrollWidth <= window.innerWidth')

    // Stage 7: Import screen from folder (checks folder preselect + Escape back), then from All sets
    await click('btn-import')
    a.importOpenedFromFolder = (await waitFor('import')) && (await importLoaded())
    const renamedFolderId = (await folders()).data[0].id
    a.importFolderPrefilled = await js<boolean>(`${q('import-folder')}.value === ${JSON.stringify(String(renamedFolderId))}`)
    await key('Escape')
    a.importEscapeReturned = (await waitFor('home')) && (await homeLoaded())

    await click('pill-all')
    await until(async () => (await count('deck')) === 3)
    await click('btn-import')
    a.importOpened = (await waitFor('import')) && (await importLoaded())
    a.importHeading = await text('import-heading')
    a.expectedImportHeading = S.importHeading
    const forbiddenBrand = 'quiz' + 'let'
    const rightsText = (await text('import-rights-notice')) ?? ''
    a.importRightsNoticeOk =
      rightsText.trim().length > 20 &&
      !rightsText.toLowerCase().includes(forbiddenBrand) &&
      (await js<boolean>(`!!${q('import-rights-notice')}?.querySelector('svg')`))

    win.setSize(800, 560)
    await wait(120)
    a.importNoHorizOverflowMin = await js<boolean>(
      `document.documentElement.scrollWidth <= window.innerWidth && (${q('import')}?.scrollWidth ?? 0) <= window.innerWidth`
    )
    win.setSize(1000, 700)
    await wait(120)

    // Validation error with icon when submitting empty import
    await click('btn-import-submit')
    a.importEmptyError = (await waitFor('import-error')) && (await text('import-error')) === S.errTitleEmpty
    a.importEmptyErrorIcon = await js<boolean>(`!!${q('import-error')}?.querySelector('svg')`)

    // Quoted CSV commas and escaped quotes in paste box
    await click('import-sep-comma')
    await setValue(q('import-text'), '"Alpha, one","Beta, two"\n"Say ""hi""","Привет, мир"')
    await until(async () => (await count('import-preview-row')) === 2)
    a.importCsvRows = await js<{ term: string | null; def: string | null }[]>(
      `[...document.querySelectorAll('[data-testid="import-preview-row"]')].map(r => ({ term: r.querySelector('[data-testid="import-preview-term"]')?.textContent ?? null, def: r.querySelector('[data-testid="import-preview-def"]')?.textContent ?? null }))`
    )
    a.importCsvCounts = await js<{ valid: string | null; bad: string | null }>(
      `({ valid: ${q('import-valid-count')}?.getAttribute('data-count') ?? null, bad: ${q('import-bad-count')}?.getAttribute('data-count') ?? null })`
    )

    // Load a realistic 20-valid + 2-bad sample .txt through the real file input
    const sampleLines: string[] = []
    for (let i = 1; i <= 10; i++) sampleLines.push(`Import Term ${i}\tImport Def ${i}`)
    sampleLines.push('')
    sampleLines.push('Broken line without tab')
    for (let i = 11; i <= 20; i++) sampleLines.push(`Import Term ${i}\tImport Def ${i}`)
    sampleLines.push('Missing definition\t   ')
    const sampleContent = sampleLines.join('\n')

    await js(`(() => {
      const inp = ${q('import-file')}
      const dt = new DataTransfer()
      dt.items.add(new File([${JSON.stringify(sampleContent)}], 'imported-20.txt', { type: 'text/plain' }))
      inp.files = dt.files
      inp.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
    a.importTitlePrefilled = await until(async () => (await js<string>(`${q('import-title')}.value`)) === 'imported-20')
    a.importFileName = await text('import-file-name')
    a.importAutoDetectedTab = await js<boolean>(`${q('import-sep-tab')}?.getAttribute('aria-pressed') === 'true'`)
    await until(async () => (await count('import-preview-row')) === 20)
    a.importFileCounts = await js<{ valid: string | null; bad: string | null; rows: number; badItems: number; badIcons: boolean }>(
      `({
        valid: ${q('import-valid-count')}?.getAttribute('data-count') ?? null,
        bad: ${q('import-bad-count')}?.getAttribute('data-count') ?? null,
        rows: document.querySelectorAll('[data-testid="import-preview-row"]').length,
        badItems: document.querySelectorAll('[data-testid="import-bad-item"]').length,
        badIcons: [...document.querySelectorAll('[data-testid="import-bad-item"]')].every(el => !!el.querySelector('svg'))
      })`
    )

    await click('btn-import-submit')
    a.importCreatedEditor = (await waitFor('editor')) && (await editorLoaded())
    a.importEditorHeading = await js<string | null>('document.querySelector("h1")?.textContent ?? null')
    a.importEditorCardRows = await count('card-row')
    const importedRow = (await sets()).data.find((x) => x.title === 'imported-20')
    a.importDbCardCount = importedRow ? (await cards(importedRow.id)).data.length : 0

    await click('btn-back')
    await homeLoaded()
    await until(async () => (await count('deck')) === 4)

    // Stage 8 part 2: Re-import the exported CSV and JSON through ImportPage and verify exact round-trip (including starred)
    const exportedCsvContent = readFileSync(exportCsvPath, 'utf8')
    const exportedJsonContent = readFileSync(exportJsonPath, 'utf8')

    // Re-import CSV
    await click('btn-import')
    await waitFor('import')
    await importLoaded()
    await js(`(() => {
      const inp = ${q('import-file')}
      const dt = new DataTransfer()
      dt.items.add(new File([${JSON.stringify(exportedCsvContent)}], 'smoke-set.csv', { type: 'text/csv' }))
      inp.files = dt.files
      inp.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
    await until(async () => (await count('import-preview-row')) === 4)
    a.reimportCsvCommaAuto = await js<boolean>(`${q('import-sep-comma')}?.getAttribute('aria-pressed') === 'true'`)
    await setValue(q('import-title'), 'Smoke CSV roundtrip')
    await click('btn-import-submit')
    await waitFor('editor')
    await editorLoaded()
    const csvCopyRow = (await sets()).data.find((x) => x.title === 'Smoke CSV roundtrip')
    const csvCopyCards = csvCopyRow ? (await cards(csvCopyRow.id)).data : []
    a.reimportCsvCards = csvCopyCards.map((c) => ({ term: c.term, definition: c.definition }))
    if (csvCopyRow) await js(`window.fateqviz.db.deleteSet(${csvCopyRow.id})`)
    await click('btn-back')
    await homeLoaded()
    await until(async () => (await count('deck')) === 4)

    // Re-import JSON (must detect JSON badge, preserve description and starred === 1 on card 0)
    await click('btn-import')
    await waitFor('import')
    await importLoaded()
    await js(`(() => {
      const inp = ${q('import-file')}
      const dt = new DataTransfer()
      dt.items.add(new File([${JSON.stringify(exportedJsonContent)}], 'smoke-set.json', { type: 'application/json' }))
      inp.files = dt.files
      inp.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
    a.reimportJsonBadge = await waitFor('import-json-badge')
    await until(async () => (await count('import-preview-row')) === 4)
    a.reimportJsonTitlePrefilled = await js<string>(`${q('import-title')}.value`)
    a.reimportJsonDescPrefilled = await js<string>(`${q('import-description')}.value`)
    a.reimportJsonStarCount = await count('import-preview-star')
    await setValue(q('import-title'), 'Smoke JSON roundtrip')
    await click('btn-import-submit')
    await waitFor('editor')
    await editorLoaded()
    const jsonCopyRow = (await sets()).data.find((x) => x.title === 'Smoke JSON roundtrip')
    const jsonCopyCards = jsonCopyRow ? (await cards(jsonCopyRow.id)).data : []
    a.reimportJsonCards = jsonCopyCards.map((c) => ({ term: c.term, definition: c.definition, starred: c.starred }))
    if (jsonCopyRow) await js(`window.fateqviz.db.deleteSet(${jsonCopyRow.id})`)
    await click('btn-back')
    await homeLoaded()
    await until(async () => (await count('deck')) === 4)

    // Stage 9: Spaced repetition (FSRS review due queue, 5 cards rated 1,2,3,4,3, SQLite verification, unlimited practice ahead)
    const dueBefore = Number((await js<string | null>(`${q('home-due-count')}?.getAttribute('data-count') ?? null`)) ?? '0')
    a.reviewDueBefore = dueBefore
    a.reviewHomeBtnEnabled = await js<boolean>(`!${q('btn-review-due')}.disabled`)
    await click('btn-review-due')
    a.reviewOpened = (await waitFor('review')) && (await reviewLoaded())
    a.reviewHeading = await text('review-heading')
    a.expectedReviewHeading = S.reviewHeading

    // 800x560 fit before reveal
    win.setSize(800, 560)
    await wait(120)
    a.reviewFrontFitsMin = await js<boolean>(
      `['btn-review-back','review-card','btn-review-reveal','review-hint'].every(id => { const r = document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect(); return !!r && r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth }) && document.documentElement.scrollWidth <= window.innerWidth`
    )
    win.setSize(1000, 700)
    await wait(120)

    // Space reveals answer and shows 4 rating buttons with distinct interval previews
    await js('document.activeElement?.blur()')
    await key('Space', ' ')
    a.reviewRevealedWithSpace = await waitFor('review-answer')
    a.reviewIntervals = await js<string[]>(
      `[1,2,3,4].map(i => document.querySelector('[data-testid="rate-interval-'+i+'"]')?.textContent?.trim() ?? '')`
    )
    a.reviewRatingIconsOk = await js<boolean>(
      `[1,2,3,4].every(i => !!document.querySelector('[data-testid="btn-rate-'+i+'"] svg'))`
    )

    win.setSize(800, 560)
    await wait(120)
    a.reviewBackFitsMin = await js<boolean>(
      `['btn-review-back','review-card','btn-rate-1','btn-rate-2','btn-rate-3','btn-rate-4','review-hint'].every(id => { const r = document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect(); return !!r && r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth }) && document.documentElement.scrollWidth <= window.innerWidth`
    )
    win.setSize(1000, 700)
    await wait(120)

    // Review 5 cards with ratings [1, 2, 3, 4, 3]
    const smokeRatings = [1, 2, 3, 4, 3] as const
    const reviewedCardIds: number[] = []
    for (let i = 0; i < smokeRatings.length; i++) {
      if (i > 0) {
        await waitFor('btn-review-reveal')
        await js('document.activeElement?.blur()')
        await key('Space', ' ')
        await waitFor('review-answer')
      }
      const cid = Number((await js<string | null>(`${q('review-card')}?.getAttribute('data-card-id') ?? null`)) ?? '0')
      reviewedCardIds.push(cid)
      const prevProgress = await text('review-progress')
      await click(`btn-rate-${smokeRatings[i]}`)
      await until(async () => (await text('review-progress')) !== prevProgress || (await exists('review-finish')))
    }
    a.reviewedCardCount = reviewedCardIds.length

    // Inspect SQLite card_state & review_log directly for the 5 reviewed cards
    const db = getDb()
    const dueByCard = reviewedCardIds.map(
      (cid) => (db.prepare('SELECT due FROM card_state WHERE card_id = ?').get(cid) as { due: number } | undefined)?.due ?? 0
    )
    a.reviewDuesStrictlyIncreasing =
      dueByCard.length === 5 &&
      dueByCard[0] > 0 &&
      dueByCard[0] < dueByCard[1] &&
      dueByCard[1] < dueByCard[2] &&
      dueByCard[2] < dueByCard[3]
    const revLogs = db
      .prepare("SELECT card_id, mode, rating, correct FROM review_log WHERE mode = 'review' ORDER BY id")
      .all() as { card_id: number; mode: string; rating: number; correct: number }[]
    a.reviewLogCount = revLogs.length
    a.reviewLogRatings = revLogs.map((r) => r.rating)
    a.reviewLogCorrect = revLogs.map((r) => r.correct)

    // Return to HomePage: due count dropped by 5
    await click('btn-review-back')
    await waitFor('home')
    await homeLoaded()
    const dueAfter = Number((await js<string | null>(`${q('home-due-count')}?.getAttribute('data-count') ?? null`)) ?? '-1')
    a.reviewDueAfter = dueAfter
    a.reviewDueDroppedBy5 = dueAfter === dueBefore - 5

    // Verify unlimited extra review on Smoke set (whose 4 cards were just reviewed, so due === 0)
    await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.includes(${JSON.stringify(SET_TITLE)})).click()`)
    await waitFor('editor')
    await editorLoaded()
    a.smokeSetDueCountZero = (await js<string | null>(`${q('set-due-count')}?.getAttribute('data-count') ?? null`)) === '0'
    a.smokeSetReviewEnabledAtZero = await js<boolean>(`!${q('btn-review-set')}.disabled`)
    await click('btn-review-set')
    await waitFor('review')
    await reviewLoaded()
    a.reviewCaughtUpShown = await waitFor('review-caught-up')
    await click('btn-review-ahead')
    a.reviewAheadLoaded = (await waitFor('review-card')) && (await text('review-progress')) === '1 / 4'
    await key('Escape')
    await waitFor('editor')
    await editorLoaded()
    await click('btn-back')
    await homeLoaded()

    // Stage 8 part 3: Create full backup .zip via BackupDialog on HomePage (includes Learn, Test, and Review progress)
    await click('btn-backup')
    a.backupDialogOpened = await waitFor('dialog')
    win.setSize(800, 560)
    await wait(100)
    a.backupDialogNoOverflowMin = await js<boolean>('document.documentElement.scrollWidth <= window.innerWidth')
    win.setSize(1000, 700)
    await wait(100)
    await click('btn-backup-create')
    a.backupCreateSuccess = await until(async () => ((await text('backup-success')) ?? '').includes('smoke-backup.zip'))
    a.backupCreateIcon = await js<boolean>(`!!${q('backup-success')}?.querySelector('svg')`)
    a.backupZipExists = existsSync(backupZipPath)
    await click('btn-backup-close')
    a.backupDialogClosed = await gone('dialog')

    // Stage 12: Stats page from HomePage and SetEditor, verified directly against SQLite review_log & card_state
    const dbStatsTotals = db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM sets) AS sets,
                (SELECT COUNT(*) FROM cards) AS cards,
                (SELECT COUNT(*) FROM review_log) AS reviews,
                (SELECT COALESCE(SUM(correct), 0) FROM review_log) AS correct,
                (SELECT COUNT(*) FROM review_log WHERE mode = 'learn') AS learn_logs,
                (SELECT COUNT(*) FROM review_log WHERE mode = 'test') AS test_logs,
                (SELECT COUNT(*) FROM review_log WHERE mode = 'review') AS review_logs`
      )
      .get() as {
      sets: number
      cards: number
      reviews: number
      correct: number
      learn_logs: number
      test_logs: number
      review_logs: number
    }
    const dbStateRow = db
      .prepare(
        `SELECT SUM(CASE WHEN cs.card_id IS NULL OR cs.state NOT IN (1, 2, 3) THEN 1 ELSE 0 END) AS s_new,
                SUM(CASE WHEN cs.state = 1 THEN 1 ELSE 0 END) AS s_learning,
                SUM(CASE WHEN cs.state = 2 THEN 1 ELSE 0 END) AS s_review,
                SUM(CASE WHEN cs.state = 3 THEN 1 ELSE 0 END) AS s_relearning
         FROM cards c
         LEFT JOIN card_state cs ON cs.card_id = c.id`
      )
      .get() as { s_new: number; s_learning: number; s_review: number; s_relearning: number }
    const dbSmokeRow = db
      .prepare(
        `SELECT COUNT(c.id) AS total,
                SUM(CASE WHEN cs.state = 2 THEN 1 ELSE 0 END) AS mastered
         FROM cards c
         LEFT JOIN card_state cs ON cs.card_id = c.id
         WHERE c.set_id = ?`
      )
      .get(smokeSetId!) as { total: number; mastered: number }
    const expectedOverallMastery =
      dbStatsTotals.cards === 0 ? 0 : Math.round((dbStateRow.s_review / dbStatsTotals.cards) * 100)
    const expectedSmokeMastery =
      dbSmokeRow.total === 0 ? 0 : Math.round((dbSmokeRow.mastered / dbSmokeRow.total) * 100)

    a.statsDbLearnLogs = dbStatsTotals.learn_logs
    a.statsDbTestLogs = dbStatsTotals.test_logs
    a.statsDbReviewLogs = dbStatsTotals.review_logs
    a.statsExpectedReviews = dbStatsTotals.reviews
    a.statsExpectedMastery = expectedOverallMastery
    a.statsExpectedSmokeMastery = expectedSmokeMastery

    await click('btn-stats')
    a.statsOpened = (await waitFor('stats')) && (await statsLoaded())
    a.statsHeading = await text('stats-heading')
    a.expectedStatsHeading = S.statsHeading

    const statsUi = await js<{
      sets: number
      cards: number
      reviews: number
      mastery: number
      accuracy: string | null
      states: { new: number; learning: number; review: number; relearning: number }
      stateIconsOk: boolean
      barCount: number
      todayBarTotal: number
      todayBarCorrect: number
      smokeSetMastery: number
    }>(`(() => {
      const sc = ${q('stats-sets-cards')}
      const stKeys = ['new', 'learning', 'review', 'relearning']
      const states = {}
      let stateIconsOk = true
      for (const k of stKeys) {
        const el = document.querySelector('[data-testid="stats-state-' + k + '"]')
        states[k] = Number(el?.getAttribute('data-count') ?? -1)
        if (!el?.querySelector('svg')) stateIconsOk = false
      }
      const bars = [...document.querySelectorAll('[data-testid="stats-history-bar"]')]
      const lastBar = bars[bars.length - 1]
      const smokeRow = document.querySelector('[data-testid="stats-set-row"][data-set-id="${smokeSetId}"]')
      return {
        sets: Number(sc?.getAttribute('data-sets') ?? -1),
        cards: Number(sc?.getAttribute('data-cards') ?? -1),
        reviews: Number(${q('stats-reviews')}?.getAttribute('data-value') ?? -1),
        mastery: Number(${q('stats-mastery')}?.getAttribute('data-value') ?? -1),
        accuracy: ${q('stats-accuracy')}?.textContent?.trim() ?? null,
        states,
        stateIconsOk,
        barCount: bars.length,
        todayBarTotal: Number(lastBar?.getAttribute('data-total') ?? -1),
        todayBarCorrect: Number(lastBar?.getAttribute('data-correct') ?? -1),
        smokeSetMastery: Number(smokeRow?.querySelector('[data-testid="stats-set-mastery"]')?.getAttribute('data-value') ?? -1)
      }
    })()`)

    a.statsMatchesDb =
      statsUi.sets === dbStatsTotals.sets &&
      statsUi.cards === dbStatsTotals.cards &&
      statsUi.reviews === dbStatsTotals.reviews &&
      statsUi.mastery === expectedOverallMastery &&
      statsUi.accuracy === `${Math.round((dbStatsTotals.correct / dbStatsTotals.reviews) * 100)}%`
    a.statsStatesSumMatchesCards =
      statsUi.states.new + statsUi.states.learning + statsUi.states.review + statsUi.states.relearning ===
        dbStatsTotals.cards &&
      statsUi.states.new === dbStateRow.s_new &&
      statsUi.states.learning === dbStateRow.s_learning &&
      statsUi.states.review === dbStateRow.s_review &&
      statsUi.states.relearning === dbStateRow.s_relearning &&
      statsUi.stateIconsOk
    a.statsTodayBarMatches =
      statsUi.barCount === 14 &&
      statsUi.todayBarTotal === dbStatsTotals.reviews &&
      statsUi.todayBarCorrect === dbStatsTotals.correct
    a.statsSmokeMasteryMatches = statsUi.smokeSetMastery === expectedSmokeMastery

    // Expand Smoke set row and verify per-card history rows + icons
    await js(
      `document.querySelector('[data-testid="stats-set-row"][data-set-id="${smokeSetId}"] [data-testid="btn-set-history"]').click()`
    )
    a.statsCardHistoryLoaded = await until(() =>
      js<boolean>(`${q('stats-card-history')}?.getAttribute('data-loaded') === 'true'`)
    )
    a.statsCardHistoryCount = await count('stats-card-row')
    a.statsCardHistoryIconsOk = await js<boolean>(
      `[...document.querySelectorAll('[data-testid="stats-card-row"]')].every(r => !!r.querySelector('svg'))`
    )

    // 800x560 fit + Tab reachability + Escape back to HomePage
    win.setSize(800, 560)
    await wait(120)
    a.statsNoHorizOverflowMin = await js<boolean>(
      `document.documentElement.scrollWidth <= window.innerWidth && (${q('stats')}?.scrollWidth ?? 0) <= window.innerWidth`
    )
    win.setSize(1000, 700)
    await wait(120)

    await focus('btn-stats-back')
    a.statsTabs = await tabs(6)
    await key('Escape')
    a.statsEscapeReturnedHome = (await waitFor('home')) && (await homeLoaded())

    // Open Stats from SetEditor -> pre-selects and auto-loads Smoke set card history, back returns to SetEditor
    await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.includes(${JSON.stringify(SET_TITLE)})).click()`)
    await waitFor('editor')
    await editorLoaded()
    await click('btn-set-stats')
    a.statsOpenedFromEditor = (await waitFor('stats')) && (await statsLoaded())
    a.statsEditorPreselected = await until(() =>
      js<boolean>(
        `${q('stats-card-history')}?.getAttribute('data-set-id') === ${JSON.stringify(String(smokeSetId))} && ${q('stats-card-history')}?.getAttribute('data-loaded') === 'true' && document.querySelectorAll('[data-testid="stats-card-row"]').length === 4`
      )
    )
    await click('btn-stats-back')
    a.statsBackReturnedEditor = (await waitFor('editor')) && (await editorLoaded())
    await click('btn-back')
    await homeLoaded()

    // Stage 13: Settings and live i18n (EN/RU), dark theme, in-app reduced motion, default shuffle, TTS voice
    await click('btn-settings')
    a.settingsOpened = (await waitFor('settings')) && (await settingsLoaded())

    win.setSize(800, 560)
    await wait(120)
    a.settingsNoHorizOverflowMin = await js<boolean>(
      `document.documentElement.scrollWidth <= window.innerWidth && (${q('settings')}?.scrollWidth ?? 0) <= window.innerWidth`
    )
    win.setSize(1000, 700)
    await wait(120)

    await focus('btn-settings-back')
    a.settingsTabs = await tabs(12)

    // Switch live to English: check SettingsPage, TitleBar, and HomePage with zero Cyrillic in UI chrome
    await click('settings-lang-en')
    await until(async () => (await text('settings-heading')) === 'Settings')
    const enCheck = await js<{
      docLang: string
      heading: string | null
      minLabel: string | null
      closeLabel: string | null
      settingsNoCyrillic: boolean
    }>(`(() => {
      const texts = []
      for (const el of document.querySelectorAll('[data-testid="settings"] h1, [data-testid="settings"] h2, [data-testid="settings"] label, [data-testid="settings"] p, [data-testid="settings"] button, [data-testid="settings"] .settings-row__label, [data-testid="settings"] .settings__hint-pill')) {
        if (el.getAttribute('data-testid') === 'settings-lang-ru') continue
        texts.push(el.textContent || '')
      }
      const tb = [
        document.querySelector('[data-testid="btn-minimize"]')?.getAttribute('aria-label') || '',
        document.querySelector('[data-testid="btn-maximize"]')?.getAttribute('aria-label') || '',
        document.querySelector('[data-testid="btn-close"]')?.getAttribute('aria-label') || ''
      ]
      const joined = texts.concat(tb).join(' ')
      return {
        docLang: document.documentElement.lang,
        heading: ${q('settings-heading')}?.textContent ?? null,
        minLabel: document.querySelector('[data-testid="btn-minimize"]')?.getAttribute('aria-label') ?? null,
        closeLabel: document.querySelector('[data-testid="btn-close"]')?.getAttribute('aria-label') ?? null,
        settingsNoCyrillic: !/[\\u0400-\\u04FF]/.test(joined)
      }
    })()`)
    await click('btn-settings-back')
    await waitFor('home')
    await homeLoaded()
    const enHomeCheck = await js<{ heading: string | null; settingsBtn: string | null; homeChromeNoCyrillic: boolean }>(`(() => {
      const ids = ['home-heading', 'btn-review-due', 'btn-stats', 'btn-backup', 'btn-import', 'btn-settings', 'btn-new-set', 'pill-all', 'pill-unsorted', 'btn-new-folder']
      const joined = ids.map(id => document.querySelector('[data-testid="' + id + '"]')?.textContent || '').join(' ')
      return {
        heading: ${q('home-heading')}?.textContent ?? null,
        settingsBtn: ${q('btn-settings')}?.textContent ?? null,
        homeChromeNoCyrillic: !/[\\u0400-\\u04FF]/.test(joined)
      }
    })()`)
    a.settingsEnLiveOk =
      enCheck.docLang === 'en' &&
      enCheck.heading === 'Settings' &&
      enCheck.minLabel === 'Minimize' &&
      enCheck.closeLabel === 'Close' &&
      enCheck.settingsNoCyrillic &&
      enHomeCheck.heading === 'My sets' &&
      enHomeCheck.settingsBtn === 'Settings' &&
      enHomeCheck.homeChromeNoCyrillic

    // Reopen Settings and switch live to Russian: check SettingsPage, TitleBar, Escape back, and HomePage with zero stray English chrome
    await click('btn-settings')
    await waitFor('settings')
    await settingsLoaded()
    await click('settings-lang-ru')
    await until(async () => (await text('settings-heading')) === 'Настройки')
    const ruCheck = await js<{
      docLang: string
      heading: string | null
      minLabel: string | null
      closeLabel: string | null
      settingsNoStrayEn: boolean
    }>(`(() => {
      const texts = []
      for (const el of document.querySelectorAll('[data-testid="settings"] h1, [data-testid="settings"] h2, [data-testid="settings"] label, [data-testid="settings"] p, [data-testid="settings"] button, [data-testid="settings"] .settings-row__label, [data-testid="settings"] .settings__hint-pill')) {
        if (el.getAttribute('data-testid') === 'settings-lang-en') continue
        texts.push(el.textContent || '')
      }
      const tb = [
        document.querySelector('[data-testid="btn-minimize"]')?.getAttribute('aria-label') || '',
        document.querySelector('[data-testid="btn-maximize"]')?.getAttribute('aria-label') || '',
        document.querySelector('[data-testid="btn-close"]')?.getAttribute('aria-label') || ''
      ]
      const cleaned = texts.concat(tb).join(' ').replace(/Fateqviz|Windows|Esc/g, '')
      return {
        docLang: document.documentElement.lang,
        heading: ${q('settings-heading')}?.textContent ?? null,
        minLabel: document.querySelector('[data-testid="btn-minimize"]')?.getAttribute('aria-label') ?? null,
        closeLabel: document.querySelector('[data-testid="btn-close"]')?.getAttribute('aria-label') ?? null,
        settingsNoStrayEn: !/[A-Za-z]/.test(cleaned)
      }
    })()`)
    await key('Escape')
    a.settingsEscapeReturnedHome = (await waitFor('home')) && (await homeLoaded())
    const ruHomeCheck = await js<{ heading: string | null; settingsBtn: string | null; homeChromeNoStrayEn: boolean }>(`(() => {
      const ids = ['home-heading', 'btn-review-due', 'btn-stats', 'btn-backup', 'btn-import', 'btn-settings', 'btn-new-set', 'pill-all', 'pill-unsorted', 'btn-new-folder']
      const joined = ids.map(id => document.querySelector('[data-testid="' + id + '"]')?.textContent || '').join(' ')
      return {
        heading: ${q('home-heading')}?.textContent ?? null,
        settingsBtn: ${q('btn-settings')}?.textContent ?? null,
        homeChromeNoStrayEn: !/[A-Za-z]/.test(joined)
      }
    })()`)
    a.settingsRuLiveOk =
      ruCheck.docLang === 'ru' &&
      ruCheck.heading === 'Настройки' &&
      ruCheck.minLabel === 'Свернуть' &&
      ruCheck.closeLabel === 'Закрыть' &&
      ruCheck.settingsNoStrayEn &&
      ruHomeCheck.heading === 'Мои наборы' &&
      ruHomeCheck.settingsBtn === 'Настройки' &&
      ruHomeCheck.homeChromeNoStrayEn

    // Reopen Settings: enable Dark theme, in-app Reduced Motion, Default Shuffle, and preferred TTS voice
    await click('btn-settings')
    await waitFor('settings')
    await settingsLoaded()
    await click('settings-theme-dark')
    await until(() => js<boolean>(`document.documentElement.dataset.theme === 'dark'`))
    a.settingsDarkThemeOk = await js<boolean>(`(() => {
      const root = getComputedStyle(document.documentElement)
      const paperVar = root.getPropertyValue('--color-paper').trim().toLowerCase()
      const bodyBg = getComputedStyle(document.querySelector('.stage__body')).backgroundColor
      return document.documentElement.dataset.theme === 'dark' && paperVar === '#241c16' && bodyBg === 'rgb(36, 28, 22)'
    })()`)

    await click('settings-reduced-motion')
    await until(() => js<boolean>(`document.documentElement.dataset.reducedMotion === 'true'`))
    a.settingsReducedMotionOk = await js<boolean>(`(() => {
      const root = getComputedStyle(document.documentElement)
      return ${q('settings-reduced-motion')}?.getAttribute('aria-checked') === 'true' &&
        document.documentElement.dataset.reducedMotion === 'true' &&
        root.getPropertyValue('--dur-flip').trim() === '0ms'
    })()`)

    await click('settings-default-shuffle')
    await until(() => js<boolean>(`${q('settings-default-shuffle')}?.getAttribute('aria-checked') === 'true'`))
    a.settingsDefaultShuffleChecked = true

    // Stub voices + utterance to verify TTS voice selector, Test voice button, and Flashcards TTS forwarding
    await js(`(() => {
      window.__smokeSettingsSpoken = []
      const synth = window.speechSynthesis
      if (synth) {
        window.__smokeOrigGetVoices13 = synth.getVoices.bind(synth)
        window.__smokeOrigSpeak13 = synth.speak.bind(synth)
        window.__smokeOrigUtterance13 = window.SpeechSynthesisUtterance
        const mockVoices = [
          { voiceURI: 'smoke-en-voice', name: 'Smoke English Voice', lang: 'en-US', localService: true, default: true },
          { voiceURI: 'smoke-ru-voice', name: 'Smoke Russian Voice', lang: 'ru-RU', localService: true, default: false }
        ]
        synth.getVoices = () => mockVoices
        window.SpeechSynthesisUtterance = function(text) {
          this.text = text
          this.lang = ''
          this.voice = null
          this.onend = null
          this.onerror = null
        }
        synth.speak = (u) => {
          window.__smokeSettingsSpoken.push({ text: u.text, lang: u.lang, voiceURI: u.voice?.voiceURI ?? null })
          setTimeout(() => { u.onend && u.onend(new Event('end')) }, 20)
        }
        if (typeof synth.dispatchEvent === 'function') {
          synth.dispatchEvent(new Event('voiceschanged'))
        }
      }
    })()`)
    await until(() =>
      js<boolean>(`[...(${q('settings-tts-voice')}?.options ?? [])].some(o => o.value === 'smoke-ru-voice')`)
    )
    await setSelect(q('settings-tts-voice'), 'smoke-ru-voice')
    await until(async () => {
      const rows = db.prepare('SELECT key, value FROM settings ORDER BY key ASC').all() as { key: string; value: string }[]
      return rows.some((r) => r.key === 'ttsVoiceUri' && r.value === 'smoke-ru-voice')
    })
    await click('btn-settings-tts-test')
    await until(() => js<boolean>(`(window.__smokeSettingsSpoken?.length ?? 0) >= 1`))
    a.settingsTtsTestVoiceUri = await js<string | null>(`window.__smokeSettingsSpoken?.[0]?.voiceURI ?? null`)

    // Verify all 5 settings rows directly in SQLite
    const dbSettingsRows = db
      .prepare('SELECT key, value FROM settings ORDER BY key ASC')
      .all() as { key: string; value: string }[]
    a.settingsDbMap = Object.fromEntries(dbSettingsRows.map((r) => [r.key, r.value]))

    // Verify defaultShuffle and preferred TTS voice apply in FlashcardsPage
    await click('btn-settings-back')
    await waitFor('home')
    await homeLoaded()
    await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.includes(${JSON.stringify(SET_TITLE)})).click()`)
    await waitFor('editor')
    await editorLoaded()
    await click('btn-study')
    await waitFor('flashcards')
    await flashcardsLoaded()
    a.settingsFlashcardsDefaultShuffle = await js<boolean>(`${q('btn-shuffle')}?.getAttribute('aria-pressed') === 'true'`)
    await js(`window.__smokeSettingsSpoken = []`)
    await click('btn-speak')
    await until(() => js<boolean>(`(window.__smokeSettingsSpoken?.length ?? 0) >= 1`))
    a.settingsFlashcardsTtsVoiceUri = await js<string | null>(`window.__smokeSettingsSpoken?.[0]?.voiceURI ?? null`)
    await js(`(() => {
      const synth = window.speechSynthesis
      if (synth) {
        if (window.__smokeOrigGetVoices13) { synth.getVoices = window.__smokeOrigGetVoices13; delete window.__smokeOrigGetVoices13 }
        if (window.__smokeOrigSpeak13) { synth.speak = window.__smokeOrigSpeak13; delete window.__smokeOrigSpeak13 }
      }
      if (window.__smokeOrigUtterance13) { window.SpeechSynthesisUtterance = window.__smokeOrigUtterance13; delete window.__smokeOrigUtterance13 }
    })()`)
    await click('btn-study-back')
    await waitFor('editor')
    await editorLoaded()
    await click('btn-back')
    await homeLoaded()

    // Re-capture smoke-backup.zip so Launch 3 clean restore also includes all 5 Stage 13 settings
    await click('btn-backup')
    await waitFor('dialog')
    await click('btn-backup-create')
    await until(async () => ((await text('backup-success')) ?? '').includes('smoke-backup.zip'))
    await click('btn-backup-close')
    await gone('dialog')

    // Stage 14: Anki plain-text import (.txt with headers, metadata columns, #html:true, multiline quotes, Extra column, 1 malformed row)
    await click('btn-import')
    await waitFor('import')
    await importLoaded()

    const ankiSample = [
      '#separator:tab',
      '#html:true',
      '#notetype column:1',
      '#deck column:2',
      '#tags column:6',
      '#columns:Notetype\tDeck\tFront\tBack\tExtra\tTags',
      'Basic\tBiology\t<b>Mitosis</b>\tCell division<br>producing <i>two</i> &amp; identical cells\tNote 1\tcell',
      'Basic\tBiology\t"Osmosis\n(water)"\t"Diffusion across<br>a ""semi-permeable"" membrane"\tNote 2\tcell',
      'Basic\tBiology\tRibosome\t\tNote 3\tcell',
      'Basic\tBiology\tATP\tEnergy currency [sound:atp.mp3]<style>.x{color:red}</style>\tNote 4\tbio'
    ].join('\n')

    await js(`(() => {
      const inp = ${q('import-file')}
      const dt = new DataTransfer()
      dt.items.add(new File([${JSON.stringify(ankiSample)}], 'anki-biology.txt', { type: 'text/plain' }))
      inp.files = dt.files
      inp.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)

    a.ankiBadgeOk = (await waitFor('import-anki-badge')) && (await js<boolean>(`!!${q('import-anki-badge')}?.querySelector('svg')`))
    a.ankiControlsShown = await waitFor('import-anki-controls')
    await until(async () => (await count('import-preview-row')) === 3 && (await count('import-bad-item')) === 1)
    a.ankiTitlePrefilled = (await js<string>(`${q('import-title')}.value`)) === 'anki-biology'
    a.ankiSepPillsDisabled = await js<boolean>(`[...document.querySelectorAll('.import-sep__pill')].every(b => b.disabled)`)
    a.ankiAutoColumns = await js<{ term: string; def: string }>(`({
      term: ${q('import-anki-term-col')}?.value ?? '',
      def: ${q('import-anki-def-col')}?.value ?? ''
    })`)
    a.ankiPreviewRows = await js<{ term: string | null; def: string | null }[]>(
      `[...document.querySelectorAll('[data-testid="import-preview-row"]')].map(r => ({
        term: r.querySelector('[data-testid="import-preview-term"]')?.textContent ?? null,
        def: r.querySelector('[data-testid="import-preview-def"]')?.textContent ?? null
      }))`
    )
    a.ankiBadCount = await count('import-bad-item')
    a.ankiBadIcon = await js<boolean>(`!!document.querySelector('[data-testid="import-bad-item"] svg')`)

    // Remap Definition column to Extra (4) -> 4 valid cards, 0 bad lines
    await setSelect(q('import-anki-def-col'), '4')
    await until(async () => (await count('import-preview-row')) === 4 && (await count('import-bad-item')) === 0)
    a.ankiRemapExtraCounts = await js<{ valid: string | null; bad: string | null }>(
      `({ valid: ${q('import-valid-count')}?.getAttribute('data-count') ?? null, bad: ${q('import-bad-count')}?.getAttribute('data-count') ?? null })`
    )
    a.ankiRemapExtraDefs = await js<(string | null)[]>(
      `[...document.querySelectorAll('[data-testid="import-preview-def"]')].map(el => el.textContent ?? null)`
    )

    // Remap Definition column to same as Term (2) -> inline icon error and disabled submit
    await setSelect(q('import-anki-def-col'), '2')
    a.ankiSameColError = await waitFor('import-anki-same-col-error')
    a.ankiSameColIcon = await js<boolean>(`!!${q('import-anki-same-col-error')}?.querySelector('svg')`)
    a.ankiSameColSubmitDisabled = await js<boolean>(`${q('btn-import-submit')}.disabled`)

    // Remap Definition column back to Back (3) -> 3 valid cards, 1 bad line, submit enabled
    await setSelect(q('import-anki-def-col'), '3')
    await until(async () => (await count('import-preview-row')) === 3 && (await count('import-bad-item')) === 1)
    a.ankiRestoredBackOk = await js<boolean>(`!${q('import-anki-same-col-error')} && !${q('btn-import-submit')}.disabled`)

    // Keyboard Tab reachability and 800x560 fit with zero horizontal overflow
    await focus('btn-import-file')
    a.ankiTabs = await tabs(12)
    win.setSize(800, 560)
    await wait(120)
    a.ankiNoHorizOverflowMin = await js<boolean>(
      `document.documentElement.scrollWidth <= window.innerWidth && (${q('import')}?.scrollWidth ?? 0) <= window.innerWidth`
    )
    win.setSize(1000, 700)
    await wait(120)

    // Submit and verify SetEditor + SQLite persistence
    await click('btn-import-submit')
    a.ankiEditorOpened = (await waitFor('editor')) && (await editorLoaded())
    a.ankiEditorHeading = await js<string | null>('document.querySelector("h1")?.textContent ?? null')
    a.ankiEditorCardCount = await count('card-row')
    const ankiSetDb = (await sets()).data.find((x) => x.title === 'anki-biology')
    const ankiDbCardRows = ankiSetDb
      ? (db.prepare('SELECT term, definition FROM cards WHERE set_id = ? ORDER BY position').all(ankiSetDb.id) as {
          term: string
          definition: string
        }[])
      : []
    a.ankiDbCards = ankiDbCardRows
    await click('btn-back')
    await homeLoaded()
    await until(async () => (await count('deck')) === 5)

    // Stage 15a: AI prompt clipboard copy & resilient JSON import from messy LLM response
    await click('btn-import')
    await waitFor('import')
    await importLoaded()

    a.aiPromptBtnVisible = await js<boolean>(
      `(() => { const b = ${q('btn-copy-ai-prompt')}; if (!b) return false; const r = b.getBoundingClientRect(); return b.getAttribute('type') === 'button' && r.width > 0 && r.height > 0 })()`
    )
    a.aiPromptBtnSizeOk = await js<boolean>(
      `(() => { const b = ${q('btn-copy-ai-prompt')}; if (!b) return false; const r = b.getBoundingClientRect(); const fs = parseFloat(getComputedStyle(b).fontSize); return fs >= 13 && r.height >= 28 })()`
    )
    await focus('btn-import-file')
    a.aiPromptTabs = await tabs(10)

    const prevClipboard = await clipboard.readText()
    try {
      await click('btn-copy-ai-prompt')
      a.aiPromptCopiedVisible = await waitFor('import-ai-prompt-copied')
      a.aiPromptCopiedIcon = await js<boolean>(`!!${q('import-ai-prompt-copied')}?.querySelector('svg')`)
      a.aiPromptClipboardMatch = (await clipboard.readText()) === buildAiImportPrompt('ru')
    } finally {
      await clipboard.writeText(prevClipboard)
    }

    const messyAiResponse = [
      'Вот готовые карточки по теме:',
      '```json',
      '{',
      '  "format": "fateqviz-set",',
      '  "version": 1,',
      '  "set": {',
      '    "title": "AI JSON Smoke",',
      '    "description": "Сгенерировано нейросетью",',
      '  },',
      '  "cards": [',
      '    { "term": "Albedo", "definition": "Доля отраженного света", "starred": true, },',
      '    { "term": "Пустое определение", "definition": "   ", },',
      '    { "front": "Aphelion", "back": "Самая дальняя точка орбиты", "starred": false },',
      '    { "question": "Perihelion", "answer": "Ближайшая точка орбиты" },',
      '  ],',
      '}',
      '```',
      'Надеюсь, эти карточки помогут в подготовке!'
    ].join('\n')

    await setValue(q('import-text'), messyAiResponse)
    a.aiJsonBadgeVisible = await waitFor('import-json-badge')
    await until(async () => (await count('import-preview-row')) === 3 && (await count('import-bad-item')) === 1)
    a.aiTitleAutofilled = await js<string>(`${q('import-title')}.value`)
    a.aiDescAutofilled = await js<string>(`${q('import-description')}.value`)
    a.aiPreviewCounts = await js<{
      valid: string | null
      bad: string | null
      stars: number
      badIcon: boolean
      badLabel: string | null
      badReason: string | null
    }>(`({
      valid: ${q('import-valid-count')}?.getAttribute('data-count') ?? null,
      bad: ${q('import-bad-count')}?.getAttribute('data-count') ?? null,
      stars: document.querySelectorAll('[data-testid="import-preview-star"]').length,
      badIcon: !!document.querySelector('[data-testid="import-bad-item"] svg'),
      badLabel: document.querySelector('[data-testid="import-bad-item"] .import-bad-item__line')?.textContent ?? null,
      badReason: document.querySelector('[data-testid="import-bad-item"] .import-bad-item__reason')?.textContent ?? null
    })`)

    win.setSize(800, 560)
    await wait(120)
    a.aiNoHorizOverflowMin = await js<boolean>(
      `document.documentElement.scrollWidth <= window.innerWidth && (${q('import')}?.scrollWidth ?? 0) <= window.innerWidth`
    )
    win.setSize(1000, 700)
    await wait(120)

    await click('btn-import-submit')
    a.aiEditorOpened = (await waitFor('editor')) && (await editorLoaded())
    a.aiEditorHeading = await js<string | null>('document.querySelector("h1")?.textContent ?? null')
    a.aiEditorCardCount = await count('card-row')
    const aiSetDb = (await sets()).data.find((x) => x.title === 'AI JSON Smoke')
    a.aiDbCards = aiSetDb
      ? (db
          .prepare('SELECT term, definition, starred FROM cards WHERE set_id = ? ORDER BY position')
          .all(aiSetDb.id) as { term: string; definition: string; starred: number }[])
      : []
    await click('btn-back')
    await homeLoaded()
    await until(async () => (await count('deck')) === 6)

    // Stage 16b: DeckCard right-click context menu -> Escape -> Delete -> Cancel -> Delete -> Confirm
    const aiTileSel = `document.querySelector('[data-testid="deck"][data-set-id="${aiSetDb?.id ?? -1}"]')`
    const dispatchAiContextMenu = () =>
      js<boolean>(`(() => {
        const d = ${aiTileSel}
        if (!d) return false
        d.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        const r = d.getBoundingClientRect()
        const ev = new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          button: 2,
          clientX: Math.round(r.right - 6),
          clientY: Math.round(r.bottom - 6)
        })
        d.dispatchEvent(ev)
        return ev.defaultPrevented
      })()`)

    a.contextMenuPreventedDefault = await dispatchAiContextMenu()
    a.contextMenuOpened = await waitFor('deck-context-menu')
    a.contextMenuAttrs = await js<{
      role: string | null
      inViewport: boolean
      noHorizOverflow: boolean
      deleteRole: string | null
      deleteType: string | null
      deleteIcon: boolean
      deleteText: string | null
    }>(`(() => {
      const m = ${q('deck-context-menu')}
      const btn = m?.querySelector('[data-testid="deck-menu-delete"]')
      const r = m?.getBoundingClientRect()
      return {
        role: m?.getAttribute('role') ?? null,
        inViewport: !!r && r.top >= 40 && r.left >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
        noHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
        deleteRole: btn?.getAttribute('role') ?? null,
        deleteType: btn?.getAttribute('type') ?? null,
        deleteIcon: !!btn?.querySelector('svg'),
        deleteText: btn?.textContent?.trim() ?? null
      }
    })()`)

    await key('Escape')
    a.contextMenuEscapeClosed = await gone('deck-context-menu')
    a.contextMenuEscapeFocusReturned = await js<boolean>(`document.activeElement === ${aiTileSel}`)

    await dispatchAiContextMenu()
    await waitFor('deck-context-menu')
    await click('deck-menu-delete')
    a.contextMenuClosedOnDeleteClick = await gone('deck-context-menu')
    a.contextMenuConfirmOpened = await waitFor('dialog')
    const ctxConfirmBody = (await text('confirm-body')) ?? ''
    a.contextMenuConfirmBodyOk = ctxConfirmBody.includes('AI JSON Smoke') && ctxConfirmBody.includes('3 карты')
    await click('confirm-cancel')
    a.contextMenuCancelClosed = await gone('dialog')
    a.contextMenuCancelKeptDeck = (await count('deck')) === 6
    a.contextMenuCancelFocusReturned = await js<boolean>(`document.activeElement === ${aiTileSel}`)

    await dispatchAiContextMenu()
    await waitFor('deck-context-menu')
    await click('deck-menu-delete')
    await waitFor('dialog')
    await click('confirm-ok')
    a.contextMenuDeleteDialogClosed = await gone('dialog')
    a.contextMenuDeletedDeckCount = await until(async () => (await count('deck')) === 5)
    a.contextMenuDeletedInDb =
      aiSetDb != null &&
      (db.prepare('SELECT COUNT(*) AS n FROM sets WHERE id = ?').get(aiSetDb.id) as { n: number }).n === 0 &&
      (db.prepare('SELECT COUNT(*) AS n FROM cards WHERE set_id = ?').get(aiSetDb.id) as { n: number }).n === 0

    // Stage 15 part 1: empty Unsorted hint when all sets live in folders (restore exact DB state afterwards)
    const preAuditSets = (await sets()).data
    const preAuditFolders = (await folders()).data
    const unsortedIds = preAuditSets.filter((x) => x.folder_id === null).map((x) => x.id)
    const stage15FolderId = preAuditFolders[0]?.id ?? null
    if (stage15FolderId !== null && unsortedIds.length > 0) {
      for (const sid of unsortedIds) {
        await js(`window.fateqviz.db.moveSet(${sid}, ${stage15FolderId})`)
      }
      await reloaded()
      await homeLoaded()
      await click('pill-unsorted')
      await waitFor('empty')
      const emptyTitle = await text('empty-title')
      const emptyHint = await text('empty-hint')
      const emptyImportShown = await exists('btn-empty-import')
      a.emptyUnsortedHintOk =
        emptyTitle === STRINGS.ru.emptyUnsorted &&
        emptyHint === STRINGS.ru.emptyUnsortedHint &&
        emptyHint !== STRINGS.ru.noSetsHint &&
        !emptyImportShown
      for (const sid of unsortedIds) {
        await js(`window.fateqviz.db.moveSet(${sid}, null)`)
      }
      await reloaded()
      await homeLoaded()
      await click('pill-all')
      await until(async () => (await count('deck')) === 5)
    }

    // Stage 15 part 2: cross-cutting accessibility, button type/name, Tab focus, and 800x560 overflow audit across all 10 views
    const auditView = async (view: string) => {
      await wait(40)
      const buttonsOk = await js<boolean>(`(() => {
        const btns = [...document.querySelectorAll('button')]
        for (const b of btns) {
          if (b.disabled) continue
          const style = getComputedStyle(b)
          if (style.display === 'none' || style.visibility === 'hidden') continue
          const rect = b.getBoundingClientRect()
          if (rect.width === 0 || rect.height === 0) continue
          const t = b.getAttribute('type')
          if (t !== 'button' && t !== 'submit') return false
          const txt = (b.textContent || '').trim()
          const aria = (b.getAttribute('aria-label') || '').trim()
          const lbyId = b.getAttribute('aria-labelledby')
          const lby = lbyId ? (document.getElementById(lbyId)?.textContent || '').trim() : ''
          if (!txt && !aria && !lby) return false
        }
        return true
      })()`)
      await js('document.activeElement?.blur()')
      const seen = await tabs(5)
      const tabAdvanced = new Set(seen.filter((x) => x && x !== 'BODY')).size >= 2
      win.setSize(800, 560)
      await wait(90)
      const noHorizOverflow = await js<boolean>('document.documentElement.scrollWidth <= window.innerWidth')
      win.setSize(1000, 700)
      await wait(90)
      return { view, buttonsOk, tabAdvanced, noHorizOverflow }
    }

    const stage15Audit: { view: string; buttonsOk: boolean; tabAdvanced: boolean; noHorizOverflow: boolean }[] = []
    stage15Audit.push(await auditView('home'))

    await click('btn-review-due')
    await waitFor('review')
    await reviewLoaded()
    stage15Audit.push(await auditView('review'))
    await click('btn-review-back')
    await waitFor('home')
    await homeLoaded()

    await click('btn-import')
    await waitFor('import')
    await importLoaded()
    stage15Audit.push(await auditView('import'))
    await click('btn-import-back')
    await waitFor('home')
    await homeLoaded()

    await click('btn-stats')
    await waitFor('stats')
    await statsLoaded()
    stage15Audit.push(await auditView('stats'))
    await click('btn-stats-back')
    await waitFor('home')
    await homeLoaded()

    await click('btn-settings')
    await waitFor('settings')
    await settingsLoaded()
    stage15Audit.push(await auditView('settings'))
    await click('btn-settings-back')
    await waitFor('home')
    await homeLoaded()

    await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.includes(${JSON.stringify(SET_TITLE)})).click()`)
    await waitFor('editor')
    await editorLoaded()
    stage15Audit.push(await auditView('editor'))

    await click('btn-study')
    await waitFor('flashcards')
    await flashcardsLoaded()
    stage15Audit.push(await auditView('flashcards'))
    await click('btn-study-back')
    await waitFor('editor')
    await editorLoaded()

    await click('btn-learn')
    await waitFor('learn')
    await learnLoaded()
    stage15Audit.push(await auditView('learn'))
    await click('btn-learn-back')
    await waitFor('editor')
    await editorLoaded()

    await click('btn-test')
    await waitFor('test')
    await testLoaded()
    stage15Audit.push(await auditView('test'))
    await click('btn-test-back')
    await waitFor('editor')
    await editorLoaded()

    await click('btn-match')
    await waitFor('match')
    await matchLoaded()
    stage15Audit.push(await auditView('match'))
    await click('btn-match-back')
    await waitFor('editor')
    await editorLoaded()

    await click('btn-back')
    await waitFor('home')
    await homeLoaded()
    await until(async () => (await count('deck')) === 5)
    a.stage15Audit = stage15Audit

    // Stage A3 + A4: real Chromium mobile-viewport layout checks via CDP Emulation.setDeviceMetricsOverride
    const checkMobileViewport = async (width: number, height: number, includeFullStudy: boolean) => {
      await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 2,
        mobile: true
      })
      await until(() => js<boolean>(`window.innerWidth === ${width} && window.innerHeight === ${height}`))
      await wait(80)

      const home = await js<{
        width: number
        height: number
        noHorizOverflow: boolean
        minBtnHeight: number
        minPillHeight: number
        deckCount: number
        twoColGrid: boolean
        deckLabelsFlatPaper: boolean
      }>(`(() => {
        const probe = document.createElement('div')
        probe.style.backgroundColor = 'var(--color-paper)'
        document.body.appendChild(probe)
        const paperRgb = getComputedStyle(probe).backgroundColor
        probe.remove()

        const visHeight = (sel) => [...document.querySelectorAll(sel)]
          .filter((el) => {
            const s = getComputedStyle(el)
            const r = el.getBoundingClientRect()
            return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0
          })
          .map((el) => el.getBoundingClientRect().height)

        const btnH = visHeight('.btn')
        const pillH = visHeight('.pill')
        const decks = [...document.querySelectorAll('[data-testid="deck"]')]
        let twoColGrid = false
        if (decks.length >= 3) {
          const r0 = decks[0].getBoundingClientRect()
          const r1 = decks[1].getBoundingClientRect()
          const r2 = decks[2].getBoundingClientRect()
          const grid = document.querySelector('.grid')
          const cols = grid ? getComputedStyle(grid).gridTemplateColumns.trim().split(' ').filter(Boolean).length : 0
          twoColGrid = cols === 2 && Math.abs(r0.top - r1.top) <= 2 && r1.left > r0.right && r2.top > r0.bottom
        }
        const labels = [...document.querySelectorAll('.deck__label')]
        const deckLabelsFlatPaper =
          labels.length > 0 &&
          labels.every((el) => {
            const s = getComputedStyle(el)
            return s.backgroundColor === paperRgb && s.backgroundImage === 'none'
          })

        return {
          width: window.innerWidth,
          height: window.innerHeight,
          noHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
          minBtnHeight: btnH.length ? Math.min(...btnH) : 0,
          minPillHeight: pillH.length ? Math.min(...pillH) : 0,
          deckCount: decks.length,
          twoColGrid,
          deckLabelsFlatPaper
        }
      })()`)

      await click('btn-new-set')
      await waitFor('dialog')
      await wait(40)
      const newSetDialog = await js<{
        inViewport: boolean
        noHorizOverflow: boolean
        minControlHeight: number
      }>(`(() => {
        const d = ${q('dialog')}
        const r = d?.getBoundingClientRect()
        const controls = d ? [...d.querySelectorAll('.btn, input')] : []
        const heights = controls.map((el) => el.getBoundingClientRect().height)
        return {
          inViewport: !!r && r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1,
          noHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
          minControlHeight: heights.length ? Math.min(...heights) : 0
        }
      })()`)
      await key('Escape')
      await gone('dialog')

      await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.includes(${JSON.stringify(SET_TITLE)})).click()`)
      await waitFor('editor')
      await editorLoaded()
      await wait(60)
      const editor = await js<{
        noHorizOverflow: boolean
        minBtnHeight: number
        minIconWidth: number
        minIconHeight: number
        cardRowStacked: boolean
        addFormStacked: boolean
        inputsFlatPaper: boolean
      }>(`(() => {
        const probe = document.createElement('div')
        probe.style.backgroundColor = 'var(--color-paper)'
        document.body.appendChild(probe)
        const paperRgb = getComputedStyle(probe).backgroundColor
        probe.remove()

        const visRects = (sel) => [...document.querySelectorAll(sel)]
          .filter((el) => {
            const s = getComputedStyle(el)
            const r = el.getBoundingClientRect()
            return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0
          })
          .map((el) => el.getBoundingClientRect())

        const btnRects = visRects('.btn')
        const iconRects = visRects('.icon-btn')
        const firstRow = document.querySelector('[data-testid="card-row"]')
        const termEl = firstRow?.querySelector('[data-testid="card-term"]')
        const defEl = firstRow?.querySelector('[data-testid="card-def"]')
        let cardRowStacked = false
        if (termEl && defEl) {
          const tr = termEl.getBoundingClientRect()
          const dr = defEl.getBoundingClientRect()
          cardRowStacked = dr.top >= tr.bottom - 1 && Math.abs(tr.left - dr.left) <= 2 && Math.abs(tr.width - dr.width) <= 2
        }
        const addTerm = ${q('add-term')}
        const addDef = ${q('add-def')}
        const addBtn = ${q('add-submit')}
        let addFormStacked = false
        if (addTerm && addDef && addBtn) {
          const r1 = addTerm.getBoundingClientRect()
          const r2 = addDef.getBoundingClientRect()
          const r3 = addBtn.getBoundingClientRect()
          addFormStacked = r2.top >= r1.bottom - 1 && r3.top >= r2.bottom - 1
        }
        const cardInputs = [...document.querySelectorAll('[data-testid="card-term"], [data-testid="card-def"], [data-testid="add-term"], [data-testid="add-def"]')]
        const inputsFlatPaper =
          cardInputs.length >= 4 &&
          cardInputs.every((el) => {
            const s = getComputedStyle(el)
            return s.backgroundColor === paperRgb && s.backgroundImage === 'none'
          })

        return {
          noHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
          minBtnHeight: btnRects.length ? Math.min(...btnRects.map((r) => r.height)) : 0,
          minIconWidth: iconRects.length ? Math.min(...iconRects.map((r) => r.width)) : 0,
          minIconHeight: iconRects.length ? Math.min(...iconRects.map((r) => r.height)) : 0,
          cardRowStacked,
          addFormStacked,
          inputsFlatPaper
        }
      })()`)

      await click('btn-delete-set')
      await waitFor('dialog')
      await wait(40)
      const confirmDialog = await js<{
        inViewport: boolean
        noHorizOverflow: boolean
        minBtnHeight: number
      }>(`(() => {
        const d = ${q('dialog')}
        const r = d?.getBoundingClientRect()
        const btns = d ? [...d.querySelectorAll('.btn')] : []
        const heights = btns.map((el) => el.getBoundingClientRect().height)
        return {
          inViewport: !!r && r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1,
          noHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
          minBtnHeight: heights.length ? Math.min(...heights) : 0
        }
      })()`)
      await click('confirm-cancel')
      await gone('dialog')

      // Stage A4: Flashcards mobile layout (+ real touch swipe on portrait)
      await click('btn-study')
      await waitFor('flashcards')
      await flashcardsLoaded()
      await wait(60)
      const flashcards = await js<{
        noHorizOverflow: boolean
        cardFitsViewport: boolean
        cardHeight: number
        minControlHeight: number
        bodyFlatPaper: boolean
      }>(`(() => {
        const probe = document.createElement('div')
        probe.style.backgroundColor = 'var(--color-paper)'
        document.body.appendChild(probe)
        const paperRgb = getComputedStyle(probe).backgroundColor
        probe.remove()

        const card = ${q('flashcard')}
        const cr = card?.getBoundingClientRect()
        const ctrls = ['btn-prev', 'btn-star', 'btn-speak', 'btn-next']
          .map((id) => document.querySelector('[data-testid="' + id + '"]')?.getBoundingClientRect().height ?? 0)
          .filter((h) => h > 0)
        const bodies = [...document.querySelectorAll('.fcard__body')]
        const bodyFlatPaper =
          bodies.length > 0 &&
          bodies.every((el) => {
            const s = getComputedStyle(el)
            return s.backgroundColor === paperRgb && s.backgroundImage === 'none'
          })
        return {
          noHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
          cardFitsViewport: !!cr && cr.left >= 0 && cr.right <= window.innerWidth + 1,
          cardHeight: cr ? cr.height : 0,
          minControlHeight: ctrls.length === 4 ? Math.min(...ctrls) : 0,
          bodyFlatPaper
        }
      })()`)

      let flashcardsSwipe: { leftMovedNextNoFlip: boolean; rightMovedPrevNoFlip: boolean } | null = null
      if (includeFullStudy) {
        await js(`(() => {
          const el = ${q('flashcard')}
          const t1 = new Touch({ identifier: 7, target: el, clientX: 250, clientY: 320, pageX: 250, pageY: 320 })
          el.dispatchEvent(new TouchEvent('touchstart', { touches: [t1], targetTouches: [t1], changedTouches: [t1], bubbles: true, cancelable: true }))
          const t2 = new Touch({ identifier: 7, target: el, clientX: 130, clientY: 324, pageX: 130, pageY: 324 })
          el.dispatchEvent(new TouchEvent('touchend', { touches: [], targetTouches: [], changedTouches: [t2], bubbles: true, cancelable: true }))
          el.click()
        })()`)
        await until(async () => (await text('study-progress')) === '2 / 4')
        const leftMovedNextNoFlip =
          (await text('study-progress')) === '2 / 4' &&
          (await js<string>(`${q('flashcard')}?.dataset.side ?? ''`)) === 'front'

        await js(`(() => {
          const el = ${q('flashcard')}
          const t1 = new Touch({ identifier: 8, target: el, clientX: 110, clientY: 320, pageX: 110, pageY: 320 })
          el.dispatchEvent(new TouchEvent('touchstart', { touches: [t1], targetTouches: [t1], changedTouches: [t1], bubbles: true, cancelable: true }))
          const t2 = new Touch({ identifier: 8, target: el, clientX: 230, clientY: 325, pageX: 230, pageY: 325 })
          el.dispatchEvent(new TouchEvent('touchend', { touches: [], targetTouches: [], changedTouches: [t2], bubbles: true, cancelable: true }))
          el.click()
        })()`)
        await until(async () => (await text('study-progress')) === '1 / 4')
        const rightMovedPrevNoFlip =
          (await text('study-progress')) === '1 / 4' &&
          (await js<string>(`${q('flashcard')}?.dataset.side ?? ''`)) === 'front'
        flashcardsSwipe = { leftMovedNextNoFlip, rightMovedPrevNoFlip }
      }
      await click('btn-study-back')
      await waitFor('editor')
      await editorLoaded()

      // Stage A4: Match mobile layout (both portrait and landscape)
      await click('btn-match')
      await waitFor('match')
      await matchLoaded()
      await wait(60)
      const match = await js<{
        noHorizOverflow: boolean
        cols: number
        tileCount: number
        minTileHeight: number
        tilesFlatPaper: boolean
      }>(`(() => {
        const probe = document.createElement('div')
        probe.style.backgroundColor = 'var(--color-paper)'
        document.body.appendChild(probe)
        const paperRgb = getComputedStyle(probe).backgroundColor
        probe.remove()

        const board = ${q('match-board')}
        const cols = board ? getComputedStyle(board).gridTemplateColumns.trim().split(' ').filter(Boolean).length : 0
        const tiles = [...document.querySelectorAll('[data-testid="match-tile"]')]
        const heights = tiles.map((el) => el.getBoundingClientRect().height)
        const tilesFlatPaper =
          tiles.length > 0 &&
          tiles.every((el) => {
            const s = getComputedStyle(el)
            return s.backgroundColor === paperRgb && s.backgroundImage === 'none'
          })
        return {
          noHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
          cols,
          tileCount: tiles.length,
          minTileHeight: heights.length ? Math.min(...heights) : 0,
          tilesFlatPaper
        }
      })()`)
      await click('btn-match-back')
      await waitFor('editor')
      await editorLoaded()

      let learn: {
        noHorizOverflow: boolean
        oneColOptions: boolean
        minOptHeight: number
        flatPaper: boolean
      } | null = null
      let test: {
        configNoHorizOverflow: boolean
        minConfigControlHeight: number
        configFlatPaper: boolean
        activeNoHorizOverflow: boolean
        hasBars: boolean
        hasMatchSelects: boolean
        minBarHeight: number
        minSelectHeight: number
        matchRowStacked: boolean
        activeFlatPaper: boolean
      } | null = null

      if (includeFullStudy) {
        // Stage A4: Learn mobile layout (read-only, no DB writes)
        await click('btn-learn')
        await waitFor('learn')
        await learnLoaded()
        await wait(60)
        learn = await js(`(() => {
          const probe = document.createElement('div')
          probe.style.backgroundColor = 'var(--color-paper)'
          document.body.appendChild(probe)
          const paperRgb = getComputedStyle(probe).backgroundColor
          probe.remove()

          const grid = document.querySelector('.learn__options')
          const cols = grid ? getComputedStyle(grid).gridTemplateColumns.trim().split(' ').filter(Boolean).length : 0
          const opts = [...document.querySelectorAll('[data-testid="learn-option"]')]
          let stacked = false
          if (opts.length >= 2) {
            const r0 = opts[0].getBoundingClientRect()
            const r1 = opts[1].getBoundingClientRect()
            stacked = r1.top >= r0.bottom - 1 && Math.abs(r0.left - r1.left) <= 2
          }
          const heights = opts.map((el) => el.getBoundingClientRect().height)
          const promptBody = document.querySelector('.learn__prompt-body')
          const surfaces = promptBody ? [promptBody, ...opts] : opts
          const flatPaper =
            surfaces.length >= 3 &&
            surfaces.every((el) => {
              const s = getComputedStyle(el)
              return s.backgroundColor === paperRgb && s.backgroundImage === 'none'
            })
          return {
            noHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
            oneColOptions: cols === 1 && stacked,
            minOptHeight: heights.length ? Math.min(...heights) : 0,
            flatPaper
          }
        })()`)
        await click('btn-learn-back')
        await waitFor('editor')
        await editorLoaded()

        // Stage A4: Test mobile layout (config + active MCQ & matching, read-only, no submit)
        await click('btn-test')
        await waitFor('test')
        await testLoaded()
        await wait(60)
        const testConfig = await js<{
          configNoHorizOverflow: boolean
          minConfigControlHeight: number
          configFlatPaper: boolean
        }>(`(() => {
          const probe = document.createElement('div')
          probe.style.backgroundColor = 'var(--color-paper)'
          document.body.appendChild(probe)
          const paperRgb = getComputedStyle(probe).backgroundColor
          probe.remove()

          const toggles = [...document.querySelectorAll('.test-type-toggle')]
          const countInp = ${q('test-count')}
          const ctrls = countInp ? [...toggles, countInp] : toggles
          const heights = ctrls.map((el) => el.getBoundingClientRect().height)
          const flatPaper =
            ctrls.length >= 5 &&
            ctrls.every((el) => {
              const s = getComputedStyle(el)
              return s.backgroundColor === paperRgb && s.backgroundImage === 'none'
            })
          return {
            configNoHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
            minConfigControlHeight: heights.length ? Math.min(...heights) : 0,
            configFlatPaper: flatPaper
          }
        })()`)

        await click('test-type-truefalse')
        await click('test-type-written')
        await click('btn-test-start')
        await until(() => js<boolean>(`document.querySelectorAll('.test-bar').length >= 2 && document.querySelectorAll('.test-match-select').length >= 2`))
        await wait(60)
        const testActive = await js<{
          activeNoHorizOverflow: boolean
          hasBars: boolean
          hasMatchSelects: boolean
          minBarHeight: number
          minSelectHeight: number
          matchRowStacked: boolean
          activeFlatPaper: boolean
        }>(`(() => {
          const probe = document.createElement('div')
          probe.style.backgroundColor = 'var(--color-paper)'
          document.body.appendChild(probe)
          const paperRgb = getComputedStyle(probe).backgroundColor
          probe.remove()

          const bars = [...document.querySelectorAll('.test-bar')]
          const bodies = [...document.querySelectorAll('.test-bar__body')]
          const selects = [...document.querySelectorAll('.test-match-select')]
          const firstRow = document.querySelector('.test-match-row')
          const termEl = firstRow?.querySelector('.test-match-row__term')
          const ctrlEl = firstRow?.querySelector('.test-match-row__control')
          let matchRowStacked = false
          if (termEl && ctrlEl) {
            const tr = termEl.getBoundingClientRect()
            const cr = ctrlEl.getBoundingClientRect()
            matchRowStacked = cr.top >= tr.bottom - 1
          }
          const surfaces = [...bodies, ...selects]
          const activeFlatPaper =
            surfaces.length >= 4 &&
            surfaces.every((el) => {
              const s = getComputedStyle(el)
              return s.backgroundColor === paperRgb && s.backgroundImage === 'none'
            })
          return {
            activeNoHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
            hasBars: bars.length >= 2,
            hasMatchSelects: selects.length >= 2,
            minBarHeight: bars.length ? Math.min(...bars.map((el) => el.getBoundingClientRect().height)) : 0,
            minSelectHeight: selects.length ? Math.min(...selects.map((el) => el.getBoundingClientRect().height)) : 0,
            matchRowStacked,
            activeFlatPaper
          }
        })()`)
        test = { ...testConfig, ...testActive }
        await click('btn-test-back')
        await waitFor('editor')
        await editorLoaded()
      }

      await click('btn-back')
      await waitFor('home')
      await homeLoaded()
      await until(async () => (await count('deck')) === 5)

      let review: {
        frontNoHorizOverflow: boolean
        noHorizOverflow: boolean
        twoColRatings: boolean
        minRateBtnHeight: number
        flatPaper: boolean
      } | null = null
      let stats: {
        noHorizOverflow: boolean
        hasChart: boolean
        cardRowCount: number
        minToggleHeight: number
        flatPaper: boolean
      } | null = null
      let settings: {
        noHorizOverflow: boolean
        minSwitchHeight: number
        minPillHeight: number
        selectHeight: number
        flatPaper: boolean
      } | null = null
      let importPage: {
        noHorizOverflow: boolean
        minControlHeight: number
        flatPaper: boolean
      } | null = null
      let backupDialog: {
        inViewport: boolean
        noHorizOverflow: boolean
        minBtnHeight: number
      } | null = null

      if (includeFullStudy) {
        // Stage A4: Review mobile layout (reveal without rating, read-only)
        await click('btn-review-due')
        await waitFor('review')
        await reviewLoaded()
        await waitFor('btn-review-reveal')
        await wait(60)
        const frontNoHorizOverflow = await js<boolean>('document.documentElement.scrollWidth <= window.innerWidth')
        await click('btn-review-reveal')
        await waitFor('review-answer')
        await wait(60)
        const reviewAfter = await js<{
          noHorizOverflow: boolean
          twoColRatings: boolean
          minRateBtnHeight: number
          flatPaper: boolean
        }>(`(() => {
          const probe = document.createElement('div')
          probe.style.backgroundColor = 'var(--color-paper)'
          document.body.appendChild(probe)
          const paperRgb = getComputedStyle(probe).backgroundColor
          probe.remove()

          const grid = document.querySelector('.review__ratings')
          const cols = grid ? getComputedStyle(grid).gridTemplateColumns.trim().split(' ').filter(Boolean).length : 0
          const btns = [1, 2, 3, 4].map((i) => document.querySelector('[data-testid="btn-rate-' + i + '"]')).filter(Boolean)
          let twoColRatings = false
          if (btns.length === 4) {
            const r0 = btns[0].getBoundingClientRect()
            const r1 = btns[1].getBoundingClientRect()
            const r2 = btns[2].getBoundingClientRect()
            twoColRatings = cols === 2 && Math.abs(r0.top - r1.top) <= 2 && r1.left > r0.right && r2.top >= r0.bottom - 1
          }
          const body = document.querySelector('.review-card__body')
          const surfaces = body ? [body, ...btns] : btns
          const flatPaper =
            surfaces.length === 5 &&
            surfaces.every((el) => {
              const s = getComputedStyle(el)
              return s.backgroundColor === paperRgb && s.backgroundImage === 'none'
            })
          return {
            noHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
            twoColRatings,
            minRateBtnHeight: btns.length === 4 ? Math.min(...btns.map((el) => el.getBoundingClientRect().height)) : 0,
            flatPaper
          }
        })()`)
        review = { frontNoHorizOverflow, ...reviewAfter }
        await click('btn-review-back')
        await waitFor('home')
        await homeLoaded()

        // Stage A4: Stats mobile layout (expanded set with card history rows + 14-day chart)
        await click('btn-stats')
        await waitFor('stats')
        await statsLoaded()
        await js(
          `document.querySelector('[data-testid="stats-set-row"][data-set-id="${smokeSetId}"] [data-testid="btn-set-history"]').click()`
        )
        await until(() => js<boolean>(`${q('stats-card-history')}?.getAttribute('data-loaded') === 'true'`))
        await wait(60)
        stats = await js(`(() => {
          const probe = document.createElement('div')
          probe.style.backgroundColor = 'var(--color-paper)'
          document.body.appendChild(probe)
          const paperRgb = getComputedStyle(probe).backgroundColor
          probe.remove()

          const chart = document.querySelector('.stats-chart')
          const rows = [...document.querySelectorAll('[data-testid="stats-card-row"]')]
          const toggles = [...document.querySelectorAll('.stats-set__toggle')]
          const panels = [...document.querySelectorAll('.stats-panel')]
          const surfaces = [...panels, ...(chart ? [chart] : []), ...rows]
          const flatPaper =
            surfaces.length >= 5 &&
            surfaces.every((el) => {
              const s = getComputedStyle(el)
              return s.backgroundColor === paperRgb && s.backgroundImage === 'none'
            })
          return {
            noHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
            hasChart: !!chart,
            cardRowCount: rows.length,
            minToggleHeight: toggles.length ? Math.min(...toggles.map((el) => el.getBoundingClientRect().height)) : 0,
            flatPaper
          }
        })()`)
        await click('btn-stats-back')
        await waitFor('home')
        await homeLoaded()

        // Stage A4: Settings mobile layout
        await click('btn-settings')
        await waitFor('settings')
        await settingsLoaded()
        await wait(60)
        settings = await js(`(() => {
          const probe = document.createElement('div')
          probe.style.backgroundColor = 'var(--color-paper)'
          document.body.appendChild(probe)
          const paperRgb = getComputedStyle(probe).backgroundColor
          probe.remove()

          const switches = [...document.querySelectorAll('.settings-switch')]
          const pills = [...document.querySelectorAll('.settings-pills .pill')]
          const sel = document.querySelector('.settings-tts__select')
          const panels = [...document.querySelectorAll('.settings-panel')]
          const rows = [...document.querySelectorAll('.settings-row')]
          const surfaces = [...panels, ...rows, ...(sel ? [sel] : [])]
          const flatPaper =
            surfaces.length >= 6 &&
            surfaces.every((el) => {
              const s = getComputedStyle(el)
              return s.backgroundColor === paperRgb && s.backgroundImage === 'none'
            })
          return {
            noHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
            minSwitchHeight: switches.length ? Math.min(...switches.map((el) => el.getBoundingClientRect().height)) : 0,
            minPillHeight: pills.length ? Math.min(...pills.map((el) => el.getBoundingClientRect().height)) : 0,
            selectHeight: sel ? sel.getBoundingClientRect().height : 0,
            flatPaper
          }
        })()`)
        await click('btn-settings-back')
        await waitFor('home')
        await homeLoaded()

        // Stage A6: ImportPage mobile layout (360x800)
        await click('btn-import')
        await waitFor('import')
        await importLoaded()
        await wait(60)
        importPage = await js(`(() => {
          const probe = document.createElement('div')
          probe.style.backgroundColor = 'var(--color-paper)'
          document.body.appendChild(probe)
          const paperRgb = getComputedStyle(probe).backgroundColor
          probe.remove()

          const controls = [
            ...document.querySelectorAll('.import-file-btn, .import-sep__pill, .import-ai-btn, .import-submit-btn, [data-testid="import-title"], [data-testid="import-folder"]')
          ]
          const surfaces = [
            document.querySelector('.import-rights'),
            document.querySelector('[data-testid="import-title"]'),
            document.querySelector('[data-testid="import-text"]')
          ].filter(Boolean)
          const flatPaper =
            surfaces.length === 3 &&
            surfaces.every((el) => {
              const s = getComputedStyle(el)
              return s.backgroundColor === paperRgb && s.backgroundImage === 'none'
            })
          return {
            noHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
            minControlHeight: controls.length ? Math.min(...controls.map((el) => el.getBoundingClientRect().height)) : 0,
            flatPaper
          }
        })()`)
        await click('btn-import-back')
        await waitFor('home')
        await homeLoaded()

        // Stage A6: BackupDialog mobile layout (360x800)
        await click('btn-backup')
        await waitFor('dialog')
        await wait(60)
        backupDialog = await js(`(() => {
          const dlg = document.querySelector('[data-testid="dialog"]')
          const r = dlg ? dlg.getBoundingClientRect() : null
          const btns = [...document.querySelectorAll('.eb-option__btn, [data-testid="btn-backup-close"]')]
          return {
            inViewport: !!r && r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1,
            noHorizOverflow: document.documentElement.scrollWidth <= window.innerWidth,
            minBtnHeight: btns.length ? Math.min(...btns.map((el) => el.getBoundingClientRect().height)) : 0
          }
        })()`)
        await click('btn-backup-close')
        await gone('dialog')
      }

      return { home, newSetDialog, editor, confirmDialog, flashcards, flashcardsSwipe, match, learn, test, review, stats, settings, importPage, backupDialog }
    }

    const mobileAttachedHere = !wc.debugger.isAttached()
    if (mobileAttachedHere) wc.debugger.attach('1.3')
    try {
      a.mobilePortrait = await checkMobileViewport(360, 800, true)
      a.mobileLandscape = await checkMobileViewport(800, 360, false)
    } finally {
      await wc.debugger.sendCommand('Emulation.clearDeviceMetricsOverride').catch(() => undefined)
      if (mobileAttachedHere && wc.debugger.isAttached()) wc.debugger.detach()
    }
    await until(() => js<boolean>('window.innerWidth >= 800 && window.innerHeight >= 560'))
    await wait(80)

    return a
  }

  async function scenarioB(_S: (typeof STRINGS)['en'], _lang: 'en' | 'ru') {
    const b: Record<string, unknown> = {}
    // Launch 1 persisted Russian language, Dark theme, reducedMotion, defaultShuffle, and ttsVoiceUri.
    const activeLang: 'en' | 'ru' = 'ru'
    const S = STRINGS[activeLang]
    await homeLoaded()
    await until(async () => (await count('deck')) === 5)

    // Stage 13 persistence: verify persisted dark theme, Russian language, reducedMotion, defaultShuffle, and ttsVoiceUri immediately on startup
    b.persistedThemeDark = await js<boolean>(`(() => {
      const paperVar = getComputedStyle(document.documentElement).getPropertyValue('--color-paper').trim().toLowerCase()
      return document.documentElement.dataset.theme === 'dark' && paperVar === '#241c16'
    })()`)
    b.persistedLangRu =
      (await js<string>(`document.documentElement.lang`)) === 'ru' &&
      (await text('home-heading')) === 'Мои наборы'
    b.persistedReducedMotion = await js<boolean>(`(() => {
      const dur = getComputedStyle(document.documentElement).getPropertyValue('--dur-flip').trim()
      return document.documentElement.dataset.reducedMotion === 'true' && dur === '0ms'
    })()`)
    await click('btn-settings')
    await waitFor('settings')
    await settingsLoaded()
    b.persistedSettingsControls = await js<{
      darkPressed: boolean
      ruPressed: boolean
      shuffleChecked: boolean
      motionChecked: boolean
      ttsVoice: string
    }>(`({
      darkPressed: ${q('settings-theme-dark')}?.getAttribute('aria-pressed') === 'true',
      ruPressed: ${q('settings-lang-ru')}?.getAttribute('aria-pressed') === 'true',
      shuffleChecked: ${q('settings-default-shuffle')}?.getAttribute('aria-checked') === 'true',
      motionChecked: ${q('settings-reduced-motion')}?.getAttribute('aria-checked') === 'true',
      ttsVoice: ${q('settings-tts-voice')}?.value ?? ''
    })`)
    await click('btn-settings-back')
    await waitFor('home')
    await homeLoaded()

    // Stage 14 persistence: verify Anki-imported set survived restart, then delete it before due/stats checks
    const ankiPersistedSet = (await sets()).data.find((s) => s.title === 'anki-biology')
    const ankiPersistedCards = ankiPersistedSet ? (await cards(ankiPersistedSet.id)).data : []
    b.ankiPersisted =
      !!ankiPersistedSet &&
      ankiPersistedSet.card_count === 3 &&
      (await tileTitles()).includes('anki-biology') &&
      ankiPersistedCards.map((c) => ({ term: c.term, definition: c.definition })).length === 3 &&
      ankiPersistedCards[0]?.term === 'Mitosis' &&
      ankiPersistedCards[0]?.definition === 'Cell division\nproducing two & identical cells' &&
      ankiPersistedCards[1]?.term === 'Osmosis\n(water)' &&
      ankiPersistedCards[1]?.definition === 'Diffusion across\na "semi-permeable" membrane' &&
      ankiPersistedCards[2]?.term === 'ATP' &&
      ankiPersistedCards[2]?.definition === 'Energy currency'
    if (ankiPersistedSet) {
      await js(`window.fateqviz.db.deleteSet(${ankiPersistedSet.id})`)
      await reloaded()
      await homeLoaded()
    }
    await until(async () => (await count('deck')) === 4)

    b.persistedDueCount = Number((await js<string | null>(`${q('home-due-count')}?.getAttribute('data-count') ?? null`)) ?? '-1')

    // Stage 12 persistence: confirm Stats retains review count and mastery % after restart
    await click('btn-stats')
    b.persistedStatsOpened = (await waitFor('stats')) && (await statsLoaded())
    b.persistedStatsReviews = Number((await js<string | null>(`${q('stats-reviews')}?.getAttribute('data-value') ?? null`)) ?? '-1')
    b.persistedStatsMastery = Number((await js<string | null>(`${q('stats-mastery')}?.getAttribute('data-value') ?? null`)) ?? '-1')
    await click('btn-stats-back')
    await waitFor('home')
    await homeLoaded()

    // Stage 7 persistence: verify imported 20-card set survived restart, then delete it before stage 2/3 checks
    const impSet = (await sets()).data.find((s) => s.title === 'imported-20')
    const impCards = impSet ? (await cards(impSet.id)).data : []
    b.importedPersisted =
      !!impSet &&
      impSet.card_count === 20 &&
      (await tileTitles()).includes('imported-20') &&
      impCards.length === 20 &&
      impCards[0]?.term === 'Import Term 1' &&
      impCards[0]?.definition === 'Import Def 1' &&
      impCards[19]?.term === 'Import Term 20' &&
      impCards[19]?.definition === 'Import Def 20'
    if (impSet) {
      await js(`window.fateqviz.db.deleteSet(${impSet.id})`)
      await reloaded()
      await homeLoaded()
    }

    await until(async () => (await count('deck')) === 3)
    b.persistedPills = await pillCounts()
    await click('pill-folder')
    await until(async () => (await count('deck')) === 2)
    b.persistedFolderHeading = await text('home-heading')
    b.persistedFolderTitles = (await tileTitles()).sort()

    // Delete folder: cancel first and check nothing changed, then confirm; sets remain and appear under Unsorted and All sets
    await focus('btn-delete-folder')
    await click('btn-delete-folder')
    b.folderConfirmOpened = await waitFor('dialog')
    b.folderConfirmBody = await text('confirm-body')
    b.expectedFolderConfirmBody = S.confirmDeleteFolderBody.replace('{name}', FOLDER_RENAMED).replace('{count}', setCountLabel(2, activeLang))
    await click('confirm-cancel')
    b.folderCancelClosed = await gone('dialog')
    b.folderStillThere = (await folders()).data.length === 1 && (await text('home-heading')) === FOLDER_RENAMED
    await click('btn-delete-folder')
    await waitFor('dialog')
    await click('confirm-ok')
    await gone('dialog')
    await until(async () => (await count('deck')) === 3)
    b.selectedAllAfterFolderDelete = await js(`${q('pill-all')}?.getAttribute('aria-pressed') === 'true'`)
    b.foldersLeft = (await folders()).data.length
    b.allTitlesAfterFolderDelete = (await tileTitles()).sort()
    await click('pill-unsorted')
    await until(async () => (await count('deck')) === 3)
    b.unsortedTitlesAfterFolderDelete = (await tileTitles()).sort()
    await click('pill-all')
    await until(async () => (await count('deck')) === 3)

    // Clean up the two extra sets, then run the stage 2 set persistence & delete check on SET_TITLE
    for (const extra of (await sets()).data.filter((s) => s.title !== SET_TITLE)) {
      await js(`window.fateqviz.db.deleteSet(${extra.id})`)
    }
    await reloaded()
    await homeLoaded()
    await until(async () => (await count('deck')) === 1)
    b.tile = await tile()
    b.expectedTile = { title: SET_TITLE, count: cardCountLabel(4, activeLang), tiles: 1 }
    await js('document.activeElement?.blur()')
    b.homeTabs = await tabs(18)
    await click('deck')
    b.editorOpened = (await waitFor('editor')) && (await editorLoaded())
    b.terms = await terms()
    b.defs = await defs()

    // Stage 11 persistence: verify card 0 image still renders in SetEditor and Flashcards after restart
    b.persistedEditorThumbLoaded = await until(() =>
      js<boolean>(`(() => { const img = ${row(0, 'card-image-thumb')}; return !!img && img.complete && img.naturalWidth > 0 })()`)
    )
    const launch2SmokeSetId = (await sets()).data.find((s) => s.title === SET_TITLE)?.id
    const persistedImgPath = launch2SmokeSetId != null ? (await cards(launch2SmokeSetId)).data[0]?.image_path ?? null : null
    b.persistedImageFileExists =
      typeof persistedImgPath === 'string' && existsSync(join(app.getPath('userData'), 'media', persistedImgPath))

    // Stage 4, 11 & 13 persistence: open Flashcards in launch 2, verify defaultShuffle active, then unshuffle to verify star & image on card 0
    await click('btn-study')
    b.studyReopened = (await waitFor('flashcards')) && (await flashcardsLoaded())
    b.persistedDefaultShufflePressed = await js<boolean>(`${q('btn-shuffle')}?.getAttribute('aria-pressed') === 'true'`)
    if (b.persistedDefaultShufflePressed) {
      await click('btn-shuffle')
      await until(() => js<boolean>(`${q('btn-shuffle')}?.getAttribute('aria-pressed') === 'false'`))
    }
    b.persistedStarPressed = await js<boolean>(`${q('btn-star')}?.getAttribute('aria-pressed') === 'true'`)
    await click('flashcard')
    await until(async () => (await js<string>(`${q('flashcard')}?.dataset.side`)) === 'back')
    b.persistedFlashcardImageLoaded = await until(() =>
      js<boolean>(`(() => { const img = ${q('flashcard-image')}; return !!img && img.complete && img.naturalWidth > 0 })()`)
    )
    await key('Right')
    await until(async () => (await text('study-progress')) === '2 / 4')
    b.secondCardUnstarred = await js<boolean>(`${q('btn-star')}?.getAttribute('aria-pressed') === 'false'`)
    await click('btn-study-back')
    await waitFor('editor')
    await editorLoaded()

    // Stage 11: remove image via card-remove-image and verify thumb gone, DB image_path null, orphan file deleted
    await js(`${row(0, 'card-remove-image')}.click()`)
    b.imageRemovedFromEditor = (await until(() => js<boolean>(`!${row(0, 'card-image-thumb')} && !!${row(0, 'card-add-image')}`)))
    b.imageRemovedInDb =
      launch2SmokeSetId != null && (await cards(launch2SmokeSetId)).data[0]?.image_path === null
    b.imageOrphanFileRemoved =
      typeof persistedImgPath === 'string' && !existsSync(join(app.getPath('userData'), 'media', persistedImgPath))

    // Stage 10 persistence: open Match in launch 2 and verify persisted best time from launch 1
    await click('btn-match')
    b.matchReopened = (await waitFor('match')) && (await matchLoaded())
    b.persistedMatchBestMs = await js<string | null>(`${q('match-best')}?.getAttribute('data-best-ms') ?? null`)
    await click('btn-match-back')
    await waitFor('editor')
    await editorLoaded()
    await click('btn-back')
    await homeLoaded()
    b.matchBackToHomeOk = await exists('home')
    await click('deck')
    await waitFor('editor')
    await editorLoaded()

    // cancel first: nothing changes, focus returns to the opener
    await focus('btn-delete-set')
    await click('btn-delete-set')
    b.confirmOpened = await waitFor('dialog')
    b.confirmBody = await text('confirm-body')
    b.expectedBody = S.confirmDeleteBody.replace('{title}', SET_TITLE).replace('{count}', cardCountLabel(4, activeLang))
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

  async function scenarioC(S: (typeof STRINGS)['en'], lang: 'en' | 'ru') {
    const c: Record<string, unknown> = {}
    const backupFileName = process.env['FATEQVIZ_SMOKE_BACKUP_FILE'] || 'restore-input.zip'
    const restorePath = join(app.getPath('userData'), backupFileName)
    setSmokeDialogResolver((req) => (req.kind === 'open' && req.ext === 'zip' ? restorePath : null))

    await homeLoaded()
    c.emptyShown = await exists('empty')
    c.emptyImportBtnVisible = await exists('btn-empty-import')
    c.initialSets = (await sets()).data.length

    await click('btn-empty-import')
    c.emptyImportOpensImportPage = (await waitFor('import')) && (await importLoaded())
    await click('btn-import-back')
    await waitFor('home')
    await homeLoaded()

    // Open BackupDialog, pick archive, verify ConfirmDialog with counts, Cancel first -> stays empty
    await click('btn-backup')
    c.backupDialogOpened = await waitFor('dialog')
    await click('btn-backup-restore')
    c.confirmOpened = await waitFor('confirm-body')
    const confirmBody = (await text('confirm-body')) ?? ''
    c.confirmHasFile = confirmBody.includes(backupFileName)
    c.confirmHasCounts =
      confirmBody.includes(folderCountLabel(1, lang)) &&
      confirmBody.includes(setCountLabel(4, lang)) &&
      confirmBody.includes(cardCountLabel(24, lang)) &&
      confirmBody.includes(mediaCountLabel(1, lang))
    c.confirmButtonText = await text('confirm-ok')
    c.expectedConfirmButtonText = S.backupConfirmBtn

    await click('confirm-cancel')
    c.cancelReturnedToBackup = await waitFor('btn-backup-restore')
    c.setsAfterCancel = (await sets()).data.length

    // Pick archive again and Confirm -> HomePage reloads with exact restored folders, sets, cards, and starred flag
    await click('btn-backup-restore')
    await waitFor('confirm-ok')
    await click('confirm-ok')
    c.restoreSuccess = await waitFor('backup-success')
    c.restoreSuccessIcon = await js<boolean>(`!!${q('backup-success')}?.querySelector('svg')`)
    await click('btn-backup-close')
    await gone('dialog')

    await until(async () => (await count('deck')) === 4)
    c.restoredThemeDark = await js<boolean>(`(() => {
      const paperVar = getComputedStyle(document.documentElement).getPropertyValue('--color-paper').trim().toLowerCase()
      return document.documentElement.dataset.theme === 'dark' && paperVar === '#241c16'
    })()`)
    c.restoredLangRu =
      (await js<string>(`document.documentElement.lang`)) === 'ru' &&
      (await text('home-heading')) === 'Мои наборы'
    c.restoredReducedMotion = await js<boolean>(`(() => {
      const dur = getComputedStyle(document.documentElement).getPropertyValue('--dur-flip').trim()
      return document.documentElement.dataset.reducedMotion === 'true' && dur === '0ms'
    })()`)
    const r3SettingsRows = getDb()
      .prepare('SELECT key, value FROM settings ORDER BY key ASC')
      .all() as { key: string; value: string }[]
    c.restoredDbSettings = Object.fromEntries(r3SettingsRows.map((r) => [r.key, r.value]))

    c.restoredPills = await pillCounts()
    c.restoredTitles = (await tileTitles()).sort()
    const restoredSmoke = (await sets()).data.find((x) => x.title === SET_TITLE)
    const restoredSmokeCards = restoredSmoke ? (await cards(restoredSmoke.id)).data : []
    c.restoredSmokeCards = restoredSmokeCards.map((x) => ({ term: x.term, definition: x.definition, starred: x.starred }))

    // Stage 12 restore verification: confirm restored Stats matches backed-up review_log and card_state
    await click('btn-stats')
    c.restoredStatsOpened = (await waitFor('stats')) && (await statsLoaded())
    c.restoredStatsReviews = Number((await js<string | null>(`${q('stats-reviews')}?.getAttribute('data-value') ?? null`)) ?? '-1')
    c.restoredStatsMastery = Number((await js<string | null>(`${q('stats-mastery')}?.getAttribute('data-value') ?? null`)) ?? '-1')
    const r3Db = getDb()
    c.restoredDbReviews = (r3Db.prepare('SELECT COUNT(*) AS n FROM review_log').get() as { n: number }).n
    c.restoredDbCardStates = (r3Db.prepare('SELECT COUNT(*) AS n FROM card_state').get() as { n: number }).n
    await click('btn-stats-back')
    await waitFor('home')
    await homeLoaded()

    // Verify starred === 1 and card image also render cleanly in SetEditor and Flashcards UI after clean restore
    await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.includes(${JSON.stringify(SET_TITLE)})).click()`)
    await waitFor('editor')
    await editorLoaded()
    c.restoredEditorThumbLoaded = await until(() =>
      js<boolean>(`(() => { const img = ${row(0, 'card-image-thumb')}; return !!img && img.complete && img.naturalWidth > 0 })()`)
    )
    await click('btn-study')
    await waitFor('flashcards')
    await flashcardsLoaded()
    c.restoredDefaultShufflePressed = await js<boolean>(`${q('btn-shuffle')}?.getAttribute('aria-pressed') === 'true'`)
    if (c.restoredDefaultShufflePressed) {
      await click('btn-shuffle')
      await until(() => js<boolean>(`${q('btn-shuffle')}?.getAttribute('aria-pressed') === 'false'`))
    }
    c.restoredStarPressed = await js<boolean>(`${q('btn-star')}?.getAttribute('aria-pressed') === 'true'`)
    await click('flashcard')
    await until(async () => (await js<string>(`${q('flashcard')}?.dataset.side`)) === 'back')
    c.restoredFlashcardImageLoaded = await until(() =>
      js<boolean>(`(() => { const img = ${q('flashcard-image')}; return !!img && img.complete && img.naturalWidth > 0 })()`)
    )

    // Verify pre-restore safety backup copy exists in <dataDir>/backups
    const backupsDir = join(app.getPath('userData'), 'backups')
    c.preRestoreBakCreated =
      existsSync(backupsDir) && readdirSync(backupsDir).some((f) => /^fateqviz\.db\.pre-restore\..+\.bak$/.test(f))

    return c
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
    await js('document.activeElement?.blur()')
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
    await click('confirm-cancel')
    await gone('dialog')

    // Stage 3 screenshots: 3 folders (including a long name), one selected, delete confirm, and editor folder select
    const f1 = (await js<{ ok: true; data: { id: number } }>(`window.fateqviz.db.createFolder('Английский язык')`)).data.id
    const f2 = (await js<{ ok: true; data: { id: number } }>(`window.fateqviz.db.createFolder('Органическая химия и биохимия: подготовка к весенней сессии')`)).data.id
    await js(`window.fateqviz.db.createFolder('История и география')`)
    const allSets = (await sets()).data
    for (const s of allSets) {
      if (s.title === 'Слова' || s.title.startsWith('Неправильные')) await js(`window.fateqviz.db.moveSet(${s.id}, ${f1})`)
      else if (s.title === 'Biology' || s.title.startsWith('Introduction')) await js(`window.fateqviz.db.moveSet(${s.id}, ${f2})`)
    }
    await reloaded()
    await homeLoaded()
    await until(async () => (await count('deck')) === 6)
    await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.startsWith('Неправильные')).click()`)
    await waitFor('editor')
    await editorLoaded()
    await until(async () => (await count('card-row')) === 5)
    await shot(dir, 'stage3-editor-folder.png')
    await click('btn-back')
    await homeLoaded()
    await js(`[...document.querySelectorAll('[data-testid="pill-folder"]')].find(b => b.textContent.startsWith('Английский')).click()`)
    await until(async () => (await count('deck')) === 2)
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage3-folders.png')
    await click('btn-delete-folder')
    await waitFor('dialog')
    await shot(dir, 'stage3-folder-confirm.png')
    await click('confirm-cancel')
    await gone('dialog')

    // Stage 4 screenshots: realistic 12-card set showing front and flipped back (with compact front-title header)
    const studyCards = [
      {
        term: 'Закон сохранения импульса',
        definition: 'Векторная сумма импульсов всех тел замкнутой системы остается постоянной.'
      },
      {
        term: 'Принцип суперпозиции электрических полей в классической электродинамике',
        definition:
          'Напряженность результирующего поля системы зарядов равна векторной сумме напряженностей полей, создаваемых каждым зарядом в отдельности.'
      },
      ...Array.from({ length: 10 }, (_, i) => ({
        term: `Билет ${i + 3}: физический термин`,
        definition: `Краткое определение к билету ${i + 3} для повторения перед экзаменом.`
      }))
    ]
    await js(
      `window.fateqviz.db.createSet(${JSON.stringify({
        title: 'Физика: подготовка к зачету',
        description: 'Основные законы механики и электростатики',
        cards: studyCards
      })})`
    )
    await reloaded()
    await homeLoaded()
    await click('pill-all')
    await until(async () => (await count('deck')) === 7)
    await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.startsWith('Физика')).click()`)
    await waitFor('editor')
    await editorLoaded()
    await click('btn-study')
    await waitFor('flashcards')
    await flashcardsLoaded()
    await click('btn-next')
    await until(async () => (await text('study-progress')) === '2 / 12')
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage4-flashcard-front.png')
    await click('btn-star')
    await until(() => js<boolean>(`${q('btn-star')}?.getAttribute('aria-pressed') === 'true'`))
    await click('flashcard')
    await until(async () => (await js<string>(`${q('flashcard')}?.dataset.side`)) === 'back')
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage4-flashcard-back.png')

    // Stage 5 screenshots: Learn MCQ, typed wrong feedback, and finish screen
    await click('btn-study-back')
    await waitFor('editor')
    await editorLoaded()
    await click('btn-learn')
    await waitFor('learn')
    await learnLoaded()
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage5-learn-mcq.png')

    const physicsMap = new Map(studyCards.map((c) => [c.term, c.definition]))
    for (let i = 0; i < 6; i++) {
      const prompt = (await text('learn-prompt')) ?? ''
      const expected = physicsMap.get(prompt) ?? ''
      await js(
        `[...document.querySelectorAll('[data-testid="learn-option"]')].find(b => b.querySelector('.learn__opt-text')?.textContent === ${JSON.stringify(expected)}).click()`
      )
      await waitFor('feedback-correct')
      await click('learn-continue')
      await gone('learn-feedback')
    }
    await waitFor('learn-input')
    await setValue(q('learn-input'), 'Сумма кинетической и потенциальной энергии замкнутой системы')
    await click('learn-submit')
    await waitFor('feedback-wrong')
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage5-learn-written-feedback.png')

    // Complete a 5-card set to capture the finish screen with realistic stats
    await click('btn-learn-back')
    await waitFor('editor')
    await editorLoaded()
    await click('btn-back')
    await homeLoaded()
    await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.startsWith('Неправильные')).click()`)
    await waitFor('editor')
    await editorLoaded()
    await click('btn-learn')
    await waitFor('learn')
    await learnLoaded()
    const verbsMap = new Map(Array.from({ length: 5 }, (_, i) => [`Term ${i + 1}`, `Definition ${i + 1}`]))
    // 1 intentional wrong on first MCQ, then complete all remaining MCQs and written prompts
    const firstVerbPrompt = (await text('learn-prompt')) ?? ''
    const firstVerbExpected = verbsMap.get(firstVerbPrompt) ?? ''
    await js(
      `[...document.querySelectorAll('[data-testid="learn-option"]')].find(b => b.querySelector('.learn__opt-text')?.textContent !== ${JSON.stringify(firstVerbExpected)}).click()`
    )
    await waitFor('feedback-wrong')
    await click('learn-continue')
    await gone('learn-feedback')
    for (let step = 0; step < 20 && !(await exists('learn-finish')); step++) {
      const prompt = (await text('learn-prompt')) ?? ''
      const expected = verbsMap.get(prompt) ?? ''
      if ((await count('learn-option')) > 0) {
        await js(
          `[...document.querySelectorAll('[data-testid="learn-option"]')].find(b => b.querySelector('.learn__opt-text')?.textContent === ${JSON.stringify(expected)}).click()`
        )
      } else {
        await setValue(q('learn-input'), expected)
        await click('learn-submit')
      }
      await waitFor('learn-feedback')
      await click('learn-continue')
      await until(async () => (await exists('learn-finish')) || !(await exists('learn-feedback')))
    }
    await waitFor('learn-finish')
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage5-learn-finish.png')

    // Stage 6 screenshots: Test config, active 10-question test, and graded results on the 12-card Physics set
    await click('btn-learn-done')
    await waitFor('editor')
    await editorLoaded()
    await click('btn-back')
    await homeLoaded()
    await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.startsWith('Физика')).click()`)
    await waitFor('editor')
    await editorLoaded()
    await click('btn-test')
    await waitFor('test')
    await testLoaded()
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage6-test-config.png')

    await click('btn-test-start')
    await waitFor('test-questions')
    // Fill all 10 items on the Physics set: make the first MCQ wrong so green check and red cross bars appear side by side
    await js(`(() => {
      const map = ${JSON.stringify(Object.fromEntries(physicsMap))}
      const cards = [...document.querySelectorAll('[data-testid="test-question"]')]
      let wrongMcqDone = false
      for (const card of cards) {
        const type = card.getAttribute('data-question-type')
        const prompt = card.querySelector('[data-testid="test-prompt"]')?.textContent ?? ''
        const expected = map[prompt] ?? ''
        if (type === 'mcq') {
          const opts = [...card.querySelectorAll('[data-testid="test-mcq-option"]')]
          if (!wrongMcqDone) {
            opts.find(b => b.getAttribute('data-choice') !== expected)?.click()
            wrongMcqDone = true
          } else {
            opts.find(b => b.getAttribute('data-choice') === expected)?.click()
          }
        } else if (type === 'truefalse') {
          const shown = card.querySelector('.test-tf-shown__text')?.textContent ?? ''
          const want = shown === expected ? 'test-tf-true' : 'test-tf-false'
          card.querySelector('[data-testid="' + want + '"]')?.click()
        } else if (type === 'written') {
          const inp = card.querySelector('[data-testid="test-written-input"]')
          if (inp) {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, expected)
            inp.dispatchEvent(new Event('input', { bubbles: true }))
          }
        } else if (type === 'matching') {
          for (const row of card.querySelectorAll('[data-testid="test-match-row"]')) {
            const term = row.querySelector('[data-testid="test-match-term"]')?.textContent ?? ''
            const sel = row.querySelector('[data-testid="test-match-select"]')
            if (sel) {
              Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, map[term] ?? '')
              sel.dispatchEvent(new Event('change', { bubbles: true }))
            }
          }
        }
      }
    })()`)
    await wait(50)
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage6-test-active.png')

    await click('btn-test-submit')
    await waitFor('test-results')
    await js(`(() => {
      const sc = document.querySelector('.test__scroll')
      const q1 = document.querySelector('[data-testid="test-question"]')
      if (sc && q1) sc.scrollTop = Math.max(0, q1.offsetTop - 165)
    })()`)
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage6-test-results.png')

    // Stage 7 screenshot: Import screen with CSV sample, quoted commas, rights notice, preview rows, and flagged bad lines
    await click('btn-test-done')
    await waitFor('editor')
    await editorLoaded()
    await click('btn-back')
    await homeLoaded()
    await click('btn-import')
    await waitFor('import')
    await importLoaded()
    await setValue(q('import-title'), 'Английская лексика (CSV)')
    await setValue(q('import-description'), 'Подготовка к контрольной работе')
    await setSelect(q('import-folder'), String(f1))
    await click('import-sep-comma')
    const importShotSample = [
      '"take off, depart","взлетать, отправляться"',
      '"look up","искать в словаре"',
      '"Say ""hello""","Сказать «привет»"',
      'Строка без разделителя',
      'carry on,продолжать начатое',
      '"break down, fail","сломаться, выйти из строя"',
      'только термин,',
      'give up,сдаваться'
    ].join('\n')
    await setValue(q('import-text'), importShotSample)
    await until(async () => (await count('import-preview-row')) === 6 && (await count('import-bad-item')) === 2)
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage7-import-preview.png')

    // Stage 14 screenshot: Anki plain-text export with metadata columns, HTML stripping, column selectors, and 1 flagged row
    const ankiShotSample = [
      '#separator:tab',
      '#html:true',
      '#notetype column:1',
      '#deck column:2',
      '#tags column:6',
      '#columns:Тип\tКолода\tВопрос\tОтвет\tПримечание\tТеги',
      'Базовая\tБиология\t<b>Митоз</b>\tДеление клетки<br>с сохранением <i>набора</i> хромосом\tГлава 3\tклетка',
      'Базовая\tБиология\t<b>Осмос</b>\tДиффузия растворителя<br>через полупроницаемую мембрану &amp; баланс\tГлава 4\tмембрана',
      'Базовая\tБиология\tРибосома\t\tГлава 5\tорганоид',
      'Базовая\tБиология\tАТФ\tУниверсальный источник энергии [sound:atp.mp3]\tГлава 6\tэнергия',
      'Базовая\tБиология\tХлоропласт\tОрганоид фотосинтеза\tГлава 7\tрастения'
    ].join('\n')
    await js(`(() => {
      const inp = ${q('import-file')}
      const dt = new DataTransfer()
      dt.items.add(new File([${JSON.stringify(ankiShotSample)}], 'anki-biologiya.txt', { type: 'text/plain' }))
      inp.files = dt.files
      inp.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
    await waitFor('import-anki-badge')
    await waitFor('import-anki-controls')
    await setValue(q('import-title'), 'Биология (Anki)')
    await setValue(q('import-description'), 'Экспорт Anki (HTML очищен)')
    await until(async () => (await count('import-preview-row')) === 4 && (await count('import-bad-item')) === 1)
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage14-import-anki.png')

    // Stage 8 screenshots: Backup dialog on HomePage and Export dialog on Physics set editor
    await click('btn-import-back')
    await waitFor('home')
    await homeLoaded()
    await click('btn-backup')
    await waitFor('dialog')
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage8-backup-dialog.png')
    await click('btn-backup-close')
    await gone('dialog')

    await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.startsWith('Физика')).click()`)
    await waitFor('editor')
    await editorLoaded()
    await click('btn-export-set')
    await waitFor('dialog')
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage8-export-dialog.png')
    await click('btn-export-close')
    await gone('dialog')

    // Stage 9 screenshots: revealed Review card with 4 rating buttons + interval previews, and Finish screen
    await click('btn-review-set')
    await waitFor('review')
    await reviewLoaded()
    await click('btn-review-reveal')
    await waitFor('review-answer')
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage9-review-rate.png')
    await click('btn-review-back')
    await waitFor('editor')
    await editorLoaded()
    await click('btn-back')
    await homeLoaded()

    // Review the 2-card set "Слова" to capture the Finish screen with rating stats and "Review more" button
    await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.startsWith('Слова')).click()`)
    await waitFor('editor')
    await editorLoaded()
    await click('btn-review-set')
    await waitFor('review')
    await reviewLoaded()
    await click('btn-review-reveal')
    await waitFor('review-answer')
    await click('btn-rate-3')
    await waitFor('btn-review-reveal')
    await click('btn-review-reveal')
    await waitFor('review-answer')
    await click('btn-rate-4')
    await waitFor('review-finish')
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage9-review-finish.png')

    // Stage 10 screenshots: Match finish screen on 2-card set "Слова" and active 12-tile Match board on Physics set
    await click('btn-review-done')
    await waitFor('editor')
    await editorLoaded()
    await click('btn-match')
    await waitFor('match')
    await matchLoaded()
    await wait(250)
    const shortCardIds = await js<string[]>(
      `[...new Set([...document.querySelectorAll('[data-testid="match-tile"]')].map(t => t.getAttribute('data-card-id')))]`
    )
    for (const cid of shortCardIds) {
      await js(`document.querySelector('[data-testid="match-tile"][data-card-id="${cid}"][data-kind="term"]')?.click()`)
      await wait(40)
      await js(`document.querySelector('[data-testid="match-tile"][data-card-id="${cid}"][data-kind="definition"]')?.click()`)
      await wait(50)
    }
    await waitFor('match-finish')
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage10-match-finish.png')

    await click('btn-match-done')
    await waitFor('editor')
    await editorLoaded()
    await click('btn-back')
    await homeLoaded()
    await js(`[...document.querySelectorAll('[data-testid="deck"]')].find(d => d.textContent.startsWith('Физика')).click()`)
    await waitFor('editor')
    await editorLoaded()
    await click('btn-match')
    await waitFor('match')
    await matchLoaded()
    await wait(200)
    await js(`(() => {
      const tiles = [...document.querySelectorAll('[data-testid="match-tile"]')]
      const ids = [...new Set(tiles.map(t => t.getAttribute('data-card-id')))]
      if (ids.length >= 2) {
        const firstId = ids[0]
        const secondId = ids[1]
        document.querySelector('[data-testid="match-tile"][data-card-id="' + firstId + '"][data-kind="term"]')?.click()
        setTimeout(() => {
          document.querySelector('[data-testid="match-tile"][data-card-id="' + firstId + '"][data-kind="definition"]')?.click()
          setTimeout(() => {
            document.querySelector('[data-testid="match-tile"][data-card-id="' + secondId + '"][data-kind="term"]')?.click()
          }, 40)
        }, 40)
      }
    })()`)
    await until(
      async () =>
        (await js<number>(`document.querySelectorAll('[data-testid="match-tile"][data-state="matched"]').length`)) === 2 &&
        (await js<number>(`document.querySelectorAll('[data-testid="match-tile"][data-state="selected"]').length`)) === 1
    )
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage10-match-board.png')

    // Stage 11 screenshots: editor with card image thumbnail + controls, and Flashcards back showing card image + TTS button
    await click('btn-match-back')
    await waitFor('editor')
    await editorLoaded()
    const shotPngPath = join(app.getPath('userData'), 'shot-impulse-diagram.png')
    writeFileSync(shotPngPath, makeOriginalDiagramPng(280, 150))
    setSmokeMediaDialogResolver(() => shotPngPath)
    await js(`${row(0, 'card-add-image')}.click()`)
    await until(() =>
      js<boolean>(`(() => { const img = ${row(0, 'card-image-thumb')}; return !!img && img.complete && img.naturalWidth > 0 })()`)
    )
    setSmokeMediaDialogResolver(null)
    await js(`(() => { const h = document.querySelector('.section-title'); if (h) h.scrollIntoView({ block: 'start' }) })()`)
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage11-editor-image.png')

    await click('btn-study')
    await waitFor('flashcards')
    await flashcardsLoaded()
    await click('flashcard')
    await until(async () => (await js<string>(`${q('flashcard')}?.dataset.side`)) === 'back')
    await until(() =>
      js<boolean>(`(() => { const img = ${q('flashcard-image')}; return !!img && img.complete && img.naturalWidth > 0 })()`)
    )
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage11-flashcard-image-tts.png')

    // Stage 12 screenshot: Stats page with realistic multi-day history, varied card states, mastery bars, and expanded card history
    await click('btn-study-back')
    await waitFor('editor')
    await editorLoaded()
    const shotDb = getDb()
    const physicsSet = (await sets()).data.find((x) => x.title.startsWith('Физика'))
    if (physicsSet) {
      const pCards = (await cards(physicsSet.id)).data
      const nowMs = Date.now()
      const dayMs = 86_400_000
      const upsertState = shotDb.prepare(
        `INSERT INTO card_state (card_id, due, stability, difficulty, reps, lapses, state, last_review)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(card_id) DO UPDATE SET due=excluded.due, stability=excluded.stability, difficulty=excluded.difficulty, reps=excluded.reps, lapses=excluded.lapses, state=excluded.state, last_review=excluded.last_review`
      )
      // 5 mastered (review), 3 learning, 2 relearning, 2 new on Physics set
      for (let i = 0; i < Math.min(5, pCards.length); i++) {
        upsertState.run(pCards[i].id, nowMs + (i + 3) * dayMs, 12, 4.5, 4, 0, 2, nowMs - dayMs)
      }
      for (let i = 5; i < Math.min(8, pCards.length); i++) {
        upsertState.run(pCards[i].id, nowMs + 600_000, 1.5, 5.5, 2, 0, 1, nowMs - 2 * dayMs)
      }
      for (let i = 8; i < Math.min(10, pCards.length); i++) {
        upsertState.run(pCards[i].id, nowMs + 300_000, 0.8, 7.2, 3, 2, 3, nowMs - dayMs)
      }
      // Spread realistic past study history across previous days
      const addLog = shotDb.prepare(
        'INSERT INTO review_log (card_id, mode, rating, correct, reviewed_at) VALUES (?, ?, ?, ?, ?)'
      )
      const dayActivity: [number, number, number][] = [
        [12, 6, 1],
        [10, 9, 2],
        [8, 5, 0],
        [6, 11, 3],
        [5, 7, 1],
        [3, 14, 2],
        [2, 8, 1],
        [1, 10, 2]
      ]
      for (const [daysAgo, okCount, badCount] of dayActivity) {
        const ts = nowMs - daysAgo * dayMs
        for (let k = 0; k < okCount; k++) {
          const cid = pCards[k % pCards.length].id
          addLog.run(cid, 'review', 3, 1, ts + k * 1000)
        }
        for (let k = 0; k < badCount; k++) {
          const cid = pCards[(k + 8) % pCards.length].id
          addLog.run(cid, 'learn', null, 0, ts + (okCount + k) * 1000)
        }
      }
    }
    await click('btn-set-stats')
    await waitFor('stats')
    await statsLoaded()
    await until(() =>
      js<boolean>(
        `${q('stats-card-history')}?.getAttribute('data-loaded') === 'true' && document.querySelectorAll('[data-testid="stats-card-row"]').length >= 4`
      )
    )
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage12-stats.png')

    // Stage 13 screenshots: Settings light, Settings dark, and Home dark
    await click('btn-stats-back')
    await waitFor('editor')
    await editorLoaded()
    await click('btn-back')
    await homeLoaded()
    await click('btn-settings')
    await waitFor('settings')
    await settingsLoaded()
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage13-settings-light.png')

    await click('settings-theme-dark')
    await until(() => js<boolean>(`document.documentElement.dataset.theme === 'dark'`))
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage13-settings-dark.png')

    await click('btn-settings-back')
    await waitFor('home')
    await homeLoaded()
    await js('document.activeElement?.blur()')
    await shot(dir, 'stage13-home-dark.png')

    void S
    return { dir, tiles: 7 }
  }

  wc.once('did-finish-load', async () => {
    const r: Record<string, unknown> = { phase }
    try {
      win.show()
      wc.focus()
      // Keep document.hasFocus() true via CDP so focus/blur/focusout events fire deterministically
      // even if Windows blocks foreground activation or another window takes focus during tests.
      wc.debugger.attach('1.3')
      await wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true })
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
      else if (phase === '3') r.scenario = await scenarioC(S, lang)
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

        // network: zero unexpected blocked requests during entire walkthrough; multi-vector probes must all be blocked
        r.blockedBeforeProbes = [...blocked]
        r.pageFetchRejected = await js(`fetch('https://example.com').then(() => false, () => true)`)
        r.pageImageBlocked = await js<boolean>(
          `new Promise((resolve) => { const img = new Image(); img.onload = () => resolve(false); img.onerror = () => resolve(true); img.src = 'https://example.com/pixel.png'; })`
        )
        const winCountBefore = BrowserWindow.getAllWindows().length
        const urlBefore = wc.getURL()
        const openResultIsNull = await js<boolean>(`window.open('https://example.com') === null`)
        await wait(60)
        r.windowOpenDenied =
          openResultIsNull &&
          BrowserWindow.getAllWindows().length === winCountBefore &&
          wc.getURL() === urlBefore
        await session.defaultSession.fetch('https://example.com/probe').catch(() => undefined)
        r.blocked = blocked
      }
    } catch (e) {
      r.crash = String(e)
    } finally {
      setSmokeDialogResolver(null)
      setSmokeMediaDialogResolver(null)
      if (wc.debugger.isAttached()) {
        await wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: false }).catch(() => undefined)
        wc.debugger.detach()
      }
    }
    console.log('SMOKE ' + JSON.stringify(r))
    clearTimeout(timer)
    closeDb() // app.exit() skips will-quit
    app.exit(r.crash ? 1 : 0)
  })
}
