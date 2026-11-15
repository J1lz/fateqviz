import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { expect, it } from 'vitest'
import { APP_NAME } from '../src/shared/appName'

// Needs a prior `electron-vite build` (npm test does it). Real Electron, real window.
it('launches Electron: frameless window, title bar, fonts, window buttons, network blocked', () => {
  const electronPath = createRequire(import.meta.url)('electron') as unknown as string
  const env: NodeJS.ProcessEnv = { ...process.env, FATEQVIZ_SMOKE: '1' }
  delete env.ELECTRON_RUN_AS_NODE
  const r = spawnSync(electronPath, ['.'], { env, encoding: 'utf8', timeout: 60000 })
  expect(r.status).toBe(0)
  const line = r.stdout.split(/\r?\n/).find((l) => l.startsWith('SMOKE '))
  expect(line).toBeDefined()
  const res = JSON.parse(line!.slice(6))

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
}, 90000)
