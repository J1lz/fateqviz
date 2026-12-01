// Verifies the real packaged build in dist/: artifacts, legal files, unpacked SQLite, no ref image, and live Fateqviz.exe smoke phases.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const distDir = join(root, 'dist')
const unpackedDir = join(distDir, 'win-unpacked')
const exePath = join(unpackedDir, 'Fateqviz.exe')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const installerPath = join(distDir, `Fateqviz-Setup-${pkg.version}.exe`)

function assert(cond, msg) {
  if (!cond) throw new Error(`smoke:packaged FAIL: ${msg}`)
}

function walkFiles(dir, base = dir) {
  if (!existsSync(dir)) return []
  const results = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    const rel = full.slice(base.length + 1).replace(/\\/g, '/')
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, base))
    } else {
      results.push({ full, rel })
    }
  }
  return results
}

function listAsarEntries(asarPath) {
  const buf = readFileSync(asarPath)
  assert(buf.length >= 16, 'app.asar is too small')
  const headerLen = buf.readUInt32LE(12)
  assert(16 + headerLen <= buf.length, 'app.asar header length out of bounds')
  const headerJson = buf.subarray(16, 16 + headerLen).toString('utf8').replace(/\0+$/, '')
  const header = JSON.parse(headerJson)
  const entries = []
  function visit(node, prefix) {
    if (!node || typeof node !== 'object' || !node.files) return
    for (const [name, child] of Object.entries(node.files)) {
      const next = prefix ? `${prefix}/${name}` : name
      if (child && typeof child === 'object' && child.files) {
        visit(child, next)
      } else {
        entries.push(next)
      }
    }
  }
  visit(header, '')
  return entries
}

let activeChild = null
function killActiveChild() {
  if (activeChild && activeChild.exitCode === null && activeChild.pid) {
    spawnSync('taskkill', ['/PID', String(activeChild.pid), '/T', '/F'], { stdio: 'ignore' })
  }
}

for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) {
  process.on(sig, () => {
    killActiveChild()
    process.exit(1)
  })
}
process.on('exit', killActiveChild)

function runPhase(dataDir, phase) {
  return new Promise((resolve, reject) => {
    const env = {
      ...process.env,
      FATEQVIZ_SMOKE: '1',
      FATEQVIZ_DATA_DIR: dataDir,
      FATEQVIZ_SMOKE_PHASE: phase
    }
    delete env.ELECTRON_RUN_AS_NODE

    const child = spawn(exePath, [], { cwd: unpackedDir, env, stdio: ['ignore', 'pipe', 'pipe'] })
    activeChild = child
    let stdout = ''
    let stderr = ''
    let settled = false

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      killActiveChild()
      reject(new Error(`Phase ${phase} timed out after 120s\n${stdout.slice(-1000)}\n${stderr.slice(-1000)}`))
    }, 120000)

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8')
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8')
    })
    child.on('error', (err) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      activeChild = null
      reject(err)
    })
    child.on('exit', (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      activeChild = null
      if (code !== 0) {
        reject(new Error(`Fateqviz.exe phase ${phase} exited with ${code}\nstderr: ${stderr}\nstdout: ${stdout.slice(-1500)}`))
        return
      }
      const line = stdout.split(/\r?\n/).find((l) => l.startsWith('SMOKE '))
      if (!line) {
        reject(new Error(`Missing SMOKE line in phase ${phase}\nstdout: ${stdout.slice(-1500)}`))
        return
      }
      resolve(JSON.parse(line.slice(6)))
    })
  })
}

