import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import type { SetWithCount } from '../src/shared/dbTypes'
import { DeckCard } from '../src/renderer/features/sets/DeckCard'
import type { FateqvizApi } from '../src/renderer/global'
import { I18nProvider } from '../src/renderer/i18n'
import { STRINGS } from '../src/renderer/strings'

const root = resolve(__dirname, '..')
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8')

const sampleSet: SetWithCount = {
  id: 42,
  folder_id: null,
  title: 'Biology Basics',
  description: 'Cell terms',
  created_at: 1700000000000,
  updated_at: 1700000000000,
  card_count: 5
}

const sampleSetRu: SetWithCount = {
  ...sampleSet,
  id: 43,
  title: 'Основы биологии',
  card_count: 3
}

describe('Stage A3: DeckCard desktop vs mobile actions button SSR', () => {
  const origWindow = (globalThis as { window?: unknown }).window

  afterEach(() => {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window
    } else {
      Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true, writable: true })
    }
  })

  it('renders exact desktop button with no wrapper or actions button when showActionsButton={false}', () => {
    const html = renderToStaticMarkup(
      <I18nProvider lang="en">
        <DeckCard set={sampleSet} index={0} onOpen={() => {}} showActionsButton={false} />
      </I18nProvider>
    )
    expect(html.startsWith('<button ')).toBe(true)
    expect(html).toContain('data-testid="deck"')
    expect(html).toContain('data-set-id="42"')
    expect(html).toContain('class="deck deck--t0 deck--stagger"')
    expect(html).not.toContain('deck-slot')
    expect(html).not.toContain('deck-actions-btn')
    expect(html).not.toContain('deck__actions-btn')
  })

  it('renders .deck-slot with sibling deck-actions-btn and EN aria-label when showActionsButton={true}', () => {
    const html = renderToStaticMarkup(
      <I18nProvider lang="en">
        <DeckCard set={sampleSet} index={1} onOpen={() => {}} showActionsButton={true} />
      </I18nProvider>
    )
    expect(html.startsWith('<div ')).toBe(true)
    expect(html).toContain('class="deck-slot deck--stagger"')
    expect(html).toContain('data-testid="deck-slot"')
    expect(html).toContain('data-testid="deck"')
    expect(html).toContain('data-testid="deck-actions-btn"')
    expect(html).toContain('type="button"')
    expect(html).toContain(`aria-label="${STRINGS.en.setActionsMenu}: ${sampleSet.title}"`)

    // Actions button must be a sibling placed strictly after </button> of data-testid="deck" (never nested).
    const deckStart = html.indexOf('data-testid="deck"')
    const deckEnd = html.indexOf('</button>', deckStart)
    const actionsStart = html.indexOf('data-testid="deck-actions-btn"')
    expect(deckStart).toBeGreaterThan(-1)
    expect(deckEnd).toBeGreaterThan(deckStart)
    expect(actionsStart).toBeGreaterThan(deckEnd)

    // Inline 3-dot SVG icon
    const actionsSlice = html.slice(actionsStart)
    expect(actionsSlice).toContain('<svg')
    expect([...actionsSlice.matchAll(/<circle\b/g)]).toHaveLength(3)
  })

  it('renders localized RU aria-label on deck-actions-btn', () => {
    const html = renderToStaticMarkup(
      <I18nProvider lang="ru">
        <DeckCard set={sampleSetRu} index={2} onOpen={() => {}} showActionsButton={true} />
      </I18nProvider>
    )
    expect(html).toContain(`aria-label="${STRINGS.ru.setActionsMenu}: ${sampleSetRu.title}"`)
  })

  it('defaults showActionsButton from platform (false on desktop, true on android)', () => {
    Object.defineProperty(globalThis, 'window', {
      value: { fateqviz: { platform: 'desktop' } as FateqvizApi },
      configurable: true,
      writable: true
    })
    const desktopHtml = renderToStaticMarkup(
      <I18nProvider lang="en">
        <DeckCard set={sampleSet} index={0} onOpen={() => {}} />
      </I18nProvider>
    )
    expect(desktopHtml).not.toContain('deck-actions-btn')
    expect(desktopHtml).not.toContain('deck-slot')

    Object.defineProperty(globalThis, 'window', {
      value: { fateqviz: { platform: 'android' } as FateqvizApi },
      configurable: true,
      writable: true
    })
    const androidHtml = renderToStaticMarkup(
      <I18nProvider lang="en">
        <DeckCard set={sampleSet} index={0} onOpen={() => {}} />
      </I18nProvider>
    )
    expect(androidHtml).toContain('deck-slot')
    expect(androidHtml).toContain('deck-actions-btn')
  })
})

