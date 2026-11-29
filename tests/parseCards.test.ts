import { describe, expect, it } from 'vitest'
import { LIMITS } from '../src/shared/dbTypes'
import { detectSeparator, parseCards, titleFromFileName } from '../src/shared/parseCards'

describe('parseCards: separators', () => {
  it('parses tab-separated text', () => {
    const res = parseCards('Apple\tЯблоко\nPear\tГруша\n', { separator: 'tab' })
    expect(res.invalidSeparator).toBe(false)
    expect(res.skippedEmpty).toBe(0)
    expect(res.badLines).toEqual([])
    expect(res.cards).toEqual([
      { term: 'Apple', definition: 'Яблоко', line: 1 },
      { term: 'Pear', definition: 'Груша', line: 2 }
    ])
  })

  it('parses comma-separated text with trailing empty columns ignored', () => {
    const res = parseCards('H2O,Water\nCO2,Carbon dioxide,\nO2,Oxygen,  ,\n', { separator: 'comma' })
    expect(res.badLines).toEqual([])
    expect(res.cards).toEqual([
      { term: 'H2O', definition: 'Water', line: 1 },
      { term: 'CO2', definition: 'Carbon dioxide', line: 2 },
      { term: 'O2', definition: 'Oxygen', line: 3 }
    ])
  })

  it('parses dash-separated text, keeping hyphenated words intact and falling back to unquoted dash', () => {
    const input = [
      'well-known - хорошо известный',
      'e-mail - электронная почта',
      'up-to-date - современный, актуальный - с дефисом внутри',
      'cat-кот',
      '"self-taught - artist" - "художник-самоучка"'
    ].join('\n')
    const res = parseCards(input, { separator: 'dash' })
    expect(res.badLines).toEqual([])
    expect(res.cards).toEqual([
      { term: 'well-known', definition: 'хорошо известный', line: 1 },
      { term: 'e-mail', definition: 'электронная почта', line: 2 },
      { term: 'up-to-date', definition: 'современный, актуальный - с дефисом внутри', line: 3 },
      { term: 'cat', definition: 'кот', line: 4 },
      { term: 'self-taught - artist', definition: 'художник-самоучка', line: 5 }
    ])
  })

  it('parses custom single-char and multi-char separators', () => {
    const semi = parseCards('sun;солнце\n"a; b";"c; d"', { separator: 'custom', customSeparator: ';' })
    expect(semi.badLines).toEqual([])
    expect(semi.cards).toEqual([
      { term: 'sun', definition: 'солнце', line: 1 },
      { term: 'a; b', definition: 'c; d', line: 2 }
    ])

    const colons = parseCards('Key::Value\n"A::B"::"C::D"', { separator: 'custom', customSeparator: '::' })
    expect(colons.badLines).toEqual([])
    expect(colons.cards).toEqual([
      { term: 'Key', definition: 'Value', line: 1 },
      { term: 'A::B', definition: 'C::D', line: 2 }
    ])
  })

  it('flags empty or newline custom separator safely without hanging', () => {
    const empty = parseCards('a;b\nc;d', { separator: 'custom', customSeparator: '' })
    expect(empty).toEqual({ cards: [], badLines: [], skippedEmpty: 0, invalidSeparator: true })

    const missing = parseCards('a;b', { separator: 'custom' })
    expect(missing.invalidSeparator).toBe(true)
    expect(missing.cards).toEqual([])

    const withNewline = parseCards('a\nb', { separator: 'custom', customSeparator: '\n' })
    expect(withNewline.invalidSeparator).toBe(true)
  })
})

describe('parseCards: RFC 4180 quotes, multiline, BOM, CRLF, empty lines', () => {
  it('handles quoted commas, escaped quotes, UTF-8 BOM, and CRLF endings', () => {
    const input = '\uFEFF"Alpha, one","Beta, two"\r\n"Say ""hi""","Привет, мир"\r\n"  padded  ","  value  "\r\n'
    const res = parseCards(input, { separator: 'comma' })
    expect(res.badLines).toEqual([])
    expect(res.skippedEmpty).toBe(0)
    expect(res.cards).toEqual([
      { term: 'Alpha, one', definition: 'Beta, two', line: 1 },
      { term: 'Say "hi"', definition: 'Привет, мир', line: 2 },
      { term: 'padded', definition: 'value', line: 3 }
    ])
  })

  it('keeps multiline quoted fields in one record and preserves 1-based line numbers', () => {
    const input = [
      '"Line 1',
      'Line 2","Def line 1',
      'Def line 2"',
      '',
      '"Next","Card"'
    ].join('\n')
    const res = parseCards(input, { separator: 'comma' })
    expect(res.badLines).toEqual([])
    expect(res.skippedEmpty).toBe(1)
    expect(res.cards).toEqual([
      { term: 'Line 1\nLine 2', definition: 'Def line 1\nDef line 2', line: 1 },
      { term: 'Next', definition: 'Card', line: 5 }
    ])
  })

  it('skips empty and whitespace-only lines without flagging them as bad', () => {
    const input = '\n   \n\t\nOne\tОдин\n   \t  \nTwo\tДва\n\n'
    const res = parseCards(input, { separator: 'tab' })
    expect(res.badLines).toEqual([])
    expect(res.skippedEmpty).toBe(5)
    expect(res.cards).toEqual([
      { term: 'One', definition: 'Один', line: 4 },
      { term: 'Two', definition: 'Два', line: 6 }
    ])
  })

  it('does not mutate options and handles empty input', () => {
    const opts = Object.freeze({ separator: 'comma' as const })
    expect(parseCards('', opts)).toEqual({ cards: [], badLines: [], skippedEmpty: 0, invalidSeparator: false })
  })
})

