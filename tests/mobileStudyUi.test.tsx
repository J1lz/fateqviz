import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  classifyFlashcardSwipe,
  FLASHCARD_SWIPE_MIN_PX,
  FLASHCARD_SWIPE_RATIO
} from '../src/renderer/features/study/flashcardsState'

const root = resolve(__dirname, '..')
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8')

describe('Stage A4: classifyFlashcardSwipe', () => {
  it('triggers next on clear left swipe (dx <= -56) and prev on clear right swipe (dx >= 56)', () => {
    expect(FLASHCARD_SWIPE_MIN_PX).toBe(56)
    expect(FLASHCARD_SWIPE_RATIO).toBe(1.5)

    expect(classifyFlashcardSwipe(-56, 0)).toBe('next')
    expect(classifyFlashcardSwipe(-120, 20)).toBe('next')
    expect(classifyFlashcardSwipe(-90, -30)).toBe('next')

    expect(classifyFlashcardSwipe(56, 0)).toBe('prev')
    expect(classifyFlashcardSwipe(95, -15)).toBe('prev')
    expect(classifyFlashcardSwipe(140, 40)).toBe('prev')
  })

  it('returns null for short horizontal movements below threshold', () => {
    expect(classifyFlashcardSwipe(0, 0)).toBeNull()
    expect(classifyFlashcardSwipe(-55, 0)).toBeNull()
    expect(classifyFlashcardSwipe(55, 0)).toBeNull()
    expect(classifyFlashcardSwipe(-30, 5)).toBeNull()
    expect(classifyFlashcardSwipe(42, -3)).toBeNull()
  })

  it('returns null for vertical scrolling and ambiguous diagonal gestures', () => {
    // Mostly vertical scroll inside long card body
    expect(classifyFlashcardSwipe(0, -140)).toBeNull()
    expect(classifyFlashcardSwipe(12, -120)).toBeNull()
    expect(classifyFlashcardSwipe(-18, 95)).toBeNull()

    // Diagonal gestures where |dx| <= |dy| * 1.5
    expect(classifyFlashcardSwipe(-60, 40)).toBeNull()
    expect(classifyFlashcardSwipe(60, -40)).toBeNull()
    expect(classifyFlashcardSwipe(-80, 60)).toBeNull()
    expect(classifyFlashcardSwipe(75, 55)).toBeNull()

    // Just over the 1.5 ratio passes
    expect(classifyFlashcardSwipe(61, 40)).toBe('prev')
    expect(classifyFlashcardSwipe(-61, -40)).toBe('next')
  })

  it('guards against non-finite deltas', () => {
    expect(classifyFlashcardSwipe(Number.NaN, 0)).toBeNull()
    expect(classifyFlashcardSwipe(Number.POSITIVE_INFINITY, 0)).toBeNull()
    expect(classifyFlashcardSwipe(-80, Number.NaN)).toBeNull()
  })
})