describe('Stage A3: AndroidManifest, CSS responsive contracts, and cleanliness', () => {
  it('AndroidManifest.xml sets adjustResize on .MainActivity and keeps INTERNET permission absent', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml')
    expect(manifest).toContain('android:name=".MainActivity"')
    expect(manifest).toContain('android:windowSoftInputMode="adjustResize"')
    expect(manifest).not.toContain('android.permission.INTERNET')
  })

  it('TitleBar.css, global.css, and sets.css define <= 768px, <= 480px, safe-area insets, and 44px touch targets', () => {
    const titlebarCss = read('src/renderer/components/TitleBar.css')
    expect(titlebarCss).toContain('.titlebar--android')
    expect(titlebarCss).toContain('env(safe-area-inset-top')
    expect(titlebarCss).toContain('env(safe-area-inset-left')
    expect(titlebarCss).toContain('env(safe-area-inset-right')

    const globalCss = read('src/renderer/styles/global.css')
    expect(globalCss).toContain('@media (max-width: 768px)')
    expect(globalCss).toContain('@media (max-width: 480px)')
    expect(globalCss).toContain('@media (max-width: 768px), (max-height: 500px)')
    expect(globalCss).toContain(":root[data-platform='android']")
    expect(globalCss).toContain('env(safe-area-inset-bottom')
    expect(globalCss).toContain('env(safe-area-inset-left')
    expect(globalCss).toContain('env(safe-area-inset-right')
    expect(globalCss).toContain('scroll-padding-bottom')
    expect(globalCss).toContain('.content:has(> .stage)')
    expect(globalCss).toContain('overflow: auto')

    const setsCss = read('src/renderer/features/sets/sets.css')
    expect(setsCss).toContain('@media (max-width: 768px)')
    expect(setsCss).toContain('@media (max-width: 480px)')
    expect(setsCss).toContain('@media (max-width: 768px), (max-height: 500px)')
    expect(setsCss).toContain(":root[data-platform='android']")
    expect(setsCss).toContain('env(safe-area-inset-top')
    expect(setsCss).toContain('env(safe-area-inset-bottom')
    expect(setsCss).toContain('min-height: 44px')
    expect(setsCss).toContain('min-width: 44px')
    expect(setsCss).toContain('repeat(2, minmax(0, 1fr))')
    expect(setsCss).toContain('grid-template-columns: 1fr')
    expect(setsCss).toContain('flex-direction: column')
    expect(setsCss).toContain('.deck-slot')
    expect(setsCss).toContain('.deck__actions-btn')
    expect(setsCss).toContain('flex-wrap: wrap')
  })

  it('zero em dashes and zero forbidden brand names across all Stage A3 files', () => {
    const forbidden = 'quiz' + 'let'
    const files = [
      'android/app/src/main/AndroidManifest.xml',
      'src/renderer/styles/global.css',
      'src/renderer/components/TitleBar.css',
      'src/renderer/features/sets/sets.css',
      'src/renderer/features/sets/DeckCard.tsx',
      'src/renderer/features/sets/HomePage.tsx',
      'tests/mobileSetsUi.test.tsx'
    ]
    for (const rel of files) {
      const text = read(rel)
      expect(text, `${rel} em dash`).not.toContain('\u2014')
      expect(text.toLowerCase(), `${rel} forbidden brand`).not.toContain(forbidden)
    }
  })
})