describe('parseCards: bad line reasons and exact line numbers', () => {
  it('flags missing_separator, empty_term, empty_definition, unclosed_quote, extra_columns, too_long', () => {
    const longText = 'x'.repeat(LIMITS.text + 1)
    const input = [
      'no separator here',
      ',only definition',
      'only term,',
      '"unclosed quote,here',
      'a,b,c',
      `long,${longText}`,
      'ok term,ok def'
    ].join('\n')

    const res = parseCards(input, { separator: 'comma' })
    expect(res.cards).toEqual([{ term: 'ok term', definition: 'ok def', line: 7 }])
    expect(res.badLines.map((b) => ({ line: b.line, reason: b.reason }))).toEqual([
      { line: 1, reason: 'missing_separator' },
      { line: 2, reason: 'empty_term' },
      { line: 3, reason: 'empty_definition' },
      { line: 4, reason: 'unclosed_quote' },
      { line: 5, reason: 'extra_columns' },
      { line: 6, reason: 'too_long' }
    ])
    expect(res.badLines[0].raw).toBe('no separator here')
    expect(res.badLines[3].raw).toBe('"unclosed quote,here')
  })

  it('recovers cleanly on lines following an unclosed quote even when later lines are quoted', () => {
    const input = [
      '"broken line, oops',
      '"Valid, 1","Valid, 2"',
      'Plain,Pair'
    ].join('\n')
    const res = parseCards(input, { separator: 'comma' })
    expect(res.badLines).toEqual([{ line: 1, raw: '"broken line, oops', reason: 'unclosed_quote' }])
    expect(res.cards).toEqual([
      { term: 'Valid, 1', definition: 'Valid, 2', line: 2 },
      { term: 'Plain', definition: 'Pair', line: 3 }
    ])
  })

  it('flags bad lines in dash mode too', () => {
    const input = [
      'no dash here',
      ' - missing term',
      'missing def - ',
      '"unclosed - def',
      'valid - card'
    ].join('\n')
    const res = parseCards(input, { separator: 'dash' })
    expect(res.badLines.map((b) => ({ line: b.line, reason: b.reason }))).toEqual([
      { line: 1, reason: 'missing_separator' },
      { line: 2, reason: 'empty_term' },
      { line: 3, reason: 'empty_definition' },
      { line: 4, reason: 'unclosed_quote' }
    ])
    expect(res.cards).toEqual([{ term: 'valid', definition: 'card', line: 5 }])
  })

  it('parses a realistic 20-valid-line sample with mixed bad and blank lines in exact order', () => {
    const lines: string[] = []
    for (let i = 1; i <= 10; i++) lines.push(`Term ${i}\tDefinition ${i}`)
    lines.push('')
    lines.push('Line without a tab separator')
    for (let i = 11; i <= 15; i++) lines.push(`Term ${i}\tDefinition ${i}`)
    lines.push('Term missing def\t   ')
    lines.push('   ')
    for (let i = 16; i <= 20; i++) lines.push(`Term ${i}\tDefinition ${i}`)

    const res = parseCards(lines.join('\n'), { separator: 'tab' })
    expect(res.cards).toHaveLength(20)
    expect(res.cards[0]).toEqual({ term: 'Term 1', definition: 'Definition 1', line: 1 })
    expect(res.cards[10]).toEqual({ term: 'Term 11', definition: 'Definition 11', line: 13 })
    expect(res.cards[19]).toEqual({ term: 'Term 20', definition: 'Definition 20', line: 24 })
    expect(res.skippedEmpty).toBe(2)
    expect(res.badLines).toEqual([
      { line: 12, raw: 'Line without a tab separator', reason: 'missing_separator' },
      { line: 18, raw: 'Term missing def\t   ', reason: 'empty_definition' }
    ])
  })
})

describe('detectSeparator and titleFromFileName', () => {
  it('detects separator from filename extension and content', () => {
    expect(detectSeparator('', 'deck.tsv')).toBe('tab')
    expect(detectSeparator('', 'DECK.CSV')).toBe('comma')
    expect(detectSeparator('a\tb\nc\td', 'notes.txt')).toBe('tab')
    expect(detectSeparator('a, b\tc, d\ne, f\tg, h', 'notes.txt')).toBe('tab')
    expect(detectSeparator('"Alpha, one","Beta, two"\n"Say ""hi""","Привет, мир"')).toBe('comma')
    expect(detectSeparator('e-mail, почта\nwell-known, известный')).toBe('comma')
    expect(detectSeparator('well-known - хорошо известный\ne-mail - почта')).toBe('dash')
    expect(detectSeparator('Apple - яблоко, фрукт\nPear - груша, плод')).toBe('dash')
    expect(detectSeparator('just plain text without delimiters')).toBe('tab')
    expect(detectSeparator('')).toBe('tab')
  })

  it('builds a clean title from filenames with extensions, paths, spaces, and length caps', () => {
    expect(titleFromFileName('imported-20.txt')).toBe('imported-20')
    expect(titleFromFileName('C:\\Users\\demo\\My Deck.v2.csv')).toBe('My Deck.v2')
    expect(titleFromFileName('/tmp/  Словарь 2026  .TSV')).toBe('Словарь 2026')
    expect(titleFromFileName('no-extension')).toBe('no-extension')
    expect(titleFromFileName('.txt')).toBe('')
    expect(titleFromFileName('')).toBe('')
    expect(titleFromFileName('a'.repeat(LIMITS.title + 40) + '.txt')).toBe('a'.repeat(LIMITS.title))
  })
})
