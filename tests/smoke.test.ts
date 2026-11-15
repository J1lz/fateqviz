import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { expect, it } from 'vitest'

// Needs a prior `electron-vite build` (npm test does it).
it('launches Electron: title is CardForge and no network request is made', () => {
  const electronPath = createRequire(import.meta.url)('electron') as unknown as string
  const env: NodeJS.ProcessEnv = { ...process.env, CARDFORGE_SMOKE: '1' }
  delete env.ELECTRON_RUN_AS_NODE
  const r = spawnSync(electronPath, ['.'], { env, encoding: 'utf8', timeout: 45000 })
  expect(r.status).toBe(0)
  const line = r.stdout.split(/\r?\n/).find((l) => l.startsWith('SMOKE '))
  expect(line).toBeDefined()
  const res = JSON.parse(line!.slice(6))
  expect(res.title).toBe('CardForge')
  expect(res.heading).toBe('CardForge')
  expect(res.blocked).toEqual([])
}, 60000)
