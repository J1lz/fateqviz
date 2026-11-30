import type { Lang } from './plural'

export type ThemeMode = 'light' | 'dark'

export interface AppSettings {
  theme: ThemeMode
  language: Lang
  defaultShuffle: boolean
  ttsVoiceUri: string
  reducedMotion: boolean
}

export type SettingsPatch = Partial<AppSettings>

export const SETTING_KEYS = {
  theme: 'theme',
  language: 'language',
  defaultShuffle: 'defaultShuffle',
  ttsVoiceUri: 'ttsVoiceUri',
  reducedMotion: 'reducedMotion'
} as const

export const MAX_TTS_VOICE_URI = 300

export function defaultSettings(fallbackLang: Lang): AppSettings {
  return {
    theme: 'light',
    language: fallbackLang,
    defaultShuffle: false,
    ttsVoiceUri: '',
    reducedMotion: false
  }
}

export function parseSettings(raw: Record<string, string>, fallbackLang: Lang): AppSettings {
  const defaults = defaultSettings(fallbackLang)
  const rawTheme = raw[SETTING_KEYS.theme]
  const theme: ThemeMode = rawTheme === 'dark' || rawTheme === 'light' ? rawTheme : defaults.theme

  const rawLang = raw[SETTING_KEYS.language]
  const language: Lang = rawLang === 'ru' || rawLang === 'en' ? rawLang : defaults.language

  const rawShuffle = raw[SETTING_KEYS.defaultShuffle]
  const defaultShuffle =
    rawShuffle === '1' ? true : rawShuffle === '0' ? false : defaults.defaultShuffle

  const rawVoice = raw[SETTING_KEYS.ttsVoiceUri]
  let ttsVoiceUri = defaults.ttsVoiceUri
  if (typeof rawVoice === 'string') {
    const trimmed = rawVoice.trim()
    if (trimmed.length <= MAX_TTS_VOICE_URI) {
      ttsVoiceUri = trimmed
    }
  }

  const rawReduced = raw[SETTING_KEYS.reducedMotion]
  const reducedMotion =
    rawReduced === '1' ? true : rawReduced === '0' ? false : defaults.reducedMotion

  return { theme, language, defaultShuffle, ttsVoiceUri, reducedMotion }
}

export function serializeSettingsPatch(patch: SettingsPatch): Record<string, string> {
  const out: Record<string, string> = {}
  if (patch.theme !== undefined) out[SETTING_KEYS.theme] = patch.theme
  if (patch.language !== undefined) out[SETTING_KEYS.language] = patch.language
  if (patch.defaultShuffle !== undefined) out[SETTING_KEYS.defaultShuffle] = patch.defaultShuffle ? '1' : '0'
  if (patch.ttsVoiceUri !== undefined) out[SETTING_KEYS.ttsVoiceUri] = patch.ttsVoiceUri.trim()
  if (patch.reducedMotion !== undefined) out[SETTING_KEYS.reducedMotion] = patch.reducedMotion ? '1' : '0'
  return out
}
