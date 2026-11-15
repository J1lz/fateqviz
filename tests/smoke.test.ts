import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { expect, it } from 'vitest'
import { APP_NAME } from '../src/shared/appName'

// Needs a prior `electron-vite build` (npm test does it). Real Electron, real window.
// Always with FATEQVIZ_DATA_DIR in a temp folder: the real %APPDATA% folder is never touched.
function launch(dataDir: string, phase: string) {
  const electronPath = createRequire(import.meta.url)('electron') as unknown as string
  const env: NodeJS.ProcessEnv = { ...process.env, FATEQVIZ_SMOKE: '1', FATEQVIZ_DATA_DIR: dataDir, FATEQVIZ_SMOKE_PHASE: phase }
  delete env.ELECTRON_RUN_AS_NODE
  const r = spawnSync(electronPath, ['.'], { env, encoding: 'utf8', timeout: 100000 })
  expect(r.status, r.stderr).toBe(0)
  const line = r.stdout.split(/\r?\n/).find((l) => l.startsWith('SMOKE '))
  expect(line).toBeDefined()
  return JSON.parse(line!.slice(6))
}

const dialogOk = (d: { role: string; modal: string; label: string }, title: string) => {
  expect(d.role).toBe('dialog')
  expect(d.modal).toBe('true')
  expect(d.label).toBe(title)
}

it('launch 1: window, fonts, network, then create a set, add/edit/delete/move cards; launch 2: persistence and delete', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'fateqviz-smoke-'))
  const a = launch(dataDir, '1')

  // window and shell: app name in the window title and title bar, localized home heading
  expect(a.crash).toBeUndefined()
  expect(a.title).toBe(APP_NAME)
  expect(a.titlebarText).toContain(APP_NAME)
  expect(a.heading).toBe(a.expectedHeading)
  expect(a.logo).toBe(true)
  expect(a.frameless).toBe(true)
  expect(a.testids).toEqual([true, true, true])
  expect(a.regions.bar).toBe('drag')
  expect(a.regions.buttons).toEqual(['no-drag', 'no-drag', 'no-drag'])
  expect(a.noPageScroll).toBe(true)
  expect(a.userData).toBe(dataDir)
  expect(a.fonts).toHaveLength(4)
  for (const f of a.fonts) {
    expect(f.n, f.f).toBeGreaterThan(0)
    expect(f.ok, f.f).toBe(true)
  }
  expect(a.buttons).toEqual({ max1: true, icon1: true, max2: true, icon2: true, min: true })
  expect(a.pageFetchRejected).toBe(true)
  // Only the main-process probe may appear; the page itself made no blocked request.
  expect(a.blocked).toEqual(['https://example.com/probe'])

  // scenario A
  const s = a.scenario
  expect(s.emptyShown).toBe(true)
  expect(s.homeTabs).toContain('btn-new-set')
  expect(s.homeTabs).toContain('btn-empty-new')
  expect(s.dialogOpened).toBe(true)
  dialogOk(s.dialogAttrs, s.dialogAttrs.label)
  expect(s.focusInDialog).toBe(true)
  expect(s.focusTrapped).toBe(true)
  expect(s.escapeClosed).toBe(true)
  expect(s.focusReturned).toBe(true)
  expect(s.emptyTitleError).toBe(true)
  expect(s.emptyTitleErrorIcon).toBe(true)
  expect(s.editorOpened).toBe(true)
  expect(s.editorHeading).toBe('Smoke set')
  expect(s.afterAdd).toEqual(['T1', 'T2', 'T3', 'T4', 'T5'])
  expect(s.addRefocused).toBe(true)
  expect(s.addCleared).toBe(true)
  expect(s.addEmptyError).toBe(true)
  expect(s.namesOk).toBe(true)
  expect(s.upDisabledFirst).toBe(true)
  expect(s.downDisabledLast).toBe(true)
  for (const id of ['btn-delete-set', 'set-title-input', 'set-desc-input', 'card-term', 'card-delete', 'add-term', 'add-submit']) expect(s.editorTabs, id).toContain(id)
  expect(s.editStored).toBe(true)
  expect(s.emptyCardError).toBe(true)
  expect(s.emptyCardRestored).toBe(true)
  expect(s.afterDelete).toBe(true)
  expect(s.afterMoves).toBe(true)
  expect(s.tile).toEqual(s.expectedTile)

  // launch 2: new process, same folder
  const b = launch(dataDir, '2')
  const n = b.scenario
  expect(b.crash).toBeUndefined()
  expect(n.tile).toEqual(n.expectedTile)
  expect(n.homeTabs).toContain('deck')
  expect(n.homeTabs).toContain('btn-new-set')
  expect(n.editorOpened).toBe(true)
  expect(n.terms).toEqual(['T3 edited', 'T1', 'T5', 'T4'])
  expect(n.defs).toEqual(['D3', 'D1', 'D5', 'D4'])
  expect(n.confirmOpened).toBe(true)
  dialogOk(n.confirmAttrs, n.confirmAttrs.label)
  expect(n.confirmBody).toBe(n.expectedBody)
  expect(n.cancelClosed).toBe(true)
  expect(n.focusReturned).toBe(true)
  expect(n.stillThere).toBe(true)
  expect(n.escapeClosed).toBe(true)
  expect(n.emptyAfterDelete).toBe(true)
  expect(n.setsLeft).toBe(0)
  rmSync(dataDir, { recursive: true, force: true })
}, 240000)
