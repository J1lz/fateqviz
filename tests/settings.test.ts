import { describe, expect, it } from 'vitest'
import type { Card } from '../src/shared/dbTypes'
import {
  defaultSettings,
  MAX_TTS_VOICE_URI,
  parseSettings,
  serializeSettingsPatch,
  SETTING_KEYS
} from '../src/shared/settings'
import { initFlashcards, orderedCards, toggleShuffle } from '../src/renderer/features/study/flashcardsState'

function makeCards(n: number): Card[] {
  return Array.from({ length: n }, (_, i) => ({
    id: 100 + i,
    set_id: 1,
    position: i,
    term: `Term ${i + 1}`,
    definition: `Def ${i + 1}`,
    image_path: null,
    starred: 0
  }))
}

describe('settings pure helpers', () => {
  it('returns expected defaults for EN and RU fallback languages', () => {
    expect(defaultSettings('en')).toEqual({
      theme: 'light',
      language: 'en',
      defaultShuffle: false,
      ttsVoiceUri: '',
      reducedMotion: false
    })
    expect(defaultSettings('ru')).toEqual({
      theme: 'light',
      language: 'ru',
      defaultShuffle: false,
      ttsVoiceUri: '',
      reducedMotion: false
    })
  })

  it('parses valid raw SQLite rows and trims ttsVoiceUri', () => {
    const parsed = parseSettings(
      {
        [SETTING_KEYS.theme]: 'dark',
        [SETTING_KEYS.language]: 'ru',
        [SETTING_KEYS.defaultShuffle]: '1',
        [SETTING_KEYS.ttsVoiceUri]: '  Microsoft Irina - Russian  ',
        [SETTING_KEYS.reducedMotion]: '1'
      },
      'en'
    )
    expect(parsed).toEqual({
      theme: 'dark',
      language: 'ru',
      defaultShuffle: true,
      ttsVoiceUri: 'Microsoft Irina - Russian',
      reducedMotion: true
    })

    expect(
      parseSettings(
        {
          theme: 'light',
          language: 'en',
          defaultShuffle: '0',
          ttsVoiceUri: '',
          reducedMotion: '0'
        },
        'ru'
      )
    ).toEqual({
      theme: 'light',
      language: 'en',
      defaultShuffle: false,
      ttsVoiceUri: '',
      reducedMotion: false
    })
  })

  it('falls back gracefully for missing, unknown, or corrupt values', () => {
    expect(parseSettings({}, 'ru')).toEqual(defaultSettings('ru'))
    expect(
      parseSettings(
        {
          theme: 'sepia',
          language: 'fr',
          defaultShuffle: 'true',
          ttsVoiceUri: 'x'.repeat(MAX_TTS_VOICE_URI + 1),
          reducedMotion: 'yes',
          unrelatedKey: 'ignored'
        },
        'en'
      )
    ).toEqual(defaultSettings('en'))
  })

  it('serializes partial and full settings patches cleanly', () => {
    expect(serializeSettingsPatch({})).toEqual({})
    expect(serializeSettingsPatch({ theme: 'dark' })).toEqual({ theme: 'dark' })
    expect(
      serializeSettingsPatch({
        theme: 'light',
        language: 'ru',
        defaultShuffle: true,
        ttsVoiceUri: '  voice://local  ',
        reducedMotion: false
      })
    ).toEqual({
      theme: 'light',
      language: 'ru',
      defaultShuffle: '1',
      ttsVoiceUri: 'voice://local',
      reducedMotion: '0'
    })
  })
})

describe('initFlashcards with default shuffle option', () => {
  it('starts shuffled with deterministic rng and restores original order when toggled off', () => {
    const cards = makeCards(4)
    const s0 = initFlashcards(cards, { shuffle: true, rng: () => 0 })
    expect(s0.shuffled).toBe(true)
    expect(s0.index).toBe(0)
    expect(s0.flipped).toBe(false)
    expect(orderedCards(s0).map((c) => c.id)).toEqual([101, 102, 103, 100])

    const s1 = toggleShuffle(s0)
    expect(s1.shuffled).toBe(false)
    expect(s1.index).toBe(0)
    expect(s1.flipped).toBe(false)
    expect(orderedCards(s1).map((c) => c.id)).toEqual([100, 101, 102, 103])
  })

  it('keeps original order when shuffle option is false or omitted', () => {
    const cards = makeCards(4)
    const s = initFlashcards(cards, { shuffle: false, rng: () => 0 })
    expect(s.shuffled).toBe(false)
    expect(orderedCards(s).map((c) => c.id)).toEqual([100, 101, 102, 103])
  })
})
