import { describe, expect, it } from 'vitest'
import { LIMITS } from '../src/shared/dbTypes'
import { exportSetToCsv, exportSetToJson, parseSetJson, safeExportFileName } from '../src/shared/exportSet'
import { MAX_IMPORT_CARDS, parseCards } from '../src/shared/parseCards'

describe('exportSetToCsv', () => {
  it('returns empty string for empty card list', () => {
    expect(exportSetToCsv([])).toBe('')
  })

  it('quotes commas, double quotes, multiline text, and leading/trailing spaces with CRLF', () => {
    const csv = exportSetToCsv([
      { term: 'plain', definition: 'simple' },
      { term: 'a, b', definition: 'Say "hi"' },
      { term: 'line1\nline2', definition: '  padded  ' }
    ])
    expect(csv).toBe(
      ['plain,simple', '"a, b","Say ""hi"""', '"line1\nline2","  padded  "'].join('\r\n')
    )
  })

  it('round-trips identically with parseCards(comma) including commas, quotes, multiline, and Cyrillic', () => {
    const original = [
      { term: 'Alpha, one', definition: 'Beta, two' },
      { term: 'Say "hello"', definition: 'Сказать "привет", друг' },
      { term: 'Первая строка\nВторая строка', definition: 'Line A\nLine B, "quoted"' },
      { term: 'T3 edited', definition: 'D3' }
    ]
    const csv = exportSetToCsv(original)
    const parsed = parseCards(csv, { separator: 'comma' })

    expect(parsed.invalidSeparator).toBe(false)
    expect(parsed.badLines).toEqual([])
    expect(parsed.cards.map(({ term, definition }) => ({ term, definition }))).toEqual(original)
  })
})

describe('exportSetToJson and parseSetJson', () => {
  it('round-trips title, description, cards, and starred flags (including UTF-8 BOM)', () => {
    const set = { title: 'Физика: зачет', description: 'Механика и оптика' }
    const cards = [
      { term: 'Импульс', definition: 'p = m * v', starred: 1 as const },
      { term: 'Энергия\nкинетическая', definition: 'E = m * v^2 / 2', starred: 0 as const }
    ]
    const json = exportSetToJson(set, cards, '2026-11-30T10:00:00.000Z')
    const parsedRaw = JSON.parse(json)
    expect(parsedRaw).toEqual({
      format: 'fateqviz-set',
      version: 1,
      exportedAt: '2026-11-30T10:00:00.000Z',
      set,
      cards
    })

    const res = parseSetJson('\uFEFF' + json)
    expect(res).toEqual({
      ok: true,
      data: {
        title: set.title,
        description: set.description,
        cards
      }
    })
  })

  it('defaults omitted description to empty and omitted starred to 0', () => {
    const raw = JSON.stringify({
      format: 'fateqviz-set',
      version: 1,
      set: { title: 'Minimal' },
      cards: [{ term: 'T1', definition: 'D1' }]
    })
    const res = parseSetJson(raw)
    expect(res).toEqual({
      ok: true,
      data: { title: 'Minimal', description: '', cards: [{ term: 'T1', definition: 'D1', starred: 0 }] }
    })
  })

  it('rejects invalid JSON, wrong format, unsupported version, empty cards, bad starred, and over-limit fields', () => {
    const cases = [
      '{not valid json',
      '[]',
      JSON.stringify({ format: 'other', version: 1, set: { title: 'S', description: '' }, cards: [{ term: 'a', definition: 'b', starred: 0 }] }),
      JSON.stringify({ format: 'fateqviz-set', version: 2, set: { title: 'S', description: '' }, cards: [{ term: 'a', definition: 'b', starred: 0 }] }),
      JSON.stringify({ format: 'fateqviz-set', version: 1, set: { title: '   ', description: '' }, cards: [{ term: 'a', definition: 'b', starred: 0 }] }),
      JSON.stringify({ format: 'fateqviz-set', version: 1, set: { title: 'x'.repeat(LIMITS.title + 1), description: '' }, cards: [{ term: 'a', definition: 'b', starred: 0 }] }),
      JSON.stringify({ format: 'fateqviz-set', version: 1, set: { title: 'S', description: 'x'.repeat(LIMITS.description + 1) }, cards: [{ term: 'a', definition: 'b', starred: 0 }] }),
      JSON.stringify({ format: 'fateqviz-set', version: 1, set: { title: 'S', description: '' }, cards: [] }),
      JSON.stringify({
        format: 'fateqviz-set',
        version: 1,
        set: { title: 'S', description: '' },
        cards: Array.from({ length: MAX_IMPORT_CARDS + 1 }, (_, i) => ({ term: `t${i}`, definition: `d${i}`, starred: 0 }))
      }),
      JSON.stringify({ format: 'fateqviz-set', version: 1, set: { title: 'S', description: '' }, cards: [{ term: 'a', definition: 'x'.repeat(LIMITS.text + 1), starred: 0 }] }),
      JSON.stringify({ format: 'fateqviz-set', version: 1, set: { title: 'S', description: '' }, cards: [{ term: 'a', definition: 'b', starred: 2 }] }),
      JSON.stringify({ format: 'fateqviz-set', version: 1, set: { title: 'S', description: '' }, cards: [{ term: 'a', definition: 'b', starred: true }] }),
      JSON.stringify({ format: 'fateqviz-set', version: 1, set: { title: 'S', description: '' }, cards: [{ term: ' ', definition: 'b', starred: 0 }] })
    ]
    for (const raw of cases) {
      const r = parseSetJson(raw)
      expect(r.ok, raw.slice(0, 80)).toBe(false)
    }
  })
})

describe('safeExportFileName', () => {
  it('sanitizes Windows-invalid chars, control chars, trailing dots/spaces, and reserved names', () => {
    expect(safeExportFileName('Smoke set', 'csv')).toBe('Smoke set.csv')
    expect(safeExportFileName('Физика: часть 1? <2026>/A*B|"C"\\D\x07', 'json')).toBe('Физика часть 1 2026 A B C D.json')
    expect(safeExportFileName('  trailing...  ', 'csv')).toBe('trailing.csv')
    expect(safeExportFileName('', 'csv')).toBe('fateqviz-set.csv')
    expect(safeExportFileName('...   ', 'json')).toBe('fateqviz-set.json')
    expect(safeExportFileName('', 'zip')).toBe('fateqviz-backup.zip')
    expect(safeExportFileName('CON', 'json')).toBe('fateqviz-set.json')
    expect(safeExportFileName('nul', 'zip')).toBe('fateqviz-backup.zip')
  })

  it('caps long titles cleanly without leaving trailing dots or spaces', () => {
    const out = safeExportFileName('a'.repeat(79) + '.   ' + 'b'.repeat(40), 'csv')
    expect(out.endsWith('.csv')).toBe(true)
    const stem = out.slice(0, -4)
    expect(stem.length).toBeLessThanOrEqual(80)
    expect(stem.endsWith('.')).toBe(false)
    expect(stem.endsWith(' ')).toBe(false)
  })
})
