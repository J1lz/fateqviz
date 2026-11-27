// Real dev-mode check: runs `electron-vite dev` with FATEQVIZ_SMOKE=1 and asserts the SMOKE line.
// Not part of `npm test`. Run with `npm run smoke:dev`.
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const bin = fileURLToPath(new URL('../node_modules/electron-vite/bin/electron-vite.js', import.meta.url))
// Temp data folder: dev runs never touch the real %APPDATA%\Fateqviz.
const dataDir = mkdtempSync(join(tmpdir(), 'fateqviz-dev-'))
const env = { ...process.env, FATEQVIZ_SMOKE: '1', FATEQVIZ_DATA_DIR: dataDir }
delete env.ELECTRON_RUN_AS_NODE

const child = spawn(process.execPath, [bin, 'dev'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] })
let out = ''
let done = false

function killTree() {
  if (child.exitCode === null) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
}
function finish(code, msg) {
  if (done) return
  done = true
  clearTimeout(timer)
  killTree()
  try {
    rmSync(dataDir, { recursive: true, force: true })
  } catch {}
  console[code ? 'error' : 'log'](msg)
  process.exit(code)
}

const timer = setTimeout(() => finish(1, 'smoke:dev FAIL: no SMOKE line within 60 s\n' + out.slice(-2000)), 60000)
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sig, () => finish(1, 'smoke:dev interrupted'))
process.on('exit', killTree)
process.on('uncaughtException', (e) => finish(1, 'smoke:dev FAIL: ' + e.message))
child.on('exit', (c) => finish(1, `smoke:dev FAIL: electron-vite exited (${c}) before the SMOKE line\n` + out.slice(-2000)))

function check(r) {
  const bad = []
  const ok = (cond, what) => cond || bad.push(what)
  ok(r.rootChildren > 0, `#root has no children (${r.rootChildren})`)
  ok(Array.isArray(r.testids) && r.testids.length === 3 && r.testids.every(Boolean), `title bar buttons missing (${JSON.stringify(r.testids)})`)
  ok(r.titlebar === true, 'title bar missing')
  ok(r.fateqviz === 'object', `window.fateqviz is ${r.fateqviz}`)
  ok(r.logo === true, 'title bar logo did not load')
  ok(r.failedLoads === 0, `did-fail-load happened ${r.failedLoads} time(s)`)
  ok(r.crash === undefined, `smoke crashed: ${r.crash}`)
  ok(r.title === r.appName, `window title is ${JSON.stringify(r.title)}`)
  ok(r.titlebarText?.includes(r.appName), `title bar text is ${JSON.stringify(r.titlebarText)}`)
  ok(r.heading === r.expectedHeading, `h1 is ${JSON.stringify(r.heading)}, expected ${JSON.stringify(r.expectedHeading)}`)
  ok(r.userData === dataDir, `userData is ${r.userData}, expected the temp folder`)
  ok(JSON.stringify(r.scenario?.tile) === JSON.stringify(r.scenario?.expectedTile), `tile ${JSON.stringify(r.scenario?.tile)}`)
  ok(JSON.stringify(r.scenario?.afterMoves) === 'true', 'card scenario (add/edit/delete/move) failed')
  ok(r.scenario?.renamedHeading === true, 'folder scenario (create/move/rename) failed')
  return bad
}

const onData = (d) => {
  out += d
  const line = out.split(/\r?\n/).find((l) => l.startsWith('SMOKE '))
  if (!line) return
  const r = JSON.parse(line.slice(6))
  const bad = check(r)
  finish(bad.length ? 1 : 0, bad.length ? 'smoke:dev FAIL:\n - ' + bad.join('\n - ') : 'smoke:dev OK ' + JSON.stringify({ rootChildren: r.rootChildren, fateqviz: r.fateqviz, failedLoads: r.failedLoads, heading: r.heading, tile: r.scenario?.tile }))
}
child.stdout.on('data', onData)
child.stderr.on('data', (d) => (out += d))
