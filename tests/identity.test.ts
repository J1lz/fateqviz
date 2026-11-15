import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { APP_NAME } from '../src/shared/appName'

const read = (p: string) => readFileSync(p, 'utf8')
const walk = (p: string): string[] =>
  statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => walk(join(p, f))) : [p]

describe('identity', () => {
  it('app name and package name', () => {
    expect(APP_NAME).toBe('Fateqviz')
    const pkg = JSON.parse(read('package.json'))
    expect(pkg.name).toBe('fateqviz')
    expect(pkg.productName).toBe('Fateqviz')
  })

  it('old working name is gone from sources, tests, scripts, docs and configs', () => {
    const old = 'card' + 'forge'
    const files = ['src', 'tests', 'scripts', 'docs'].flatMap(walk).concat(['README.md', 'package.json', 'electron.vite.config.ts'])
    const hits = files.filter((f) => read(f).toLowerCase().includes(old))
    expect(hits).toEqual([])
  })

  it('logo is a safe, text-free, self-contained SVG', () => {
    expect(existsSync('assets/logo.svg')).toBe(true)
    const svg = read('assets/logo.svg')
    expect(svg).toMatch(/^<svg[\s>]/)
    expect(svg.trim().endsWith('</svg>')).toBe(true)
    expect(svg).toMatch(/viewBox="0 0 64 64"/)
    expect(svg).not.toMatch(/<script|<text|<filter|<image|<use|<style|<foreignObject/i)
    expect(svg).not.toMatch(/href\s*=|url\(|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i)
    expect(svg).not.toMatch(/Gradient/i)
    // well-formed: every opened tag is closed or self-closed
    const stack: string[] = []
    for (const m of svg.matchAll(/<(\/?)([a-zA-Z]+)[^>]*?(\/?)>/g)) {
      if (m[3]) continue
      if (m[1]) expect(stack.pop()).toBe(m[2])
      else stack.push(m[2])
    }
    expect(stack).toEqual([])
  })

  it('NAME-CHECK.md lists every source and spelling, and the disclaimer', () => {
    const doc = read('docs/NAME-CHECK.md')
    for (const s of ['USPTO', 'TMview', 'WIPO', 'FIPS', 'Microsoft Store', 'Google Play', 'Apple App Store', 'GitHub', 'npm', 'fateqviz.com', 'fateqviz.app', 'Fatequiz', 'Fate Quiz', 'Fateqwiz']) {
      expect(doc, s).toContain(s)
    }
    expect(doc).toContain('This is a risk reduction step, not legal advice.')
    expect(doc).not.toMatch(/\b(is free|is clear|no conflicts)\b/i)
    for (const row of doc.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| Source') && !l.startsWith('| Spelling') && !/^\|[\s|-]+$/.test(l))) {
      expect(row, row).toMatch(/searched by agent on 2026-11-15, result: |NOT CHECKED/)
    }
  })

  it('LICENSE names the copyright holder and has no placeholder', () => {
    const lic = read('LICENSE')
    expect(lic).toContain('Copyright (c) 2026 Evgeny Bolohovtsev')
    expect(lic).not.toMatch(/<COPYRIGHT|YOUR NAME|\[(name|year|fullname)\]/i)
  })

  it('THIRD-PARTY-NOTICES.md covers bundled packages', () => {
    const n = read('THIRD-PARTY-NOTICES.md')
    for (const s of ['react', 'react-dom', 'scheduler', 'better-sqlite3', 'node-addon-api', '@fontsource/literata', '@fontsource/underdog', '@fontsource/yeseva-one']) expect(n, s).toContain(s)
    expect(n).not.toContain('\r')
  })
})
