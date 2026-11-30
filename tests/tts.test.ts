import { describe, expect, it } from 'vitest'
import { detectTextLang, selectVoiceForText, type TtsVoiceInfo } from '../src/shared/tts'

describe('detectTextLang', () => {
  it('detects Russian Cyrillic text', () => {
    expect(detectTextLang('Привет, мир!')).toBe('ru-RU')
    expect(detectTextLang('Закон сохранения импульса')).toBe('ru-RU')
  })

  it('detects English Latin text', () => {
    expect(detectTextLang('Momentum conservation law')).toBe('en-US')
    expect(detectTextLang('Hello world 2026')).toBe('en-US')
  })

  it('handles mixed Cyrillic and Latin strings using letter counts', () => {
    expect(detectTextLang('Тест OK')).toBe('ru-RU') // 4 Cyrillic vs 2 Latin
    expect(detectTextLang('АБ AB')).toBe('ru-RU') // tie: Cyrillic >= Latin -> ru-RU
    expect(detectTextLang('Formula Ф')).toBe('en-US') // 7 Latin vs 1 Cyrillic
  })

  it('uses fallbackLang for digits, punctuation, or empty strings', () => {
    expect(detectTextLang('12345 + 678 = ?')).toBe('en-US')
    expect(detectTextLang('12345 + 678 = ?', 'en')).toBe('en-US')
    expect(detectTextLang('12345 + 678 = ?', 'ru')).toBe('ru-RU')
    expect(detectTextLang('   ', 'ru')).toBe('ru-RU')
  })
})

describe('selectVoiceForText', () => {
  const voices: TtsVoiceInfo[] = [
    { voiceURI: 'remote-ru', name: 'Remote RU', lang: 'ru-RU', localService: false },
    { voiceURI: 'prefix-ru', name: 'Generic RU', lang: 'ru', localService: true },
    { voiceURI: 'local-ru', name: 'Microsoft Irina', lang: 'ru_RU', localService: true },
    { voiceURI: 'en-gb-local', name: 'Microsoft Hazel', lang: 'en-GB', localService: true },
    { voiceURI: 'en-us-remote', name: 'Cloud EN', lang: 'en-US', localService: false },
    { voiceURI: 'en-us-local', name: 'Microsoft Zira', lang: 'en-US', localService: true }
  ]

  it('prefers exact locale with localService for Russian text (including underscore lang tags)', () => {
    const res = selectVoiceForText('Привет, друг!', voices)
    expect(res.status).toBe('ok')
    expect(res.lang).toBe('ru-RU')
    expect(res.voice?.voiceURI).toBe('local-ru')
  })

  it('falls back to exact remote locale, then local prefix, then remote prefix', () => {
    const remoteExact = selectVoiceForText('Привет', [
      { voiceURI: 'prefix-local', name: 'Generic RU', lang: 'ru', localService: true },
      { voiceURI: 'exact-remote', name: 'Cloud RU', lang: 'ru-RU', localService: false }
    ])
    expect(remoteExact.voice?.voiceURI).toBe('exact-remote')

    const localPrefix = selectVoiceForText('Привет', [
      { voiceURI: 'prefix-remote', name: 'Cloud RU', lang: 'ru-BY', localService: false },
      { voiceURI: 'prefix-local', name: 'Local RU', lang: 'ru', localService: true }
    ])
    expect(localPrefix.voice?.voiceURI).toBe('prefix-local')
  })

  it('selects exact local English voice for English text', () => {
    const res = selectVoiceForText('Hello world', voices)
    expect(res.status).toBe('ok')
    expect(res.lang).toBe('en-US')
    expect(res.voice?.voiceURI).toBe('en-us-local')
  })

  it('respects preferredVoiceUri when present and falls back when absent', () => {
    const preferred = selectVoiceForText('Hello world', voices, { preferredVoiceUri: 'en-gb-local' })
    expect(preferred.status).toBe('ok')
    expect(preferred.voice?.voiceURI).toBe('en-gb-local')

    const missingPref = selectVoiceForText('Привет', voices, { preferredVoiceUri: 'non-existent' })
    expect(missingPref.status).toBe('ok')
    expect(missingPref.voice?.voiceURI).toBe('local-ru')
  })

  it('returns missing-lang-voice when no voice matches the detected language', () => {
    const enOnly: TtsVoiceInfo[] = [
      { voiceURI: 'en-us-local', name: 'Microsoft David', lang: 'en-US', localService: true }
    ]
    const ruRes = selectVoiceForText('Русский текст', enOnly)
    expect(ruRes).toEqual({ lang: 'ru-RU', voice: null, status: 'missing-lang-voice' })

    const ruOnly: TtsVoiceInfo[] = [
      { voiceURI: 'ru-local', name: 'Microsoft Irina', lang: 'ru-RU', localService: true }
    ]
    const enRes = selectVoiceForText('English text', ruOnly)
    expect(enRes).toEqual({ lang: 'en-US', voice: null, status: 'missing-lang-voice' })
  })

  it('returns no-voices when the voice list is empty', () => {
    expect(selectVoiceForText('Привет', [])).toEqual({
      lang: 'ru-RU',
      voice: null,
      status: 'no-voices'
    })
    expect(selectVoiceForText('12345', [], { fallbackLang: 'en' })).toEqual({
      lang: 'en-US',
      voice: null,
      status: 'no-voices'
    })
  })
})
