import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { expect, it } from 'vitest'
import { APP_NAME } from '../src/shared/appName'
import { STRINGS } from '../src/renderer/strings'

// Needs a prior `electron-vite build` (npm test does it). Real Electron, real window.
// Always with FATEQVIZ_DATA_DIR in a temp folder: the real %APPDATA% folder is never touched.
function launch(dataDir: string, create: boolean) {
  const electronPath = createRequire(import.meta.url)('electron') as unknown as string
  const env: NodeJS.ProcessEnv = { ...process.env, FATEQVIZ_SMOKE: '1', FATEQVIZ_DATA_DIR: dataDir }
  if (create) env.FATEQVIZ_SMOKE_CREATE = '1'
  else delete env.FATEQVIZ_SMOKE_CREATE
  delete env.ELECTRON_RUN_AS_NODE
  const r = spawnSync(electronPath, ['.'], { env, encoding: 'utf8', timeout: 60000 })
  expect(r.status).toBe(0)
  const line = r.stdout.split(/\r?\n/).find((l) => l.startsWith('SMOKE '))
  expect(line).toBeDefined()
  return JSON.parse(line!.slice(6))
}

// The window follows the OS language, so accept either locale's text.
const row = (n: number) => expect.toBeOneOf(Object.values(STRINGS).map((l) => ({ title: `${l.testSetName} ${n}`, count: `3 ${l.cardsWord}` })))

it('launches Electron: frameless window, title bar, fonts, window buttons, network blocked, db persists', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'fateqviz-smoke-'))
  const res = launch(dataDir, true)

  expect(res.title).toBe(APP_NAME)
  expect(res.heading).toBe(APP_NAME)
  expect(res.logo).toBe(true)
  expect(res.frameless).toBe(true)
  expect(res.testids).toEqual([true, true, true])
  expect(res.regions.bar).toBe('drag')
  expect(res.regions.buttons).toEqual(['no-drag', 'no-drag', 'no-drag'])
  expect(res.noPageScroll).toBe(true)

  expect(res.fonts).toHaveLength(4)
  for (const f of res.fonts) {
    expect(f.n, f.f).toBeGreaterThan(0)
    expect(f.ok, f.f).toBe(true)
  }

  expect(res.buttons).toEqual({ max1: true, icon1: true, max2: true, icon2: true, min: true })

  expect(res.pageFetchRejected).toBe(true)
  // Only the main-process probe may appear; the page itself made no blocked request.
  expect(res.blocked).toEqual(['https://example.com/probe'])

  // database, launch 1: the panel button created a set through the real IPC path
  expect(res.panelLoaded).toBe(true)
  expect(res.db.userData).toBe(dataDir)
  expect(res.db.rows).toHaveLength(1)
  expect(res.db.rows[0]).toEqual(row(1))

  // launch 2 (new process, same folder): the set is still there, nothing new is created
  const again = launch(dataDir, false)
  expect(again.db.rows).toEqual(res.db.rows)
  rmSync(dataDir, { recursive: true, force: true })
}, 180000)
