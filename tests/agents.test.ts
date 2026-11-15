import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Guards AGENTS.md (rules for AI agents) against going stale. Plain file checks, no Electron.
const text = existsSync('AGENTS.md') ? readFileSync('AGENTS.md', 'utf8') : ''
const scripts = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).scripts as Record<string, string>)

describe('AGENTS.md', () => {
  it('exists and is shorter than 120 lines', () => {
    expect(existsSync('AGENTS.md')).toBe(true)
    expect(text.split(/\r?\n/).length).toBeLessThan(120)
  })

  it('has no em dash', () => {
    expect(text.includes('\u2014')).toBe(false)
  })

  it('mentions the key rules and files', () => {
    for (const s of ['FATEQVIZ_DATA_DIR', 'STEP_REPORT.md', 'docs/PLAN.md', 'strings.ts', 'tokens.css']) {
      expect(text, s).toContain(s)
    }
    expect(text.toLowerCase()).toContain('never commit')
  })

  it('every npm command it mentions exists in package.json', () => {
    const named = [...text.matchAll(/npm run ([A-Za-z0-9:_.-]+)/g)].map((m) => m[1])
    expect(named.length).toBeGreaterThan(0)
    for (const n of named) expect(scripts, `npm run ${n}`).toContain(n)
    if (/npm test\b/.test(text)) expect(scripts).toContain('test')
  })

  it('mentions every developer script from package.json', () => {
    const named = new Set([...text.matchAll(/npm run ([A-Za-z0-9:_.-]+)/g)].map((m) => m[1]))
    if (/npm test\b/.test(text)) named.add('test')
    for (const s of ['dev', 'test', 'smoke:dev', 'notices', 'typecheck', 'screenshots']) {
      expect(scripts, s).toContain(s)
      expect([...named], s).toContain(s)
    }
  })

  it('every backticked src/, docs/, scripts/ or tests/ path exists', () => {
    const paths = [...text.matchAll(/`((?:src|docs|scripts|tests)\/[^`\s]*)`/g)].map((m) => m[1])
    expect(paths.length).toBeGreaterThan(0)
    const missing = paths.filter((p) => !p.includes('*') && !existsSync(p))
    expect(missing).toEqual([])
  })
})
