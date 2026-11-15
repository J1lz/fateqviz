// Real dev-mode check: runs `electron-vite dev` with FATEQVIZ_SMOKE=1 and asserts the SMOKE line.
// Not part of `npm test`. Run with `npm run smoke:dev`.
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const bin = fileURLToPath(new URL('../node_modules/electron-vite/bin/electron-vite.js', import.meta.url))
const env = { ...process.env, FATEQVIZ_SMOKE: '1' }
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
  ok(r.heading === r.appName, `h1 is ${JSON.stringify(r.heading)}, expected ${JSON.stringify(r.appName)}`)
  return bad
}

const onData = (d) => {
  out += d
  const line = out.split(/\r?\n/).find((l) => l.startsWith('SMOKE '))
  if (!line) return
  const r = JSON.parse(line.slice(6))
  const bad = check(r)
  finish(bad.length ? 1 : 0, bad.length ? 'smoke:dev FAIL:\n - ' + bad.join('\n - ') : 'smoke:dev OK ' + JSON.stringify({ rootChildren: r.rootChildren, fateqviz: r.fateqviz, failedLoads: r.failedLoads, heading: r.heading }))
}
child.stdout.on('data', onData)
child.stderr.on('data', (d) => (out += d))
