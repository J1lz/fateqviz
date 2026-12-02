import type { Result } from './dbTypes'

export type TtsLang = 'ru-RU' | 'en-US'
export type TtsFallbackLang = 'ru' | 'en'
export type TtsSelectionStatus = 'ok' | 'no-voices' | 'missing-lang-voice'

export interface TtsVoiceInfo {
  voiceURI: string
  name: string
  lang: string
  localService?: boolean
  default?: boolean
}

export interface TtsSpeakInput {
  text: string
  lang: TtsLang
  voiceUri?: string | null
}

export interface TtsApi {
  getVoices(): Promise<Result<TtsVoiceInfo[]>>
  speak(input: TtsSpeakInput): Promise<Result<true>>
  stop(): Promise<Result<true>>
}

export interface SelectVoiceOptions {
  preferredVoiceUri?: string | null
  fallbackLang?: TtsFallbackLang
}

export interface TtsVoiceSelection {
  lang: TtsLang
  voice: TtsVoiceInfo | null
  status: TtsSelectionStatus
}

const CYRILLIC_RE = /[\u0400-\u04FF]/g
const LATIN_RE = /[A-Za-z]/g

export function normalizeLangTag(tag: string): string {
  return tag.trim().replace(/_/g, '-').toLowerCase()
}

export function detectTextLang(text: string, fallbackLang: TtsFallbackLang = 'en'): TtsLang {
  const cyrillic = text.match(CYRILLIC_RE)?.length ?? 0
  const latin = text.match(LATIN_RE)?.length ?? 0
  if (cyrillic > 0 && cyrillic >= latin) return 'ru-RU'
  if (latin > 0 && latin > cyrillic) return 'en-US'
  return fallbackLang === 'ru' ? 'ru-RU' : 'en-US'
}

function voiceRank(voice: TtsVoiceInfo, targetExact: string, targetPrefix: string): number {
  const norm = normalizeLangTag(voice.lang)
  const isExact = norm === targetExact
  const isPrefix = norm === targetPrefix || norm.startsWith(`${targetPrefix}-`)
  if (!isExact && !isPrefix) return -1
  const local = voice.localService === true
  const isDefault = voice.default === true ? 1 : 0
  if (isExact && local) return 8 + isDefault
  if (isExact) return 6 + isDefault
  if (local) return 4 + isDefault
  return 2 + isDefault
}

export function selectVoiceForText(
  text: string,
  voices: readonly TtsVoiceInfo[],
  options: SelectVoiceOptions = {}
): TtsVoiceSelection {
  const lang = detectTextLang(text, options.fallbackLang)
  if (voices.length === 0) {
    return { lang, voice: null, status: 'no-voices' }
  }

  if (options.preferredVoiceUri) {
    const preferred = voices.find((v) => v.voiceURI === options.preferredVoiceUri)
    if (preferred) {
      return { lang, voice: preferred, status: 'ok' }
    }
  }

  const targetExact = normalizeLangTag(lang)
  const targetPrefix = targetExact.split('-')[0]

  let best: TtsVoiceInfo | null = null
  let bestScore = -1
  for (const v of voices) {
    const score = voiceRank(v, targetExact, targetPrefix)
    if (score > bestScore) {
      bestScore = score
      best = v
    }
  }

  if (!best) {
    return { lang, voice: null, status: 'missing-lang-voice' }
  }
  return { lang, voice: best, status: 'ok' }
}
