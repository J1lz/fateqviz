import { describe, expect, it } from 'vitest'
import { LIMITS } from '../src/shared/dbTypes'
import { isAnkiPlainText, parseAnkiNotes, stripAnkiHtml } from '../src/shared/parseAnki'

describe('isAnkiPlainText', () => {
  it('detects all recognized Anki header directives with optional BOM and CRLF', () => {
    const directives = [
      '#separator:tab',
      '#html:true',
      '#columns:Front\tBack',
      '#notetype column:1',
      '#deck column:2',
      '#tags column:3',
      '#guid column:1',
      '#tags:biology cell'
    ]
    for (const d of directives) {
      expect(isAnkiPlainText(`${d}\nFront\tBack`), d).toBe(true)
      expect(isAnkiPlainText(`\uFEFF\r\n${d.toUpperCase()}\r\nFront\tBack`), `BOM ${d}`).toBe(true)
    }
  })

  it('returns false for regular CSV, TSV, JSON, plain text, and Markdown headings', () => {
    expect(isAnkiPlainText('Term\tDefinition\nOne\tОдин')).toBe(false)
    expect(isAnkiPlainText('"Alpha, one","Beta, two"\n')).toBe(false)
    expect(isAnkiPlainText('{"format":"fateqviz-set","version":1}')).toBe(false)
    expect(isAnkiPlainText('# Markdown heading\nSome\tCard')).toBe(false)
    expect(isAnkiPlainText('First\tSecond\n#separator:tab')).toBe(false)
    expect(isAnkiPlainText('')).toBe(false)
  })
})

describe('stripAnkiHtml', () => {
  it('strips style/script/comments, sound markers, tags, converts line breaks, and decodes entities safely', () => {
    const raw =
      '<style>.card{color:red}</style><script>alert(1)</script><!-- note -->' +
      '<b>Mitosis</b><br>Cell <i>division</i><br/>Line &amp; 2<br />' +
      '<div>Block A</div><div>Block B</div>' +
      '<p>Paragraph</p><ul><li>Item 1</li><li>Item 2</li></ul>' +
      '<table><tr><td>Col 1</td><td>Col 2</td></tr></table>' +
      '<img src="pic.png">[sound:audio.mp3]' +
      '&nbsp;&lt;tag&gt; &quot;quoted&quot; &apos;single&apos; &#39;num&#39; &#8594; &#x2192; &amp;lt;literal&amp;gt;'

    const cleaned = stripAnkiHtml(raw)
    expect(cleaned).toBe(
      [
        'Mitosis',
        'Cell division',
        'Line & 2',
        'Block A',
        'Block B',
        'Paragraph',
        'Item 1',
        'Item 2',
        'Col 1 Col 2',
        '<tag> "quoted" \'single\' \'num\' \u2192 \u2192 &lt;literal&gt;'
      ].join('\n')
    )
  })

  it('collapses extra spaces and 3+ consecutive newlines', () => {
    expect(stripAnkiHtml('  One   two  <div><br><br><br></div>  Three  ')).toBe('One two\n\nThree')
  })
})

