import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const read = (p: string) => readFileSync(p, 'utf8')

function walk(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

describe('design reference', () => {
  it('is in docs/design and not left in the root', () => {
    expect(existsSync('docs/design/ref-variant-a.jpg')).toBe(true)
    expect(readdirSync('.').filter((n) => n.startsWith('Gemini_Generated_Image'))).toEqual([])
  })
  it('README names the panels and the never-embed rule', () => {
    const t = read('docs/design/README.md')
    expect(t).toMatch(/Left panel/)
    expect(t).toMatch(/Middle panel/)
    expect(t).toMatch(/Right panel/)
    expect(t).toMatch(/never embedded/)
  })
  it('PLAN has the 4a row and task line, CHECKLIST has the block', () => {
    const plan = read('docs/PLAN.md')
    expect(plan).toMatch(/^\| 4a /m)
    expect(plan).toMatch(/^- \*\*4a:\*\*/m)
    expect(read('docs/CHECKLIST.md')).toMatch(/^## Stage 4a: Card look and animations/m)
  })
  it('the image is never referenced from src or out', () => {
    const hits = [...walk('src'), ...walk('out')].filter((f) => {
      const t = readFileSync(f).toString('latin1')
      return t.includes('docs/design') || t.includes('ref-variant-a')
    })
    expect(hits).toEqual([])
  })
  it('PLAN and CHECKLIST contain no em dash', () => {
    for (const f of ['docs/PLAN.md', 'docs/CHECKLIST.md']) expect(read(f)).not.toContain('\u2014')
  })
})
