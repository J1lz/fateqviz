import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { STRINGS, pickStrings } from '../src/renderer/strings'

const root = resolve(__dirname, '..')
const tokens = readFileSync(resolve(root, 'src/renderer/styles/tokens.css'), 'utf8')

function extractRuleBlock(css: string, selector: string): string {
  const idx = css.indexOf(selector)
  if (idx < 0) throw new Error('missing CSS block ' + selector)
  const open = css.indexOf('{', idx)
  let depth = 1
  let i = open + 1
  while (i < css.length && depth > 0) {
    if (css[i] === '{') depth++
    else if (css[i] === '}') depth--
    i++
  }
  return css.slice(open + 1, i - 1)
}

const lightBlock = extractRuleBlock(tokens, ':root {')
const darkBlock = extractRuleBlock(tokens, ":root[data-theme='dark']")

const hexIn = (block: string, name: string) => {
  const m = block.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`))
  if (!m) throw new Error('missing token ' + name)
  return m[1]
}
const lum = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrastIn = (block: string, a: string, b: string) => {
  const [hi, lo] = [lum(hexIn(block, a)), lum(hexIn(block, b))].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function extractKeyframeBlocks(css: string): { name: string; body: string }[] {
  const blocks: { name: string; body: string }[] = []
  const re = /@keyframes\s+([a-zA-Z0-9_-]+)\s*\{/g
  let m: RegExpExecArray | null
  while ((m = re.exec(css)) !== null) {
    let depth = 1
    let i = re.lastIndex
    while (i < css.length && depth > 0) {
      if (css[i] === '{') depth++
      else if (css[i] === '}') depth--
      i++
    }
    blocks.push({ name: m[1], body: css.slice(re.lastIndex, i - 1) })
    re.lastIndex = i
  }
  return blocks
}

describe('strings and locales', () => {
  const enRaw = readFileSync(resolve(root, 'src/renderer/locales/en.json'), 'utf8')
  const ruRaw = readFileSync(resolve(root, 'src/renderer/locales/ru.json'), 'utf8')
  const enJson = JSON.parse(enRaw) as Record<string, string>
  const ruJson = JSON.parse(ruRaw) as Record<string, string>

  it('EN and RU JSON locales have identical keys', () => {
    expect(Object.keys(ruJson).sort()).toEqual(Object.keys(enJson).sort())
    expect(Object.keys(STRINGS.ru).sort()).toEqual(Object.keys(STRINGS.en).sort())
  })

  it('every locale value is a non-empty string with zero em dashes and zero forbidden brand names', () => {
    const forbidden = 'quiz' + 'let'
    for (const [label, obj] of [['en.json', enJson], ['ru.json', ruJson]] as const) {
      for (const [key, val] of Object.entries(obj)) {
        expect(typeof val, `${label}:${key}`).toBe('string')
        expect(val.trim().length, `${label}:${key}`).toBeGreaterThan(0)
        expect(val, `${label}:${key} em dash`).not.toContain('\u2014')
        expect(val.toLowerCase(), `${label}:${key} brand`).not.toContain(forbidden)
      }
    }
  })

  it('ru* picks RU, everything else EN', () => {
    expect(pickStrings('ru-RU')).toBe(STRINGS.ru)
    expect(pickStrings('de')).toBe(STRINGS.en)
  })
})

describe('tokens.css contrast (WCAG, min 4.5)', () => {
  const pairs: [string, string][] = [
    ['ink', 'paper'], ['ink-soft', 'paper'], ['accent', 'paper'], ['success', 'paper'], ['error', 'paper'],
    ['paper', 'accent'], ['paper', 'success'], ['paper', 'error'], ['ink', 'gold'], ['ink', 'bg']
  ]
  it.each(pairs)('light theme: %s on %s', (fg, bg) => {
    expect(contrastIn(lightBlock, fg, bg)).toBeGreaterThanOrEqual(4.5)
  })
  it.each(pairs)('dark theme: %s on %s', (fg, bg) => {
    expect(contrastIn(darkBlock, fg, bg)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('docs/PLAN.md visual style (drift guard)', () => {
  const plan = readFileSync(resolve(root, 'docs/PLAN.md'), 'utf8')
  const start = plan.indexOf('**Visual style')
  const section = start < 0 ? '' : plan.slice(start).split(/\n## /)[0]
  it('has a Visual style section', () => {
    expect(section).not.toBe('')
  })
  it('every listed hex color matches the same-named light token', () => {
    const listed = [...section.matchAll(/--color-([a-z-]+)\s+(#[0-9a-fA-F]{6})/g)]
    expect(listed.length).toBe(8)
    for (const [, name, h] of listed) expect(h.toLowerCase(), name).toBe(hexIn(lightBlock, name).toLowerCase())
  })
  it('every --dur-* token is zeroed under prefers-reduced-motion and [data-reduced-motion=true]', () => {
    const mediaBlock = extractRuleBlock(tokens, '@media (prefers-reduced-motion: reduce)')
    const attrBlock = extractRuleBlock(tokens, ":root[data-reduced-motion='true']")
    const all = [...lightBlock.matchAll(/--(dur-[a-z-]+):/g)].map((m) => m[1])
    expect(all.length).toBeGreaterThan(0)
    for (const d of new Set(all)) {
      expect(mediaBlock, `media ${d}`).toMatch(new RegExp(`--${d}:\\s*0ms`))
      expect(attrBlock, `attr ${d}`).toMatch(new RegExp(`--${d}:\\s*0ms`))
    }
  })
})

describe('fonts', () => {
  const main = readFileSync(resolve(root, 'src/renderer/main.tsx'), 'utf8')
  const imports = [...main.matchAll(/import '(@fontsource\/[^']+\.css)'/g)].map((m) => m[1])
  it('imports latin and cyrillic for each family', () => {
    for (const fam of ['yeseva-one', 'underdog', 'literata'])
      for (const s of ['latin', 'cyrillic']) expect(imports.some((i) => i.includes(`/${fam}/${s}-`))).toBe(true)
  })
  it('every imported css exists and every url() inside resolves to a file', () => {
    expect(imports.length).toBeGreaterThan(0)
    for (const i of imports) {
      const css = resolve(root, 'node_modules', i)
      expect(existsSync(css), i).toBe(true)
      const woff2 = [...readFileSync(css, 'utf8').matchAll(/url\(([^)]+\.woff2)\)/g)]
      expect(woff2.length, i).toBeGreaterThan(0)
      for (const u of woff2) expect(existsSync(resolve(dirname(css), u[1])), u[1]).toBe(true)
    }
  })
  it('each font package ships its OFL text', () => {
    for (const fam of ['yeseva-one', 'underdog', 'literata']) {
      const dir = resolve(root, 'node_modules/@fontsource', fam)
      const lic = readdirSync(dir).find((f) => /^LICENSE/i.test(f))
      expect(lic, fam).toBeDefined()
      expect(readFileSync(resolve(dir, lic!), 'utf8')).toMatch(/SIL OPEN FONT LICENSE/i)
    }
  })
})

describe('CSS tokens and Stage 4a motion guards', () => {
  const files = [
    'src/renderer/components/TitleBar.css',
    'src/renderer/styles/global.css',
    'src/renderer/styles/motion.css',
    'src/renderer/features/sets/sets.css',
    'src/renderer/features/settings/settings.css',
    'src/renderer/features/study/flashcards.css',
    'src/renderer/features/study/learn.css',
    'src/renderer/features/study/test.css',
    'src/renderer/features/study/review.css',
    'src/renderer/features/study/match.css',
    'src/renderer/features/stats/stats.css',
    'src/renderer/features/import/import.css',
    'src/renderer/features/import/exportBackup.css'
  ]

  it('covers every CSS file in src/renderer (except tokens.css)', () => {
    const walkCss = (dir: string): string[] =>
      readdirSync(dir).flatMap((entry) => {
        const full = join(dir, entry)
        return statSync(full).isDirectory() ? walkCss(full) : full.endsWith('.css') ? [full] : []
      })
    const actual = walkCss(resolve(root, 'src/renderer'))
      .map((p) => p.slice(root.length + 1).replace(/\\/g, '/'))
      .filter((rel) => rel !== 'src/renderer/styles/tokens.css')
      .sort()
    expect(actual).toEqual([...files].sort())
  })

  it.each(files)('%s has no raw hex colors', (rel) => {
    const css = readFileSync(resolve(root, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  })

  it.each(files)('%s animates/transitions only transform and opacity using --dur-* tokens', (rel) => {
    const css = readFileSync(resolve(root, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

    for (const m of css.matchAll(/\btransition-property\s*:\s*([^;{}]+);/g)) {
      for (const part of m[1].split(',').map((s) => s.trim())) {
        expect(['transform', 'opacity', 'none'], `${rel} transition-property: ${part}`).toContain(part)
      }
    }

    for (const m of css.matchAll(/\btransition\s*:\s*([^;{}]+);/g)) {
      const val = m[1].trim()
      if (val === 'none') continue
      for (const item of val.split(',').map((s) => s.trim())) {
        const prop = item.split(/\s+/)[0]
        expect(['transform', 'opacity'], `${rel} transition prop: ${item}`).toContain(prop)
        expect(item, `${rel} transition duration token: ${item}`).toMatch(/var\(--dur-/)
      }
    }

    for (const m of css.matchAll(/\b(?:transition|animation)(?:-(?:duration|delay))?\s*:\s*([^;{}]+);/g)) {
      const val = m[1].trim()
      expect(val, `${rel} hardcoded duration in: ${m[0]}`).not.toMatch(/\b\d+(?:\.\d+)?m?s\b/)
    }

    for (const m of css.matchAll(/\b(?:animation|animation-duration|transition-duration)\s*:\s*([^;{}]+);/g)) {
      const val = m[1].trim()
      if (val === 'none') continue
      expect(val, `${rel} duration must reference var(--dur-*): ${m[0]}`).toMatch(/var\(--dur-/)
    }

    for (const kf of extractKeyframeBlocks(css)) {
      for (const stop of kf.body.matchAll(/\{([^}]*)\}/g)) {
        for (const decl of stop[1].split(';').map((s) => s.trim()).filter(Boolean)) {
          const prop = decl.split(':')[0].trim()
          expect(['transform', 'opacity'], `${rel} @keyframes ${kf.name} prop: ${prop}`).toContain(prop)
        }
      }
    }
  })

  it('motion.css disables animations under prefers-reduced-motion and [data-reduced-motion=true]', () => {
    const motion = readFileSync(resolve(root, 'src/renderer/styles/motion.css'), 'utf8')
    const idxMedia = motion.indexOf('@media (prefers-reduced-motion: reduce)')
    expect(idxMedia).toBeGreaterThanOrEqual(0)
    expect(motion.slice(idxMedia)).toMatch(/animation\s*:\s*none/)

    const idxAttr = motion.indexOf(":root[data-reduced-motion='true']")
    expect(idxAttr).toBeGreaterThanOrEqual(0)
    expect(motion.slice(idxAttr)).toMatch(/animation\s*:\s*none/)
  })
})
