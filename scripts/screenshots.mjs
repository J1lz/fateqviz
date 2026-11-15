// Repeatable screenshots: seeds a temp DB, saves 1000x700 PNGs into docs/design/screens/. Run: npm run screenshots
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const bin = fileURLToPath(new URL('../node_modules/electron-vite/bin/electron-vite.js', import.meta.url))
const build = spawnSync(process.execPath, [bin, 'build'], { cwd: root, stdio: 'inherit' })
if (build.status !== 0) process.exit(1)

const dataDir = mkdtempSync(join(tmpdir(), 'fateqviz-shots-'))
const env = { ...process.env, FATEQVIZ_SMOKE: '1', FATEQVIZ_SMOKE_PHASE: 'shots', FATEQVIZ_DATA_DIR: dataDir, FATEQVIZ_SHOTS_DIR: join(root, 'docs', 'design', 'screens') }
delete env.ELECTRON_RUN_AS_NODE
const electron = createRequire(import.meta.url)('electron')
const r = spawnSync(electron, ['.'], { cwd: root, env, encoding: 'utf8', timeout: 100000 })
rmSync(dataDir, { recursive: true, force: true })
const line = r.stdout.split(/\r?\n/).find((l) => l.startsWith('SMOKE '))
console.log(line ?? r.stderr)
process.exit(r.status === 0 ? 0 : 1)