describe('parseAnkiNotes: separators, headers, HTML mode, metadata, and column mapping', () => {
  it('supports named and literal separators and defaults to tab when omitted', () => {
    const cases: { header: string; sep: string; name: string; row: string }[] = [
      { header: '#separator:tab', sep: '\t', name: 'tab', row: 'Term\tDef' },
      { header: '#separator:comma', sep: ',', name: 'comma', row: '"Term, 1","Def, 1"' },
      { header: '#separator:semicolon', sep: ';', name: 'semicolon', row: 'Term;Def' },
      { header: '#separator:colon', sep: ':', name: 'colon', row: 'Term:Def' },
      { header: '#separator:space', sep: ' ', name: 'space', row: '"Term 1" "Def 1"' },
      { header: '#separator:pipe', sep: '|', name: 'pipe', row: 'Term|Def' },
      { header: '#separator:,', sep: ',', name: 'comma', row: 'Term,Def' },
      { header: '#separator:;', sep: ';', name: 'semicolon', row: 'Term;Def' },
      { header: '#separator::', sep: ':', name: 'colon', row: 'Term:Def' },
      { header: '#separator:|', sep: '|', name: 'pipe', row: 'Term|Def' },
      { header: '#separator: ', sep: ' ', name: 'space', row: '"Term 1" "Def 1"' },
      { header: '#separator:\t', sep: '\t', name: 'tab', row: 'Term\tDef' },
      { header: '#html:false', sep: '\t', name: 'tab', row: 'Term\tDef' }
    ]

    for (const c of cases) {
      const res = parseAnkiNotes(`${c.header}\n${c.row}`)
      expect(res.separator, c.header).toBe(c.sep)
      expect(res.separatorName, c.header).toBe(c.name)
      expect(res.badLines, c.header).toEqual([])
      expect(res.cards, c.header).toHaveLength(1)
    }
  })

  it('auto-skips 1-based metadata columns and exposes column metadata and suggestedTitle', () => {
    const input = [
      '\uFEFF#separator:tab',
      '#html:true',
      '#guid column:1',
      '#notetype column:2',
      '#deck column:3',
      '#tags column:7',
      '#columns:Guid\tNotetype\tDeck\tFront\tBack\tExtra\tTags',
      'g1\tBasic\tBiology 101\t<b>Mitosis</b>\tCell<br>division\tNote A\tcell',
      'g2\tBasic\tBiology 101\tATP\tEnergy &amp; work\tNote B\tbio'
    ].join('\r\n')

    const res = parseAnkiNotes(input)
    expect(res.html).toBe(true)
    expect(res.headerLines).toBe(7)
    expect(res.defaultTermColumn).toBe(3)
    expect(res.defaultDefinitionColumn).toBe(4)
    expect(res.termColumn).toBe(3)
    expect(res.definitionColumn).toBe(4)
    expect(res.sameColumnError).toBe(false)
    expect(res.suggestedTitle).toBe('Biology 101')
    expect(res.columns.map((c) => ({ index: c.index, name: c.name, isMeta: c.isMeta, metaRole: c.metaRole }))).toEqual([
      { index: 0, name: 'Guid', isMeta: true, metaRole: 'guid' },
      { index: 1, name: 'Notetype', isMeta: true, metaRole: 'notetype' },
      { index: 2, name: 'Deck', isMeta: true, metaRole: 'deck' },
      { index: 3, name: 'Front', isMeta: false, metaRole: undefined },
      { index: 4, name: 'Back', isMeta: false, metaRole: undefined },
      { index: 5, name: 'Extra', isMeta: false, metaRole: undefined },
      { index: 6, name: 'Tags', isMeta: true, metaRole: 'tags' }
    ])
    expect(res.columns[3].sample).toBe('Mitosis')
    expect(res.columns[4].sample).toBe('Cell division')
    expect(res.cards).toEqual([
      { term: 'Mitosis', definition: 'Cell\ndivision', line: 8 },
      { term: 'ATP', definition: 'Energy & work', line: 9 }
    ])
  })

  it('parses #columns even when it appears before #separator and falls back to 0/1 when fewer than 2 non-meta columns exist', () => {
    const columnsFirst = ['#columns:Front;Back', '#separator:semicolon', 'Alpha;Beta'].join('\n')
    const r1 = parseAnkiNotes(columnsFirst)
    expect(r1.columns.map((c) => c.name)).toEqual(['Front', 'Back'])
    expect(r1.cards).toEqual([{ term: 'Alpha', definition: 'Beta', line: 3 }])

    const mostlyMeta = ['#separator:tab', '#deck column:1', 'DeckA\tOnlyField'].join('\n')
    const r2 = parseAnkiNotes(mostlyMeta)
    expect(r2.defaultTermColumn).toBe(0)
    expect(r2.defaultDefinitionColumn).toBe(1)
    expect(r2.cards).toEqual([{ term: 'DeckA', definition: 'OnlyField', line: 3 }])
  })

  it('preserves literal <, >, & when #html:false or omitted', () => {
    const input = ['#separator:tab', '#html:false', '<b>1 < 2</b>\tA & B > C'].join('\n')
    const res = parseAnkiNotes(input)
    expect(res.html).toBe(false)
    expect(res.cards).toEqual([{ term: '<b>1 < 2</b>', definition: 'A & B > C', line: 3 }])
  })

  it('supports custom termColumn/definitionColumn remapping and rejects same-column mapping', () => {
    const input = [
      '#separator:tab',
      '#columns:Front\tBack\tExtra',
      'One\tОдин\tFirst note',
      'Two\t\tSecond note'
    ].join('\n')

    const remapped = parseAnkiNotes(input, { termColumn: 0, definitionColumn: 2 })
    expect(remapped.termColumn).toBe(0)
    expect(remapped.definitionColumn).toBe(2)
    expect(remapped.badLines).toEqual([])
    expect(remapped.cards).toEqual([
      { term: 'One', definition: 'First note', line: 3 },
      { term: 'Two', definition: 'Second note', line: 4 }
    ])

    const sameCol = parseAnkiNotes(input, { termColumn: 0, definitionColumn: 0 })
    expect(sameCol.sameColumnError).toBe(true)
    expect(sameCol.cards).toEqual([])
    expect(sameCol.badLines.map((b) => ({ line: b.line, reason: b.reason }))).toEqual([
      { line: 3, reason: 'same_column' },
      { line: 4, reason: 'same_column' }
    ])
  })

  it('computes suggestedTitle only when all rows share one non-empty deck and caps to LIMITS.title', () => {
    const longDeck = 'D'.repeat(LIMITS.title + 25)
    const singleLong = ['#separator:tab', '#deck column:1', `${longDeck}\tTerm\tDef`].join('\n')
    expect(parseAnkiNotes(singleLong).suggestedTitle).toBe('D'.repeat(LIMITS.title))

    const mixedDecks = ['#separator:tab', '#deck column:1', 'DeckA\tT1\tD1', 'DeckB\tT2\tD2'].join('\n')
    expect(parseAnkiNotes(mixedDecks).suggestedTitle).toBeNull()

    const noDeckCol = ['#separator:tab', 'T1\tD1'].join('\n')
    expect(parseAnkiNotes(noDeckCol).suggestedTitle).toBeNull()
  })

  it('handles RFC 4180 quotes, escaped "", multiline fields, blank lines, and all bad line reasons with 1-based line numbers', () => {
    const tooLong = 'x'.repeat(LIMITS.text + 1)
    const input = [
      '#separator:comma',
      '#html:false',
      '#tags:vocab',
      '',
      '"Alpha, 1","Line 1',
      'Line ""2"""',
      'onlyone',
      ',missing term',
      'missing def,',
      '"unclosed quote,oops',
      `long,${tooLong}`,
      'Final,Card'
    ].join('\n')

    const res = parseAnkiNotes(input)
    expect(res.skippedEmpty).toBe(1)
    expect(res.cards).toEqual([
      { term: 'Alpha, 1', definition: 'Line 1\nLine "2"', line: 5 },
      { term: 'Final', definition: 'Card', line: 12 }
    ])
    expect(res.badLines.map((b) => ({ line: b.line, reason: b.reason }))).toEqual([
      { line: 7, reason: 'missing_columns' },
      { line: 8, reason: 'empty_term' },
      { line: 9, reason: 'empty_definition' },
      { line: 10, reason: 'unclosed_quote' },
      { line: 11, reason: 'too_long' }
    ])
  })
})