describe('Stage A4: responsive CSS contracts, touch swipe wiring, and cleanliness', () => {
  it('FlashcardsPage wires touch swipe with classifyFlashcardSwipe and flashcards.css sets touch-action: pan-y and responsive heights', () => {
    const page = read('src/renderer/features/study/FlashcardsPage.tsx')
    expect(page).toContain('classifyFlashcardSwipe')
    expect(page).toContain('onTouchStart')
    expect(page).toContain('onTouchEnd')
    expect(page).toContain('onTouchCancel')

    const css = read('src/renderer/features/study/flashcards.css')
    expect(css).toContain('touch-action: pan-y')
    expect(css).toContain('@media (max-width: 768px)')
    expect(css).toContain('@media (max-width: 480px)')
    expect(css).toContain('@media (max-height: 500px)')
    expect(css).toContain(":root[data-platform='android']")
    expect(css).toContain('min-height: 44px')
    expect(css).toContain('.study__head')
    expect(css).toContain('.fcard-stack')
    expect(css).toContain('.fcard-backing')
    expect(css).toContain('.study__controls')
  })

  it('LearnPage CSS adapts options to 1 column, stacks typed input, and uses 2-column finish stats on mobile', () => {
    const css = read('src/renderer/features/study/learn.css')
    expect(css).toContain(":root[data-platform='android']")
    expect(css).toContain('@media (max-width: 768px)')
    expect(css).toContain('@media (max-width: 600px)')
    expect(css).toContain('@media (max-width: 560px)')
    expect(css).toContain('@media (max-width: 480px)')
    expect(css).toContain('min-height: 48px')
    expect(css).toContain('min-height: 44px')
    expect(css).toContain('grid-template-columns: 1fr')
    expect(css).toContain('flex-direction: column')
    expect(css).toContain('repeat(2, minmax(0, 1fr))')
  })

  it('TestPage CSS enforces >= 44px touch targets and stacks type grid and matching rows on mobile', () => {
    const css = read('src/renderer/features/study/test.css')
    expect(css).toContain(":root[data-platform='android']")
    expect(css).toContain('@media (max-width: 768px), (max-height: 500px)')
    expect(css).toContain('@media (max-width: 600px)')
    expect(css).toContain('@media (max-width: 480px)')
    expect(css).toContain('.test-type-toggle')
    expect(css).toContain('.test-bar')
    expect(css).toContain('.test-match-select')
    expect(css).toContain('.test-written__input')
    expect(css).toContain('.test-config__input')
    expect(css).toContain('min-height: 44px')
    expect(css).toContain('.test-match-row')
    expect(css).toContain('.test-config__type-grid')
    expect(css).toContain('grid-template-columns: 1fr')
  })

  it('ReviewPage CSS switches ratings to 2x2 and summary stats to 2 columns with >= 48px rating buttons', () => {
    const css = read('src/renderer/features/study/review.css')
    expect(css).toContain(":root[data-platform='android']")
    expect(css).toContain('@media (max-width: 768px), (max-height: 500px)')
    expect(css).toContain('@media (max-width: 600px)')
    expect(css).toContain('@media (max-width: 480px)')
    expect(css).toContain('@media (max-height: 500px)')
    expect(css).toContain('min-height: 48px')
    expect(css).toContain('.review__ratings')
    expect(css).toContain('.review-summary__stats')
    expect(css).toContain('repeat(2, minmax(0, 1fr))')
  })

  it('MatchPage CSS adapts board to 3 columns <= 640px and 2 columns <= 480px with >= 44px tiles', () => {
    const css = read('src/renderer/features/study/match.css')
    expect(css).toContain(":root[data-platform='android']")
    expect(css).toContain('@media (max-width: 768px)')
    expect(css).toContain('@media (max-width: 640px)')
    expect(css).toContain('@media (max-width: 480px)')
    expect(css).toContain('@media (max-height: 500px)')
    expect(css).toContain('repeat(3, minmax(0, 1fr))')
    expect(css).toContain('repeat(2, minmax(0, 1fr))')
    expect(css).toContain('min-height: 64px')
    expect(css).toContain('min-height: 44px')
  })

  it('StatsPage and SettingsPage CSS contain chart scroll, stack card history rows, and meet >= 44px targets', () => {
    const statsCss = read('src/renderer/features/stats/stats.css')
    expect(statsCss).toContain(":root[data-platform='android']")
    expect(statsCss).toContain('@media (max-width: 768px), (max-height: 500px)')
    expect(statsCss).toContain('@media (max-width: 600px)')
    expect(statsCss).toContain('@media (max-width: 480px)')
    expect(statsCss).toContain('overflow-x: auto')
    expect(statsCss).toContain('repeat(14, minmax(28px, 1fr))')
    expect(statsCss).toContain('.stats-cards__head')
    expect(statsCss).toContain('display: none')
    expect(statsCss).toContain('.stats-set__toggle')
    expect(statsCss).toContain('min-height: 44px')

    const settingsCss = read('src/renderer/features/settings/settings.css')
    expect(settingsCss).toContain(":root[data-platform='android']")
    expect(settingsCss).toContain('@media (max-width: 768px), (max-height: 500px)')
    expect(settingsCss).toContain('@media (max-width: 480px)')
    expect(settingsCss).toContain('.settings-switch')
    expect(settingsCss).toContain('.settings-tts__select')
    expect(settingsCss).toContain('min-height: 44px')
    expect(settingsCss).toContain('flex-basis: 100%')
  })

  it('zero em dashes and zero forbidden brand names across all Stage A4 files', () => {
    const forbidden = 'quiz' + 'let'
    const files = [
      'src/renderer/features/study/flashcardsState.ts',
      'src/renderer/features/study/FlashcardsPage.tsx',
      'src/renderer/features/study/flashcards.css',
      'src/renderer/features/study/learn.css',
      'src/renderer/features/study/test.css',
      'src/renderer/features/study/review.css',
      'src/renderer/features/study/match.css',
      'src/renderer/features/stats/stats.css',
      'src/renderer/features/stats/StatsPage.tsx',
      'src/renderer/features/settings/settings.css',
      'tests/mobileStudyUi.test.tsx'
    ]
    for (const rel of files) {
      const text = read(rel)
      expect(text, `${rel} em dash`).not.toContain('\u2014')
      expect(text.toLowerCase(), `${rel} forbidden brand`).not.toContain(forbidden)
    }
  })
})