async function main() {
  assert(existsSync(exePath), `Missing ${exePath}`)
  assert(existsSync(installerPath), `Missing ${installerPath}`)
  const installerSize = statSync(installerPath).size
  assert(installerSize > 10 * 1024 * 1024, `Installer too small: ${installerSize} bytes`)

  for (const file of ['THIRD-PARTY-NOTICES.md', 'LICENSE.fateqviz.txt', 'LICENSE.electron.txt', 'LICENSES.chromium.html']) {
    assert(existsSync(join(unpackedDir, file)), `Missing legal file in win-unpacked: ${file}`)
  }

  const unpackedResDir = join(unpackedDir, 'resources', 'app.asar.unpacked')
  const unpackedFiles = walkFiles(unpackedResDir)
  const sqliteNode = unpackedFiles.find(
    (f) =>
      f.rel === 'node_modules/better-sqlite3/prebuilds/win32-x64.node' ||
      (f.rel.startsWith('node_modules/better-sqlite3/') && f.rel.endsWith('better_sqlite3.node'))
  )
  assert(Boolean(sqliteNode), `Missing unpacked Windows better-sqlite3 .node binary under ${unpackedResDir}`)

  const distUnpackedFiles = walkFiles(unpackedDir)
  const refHitsInDir = distUnpackedFiles.filter((f) => /ref-variant-a|icon-source/i.test(f.rel))
  assert(refHitsInDir.length === 0, `Forbidden asset found in win-unpacked: ${JSON.stringify(refHitsInDir)}`)
  const dbHitsInDir = distUnpackedFiles.filter((f) => /\.(?:db|sqlite|sqlite3)(?:-wal|-shm)?$/i.test(f.rel))
  assert(dbHitsInDir.length === 0, `Unexpected database file found in win-unpacked: ${JSON.stringify(dbHitsInDir)}`)

  const asarPath = join(unpackedDir, 'resources', 'app.asar')
  assert(existsSync(asarPath), `Missing ${asarPath}`)
  const asarEntries = listAsarEntries(asarPath)
  const forbiddenAsar = asarEntries.filter(
    (e) =>
      /ref-variant-a|icon-source/i.test(e) ||
      e.startsWith('docs/') ||
      e.startsWith('tests/') ||
      e.startsWith('scripts/') ||
      e === 'STEP_REPORT.md' ||
      e === 'AGENTS.md'
  )
  assert(forbiddenAsar.length === 0, `Forbidden entries inside app.asar: ${JSON.stringify(forbiddenAsar)}`)
  const dbHitsInAsar = asarEntries.filter((e) => /\.(?:db|sqlite|sqlite3)(?:-wal|-shm)?$/i.test(e))
  assert(dbHitsInAsar.length === 0, `Unexpected database file inside app.asar: ${JSON.stringify(dbHitsInAsar)}`)
  assert(asarEntries.includes('out/main/index.js'), 'Missing out/main/index.js in app.asar')
  assert(asarEntries.includes('out/renderer/index.html'), 'Missing out/renderer/index.html in app.asar')
  assert(
    asarEntries.some((e) => /^out\/main\/.*icon-256.*\.png$/i.test(e)),
    'Missing bundled main icon-256 PNG in app.asar'
  )
  assert(
    asarEntries.some((e) => /^out\/renderer\/.*icon-64.*\.png$/i.test(e)),
    'Missing bundled renderer icon-64 PNG in app.asar'
  )

  const dataDir = mkdtempSync(join(tmpdir(), 'fateqviz-packaged-smoke-'))
  try {
    const a = await runPhase(dataDir, '1')
    assert(a.crash === undefined, `Phase 1 crash: ${a.crash}`)
    assert(a.failedLoads === 0, `Phase 1 failedLoads: ${a.failedLoads}`)
    assert(a.logo === true, 'Phase 1 logo did not load')
    assert(a.userData === dataDir, `Phase 1 userData mismatch: ${a.userData}`)
    assert(Array.isArray(a.fonts) && a.fonts.length === 4 && a.fonts.every((f) => f.n > 0 && f.ok === true), 'Phase 1 bundled fonts check failed')
    assert(Array.isArray(a.blockedBeforeProbes) && a.blockedBeforeProbes.length === 0, `Phase 1 blockedBeforeProbes: ${JSON.stringify(a.blockedBeforeProbes)}`)
    assert(a.scenario?.emptyShown === true, 'Phase 1 did not start empty (0 sets) on a fresh clean data folder')
    assert(a.pageFetchRejected === true && a.pageImageBlocked === true && a.windowOpenDenied === true, 'Phase 1 offline probes failed')
    assert(JSON.stringify(a.scenario?.afterAdd) === '["T1","T2","T3","T4","T5"]', 'Phase 1 CRUD afterAdd failed')
    assert(a.scenario?.editStored === true && a.scenario?.afterDelete === true && a.scenario?.afterMoves === true, 'Phase 1 CRUD edit/delete/move failed')
    assert(a.scenario?.movedInDb === true && a.scenario?.importDbCardCount === 20, 'Phase 1 folder/import DB check failed')
    assert(a.scenario?.reviewLogCount === 5 && a.scenario?.matchDbCount === 1, 'Phase 1 review/match DB check failed')

    const b = await runPhase(dataDir, '2')
    assert(b.crash === undefined, `Phase 2 crash: ${b.crash}`)
    assert(b.failedLoads === 0, `Phase 2 failedLoads: ${b.failedLoads}`)
    assert(b.userData === dataDir, `Phase 2 userData mismatch: ${b.userData}`)
    assert(JSON.stringify(b.scenario?.terms) === '["T3 edited","T1","T5","T4"]', 'Phase 2 persisted terms mismatch')
    assert(JSON.stringify(b.scenario?.defs) === '["D3","D1","D5","D4"]', 'Phase 2 persisted defs mismatch')
    assert(b.scenario?.persistedThemeDark === true && b.scenario?.persistedLangRu === true, 'Phase 2 persisted settings failed')
    assert(b.scenario?.persistedDueCount === a.scenario?.reviewDueAfter, 'Phase 2 persisted due count mismatch')
    assert(b.scenario?.ankiPersisted === true && b.scenario?.importedPersisted === true, 'Phase 2 persisted imports failed')
    assert(b.scenario?.persistedMatchBestMs === a.scenario?.matchBestMsAfter, 'Phase 2 persisted match best time mismatch')
    assert(b.scenario?.setsLeft === 0, 'Phase 2 final delete failed')

    console.log(
      'smoke:packaged OK ' +
        JSON.stringify({
          installerBytes: installerSize,
          sqliteNode: sqliteNode.rel,
          asarEntryCount: asarEntries.length,
          dbFilesFound: dbHitsInDir.length + dbHitsInAsar.length,
          phase1EmptyStart: a.scenario?.emptyShown === true,
          phase1FailedLoads: a.failedLoads,
          phase2FailedLoads: b.failedLoads,
          fontsLoaded: a.fonts.length
        })
    )
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
}

main().catch((err) => {
  console.error(err.stack || err.message || String(err))
  process.exit(1)
})
