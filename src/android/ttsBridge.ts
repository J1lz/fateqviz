import { LIMITS, type Result } from '../shared/dbTypes'
import { MAX_TTS_VOICE_URI } from '../shared/settings'
import type { TtsApi, TtsLang, TtsSpeakInput, TtsVoiceInfo } from '../shared/tts'
import { ValidationError, vText } from '../shared/validate'
import { getFateqvizNativePlugin } from './nativePlugin'

export interface AndroidTtsTransport {
  getVoices(): Promise<Result<TtsVoiceInfo[]>>
  speak(input: { text: string; lang: TtsLang; voiceUri: string | null }): Promise<Result<true>>
  stop(): Promise<Result<true>>
}

export function createCapacitorTtsTransport(): AndroidTtsTransport {
  return {
    async getVoices(): Promise<Result<TtsVoiceInfo[]>> {
      try {
        return await getFateqvizNativePlugin().ttsGetVoices()
      } catch {
        return { ok: false, error: 'TTS error' }
      }
    },

    async speak(input: { text: string; lang: TtsLang; voiceUri: string | null }): Promise<Result<true>> {
      try {
        return await getFateqvizNativePlugin().ttsSpeak(input)
      } catch {
        return { ok: false, error: 'TTS error' }
      }
    },

    async stop(): Promise<Result<true>> {
      try {
        return await getFateqvizNativePlugin().ttsStop()
      } catch {
        return { ok: false, error: 'TTS error' }
      }
    }
  }
}

function normalizeError(res: unknown): Result<never> {
  if (
    res &&
    typeof res === 'object' &&
    'ok' in res &&
    (res as { ok?: unknown }).ok === false &&
    'error' in res &&
    typeof (res as { error?: unknown }).error === 'string' &&
    (res as { error: string }).error.length > 0
  ) {
    return { ok: false, error: (res as { error: string }).error }
  }
  return { ok: false, error: 'TTS error' }
}

function normalizeVoices(raw: unknown): TtsVoiceInfo[] | null {
  if (!Array.isArray(raw)) return null
  const seen = new Set<string>()
  const out: TtsVoiceInfo[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Partial<TtsVoiceInfo>
    const voiceURI = typeof rec.voiceURI === 'string' ? rec.voiceURI.trim() : ''
    if (!voiceURI || seen.has(voiceURI)) continue
    seen.add(voiceURI)
    const name = typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : voiceURI
    const lang = typeof rec.lang === 'string' ? rec.lang.trim() : ''
    out.push({
      voiceURI,
      name,
      lang,
      localService: rec.localService !== false,
      default: rec.default === true
    })
  }
  return out
}

function validateSpeakInput(raw: unknown): { text: string; lang: TtsLang; voiceUri: string | null } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('speak input must be an object')
  }
  const obj = raw as Partial<TtsSpeakInput>
  const text = vText(obj.text, LIMITS.text, 'text')
  const lang = obj.lang
  if (lang !== 'en-US' && lang !== 'ru-RU') {
    throw new ValidationError('lang must be en-US or ru-RU')
  }
  let voiceUri: string | null = null
  if (obj.voiceUri !== undefined && obj.voiceUri !== null) {
    if (typeof obj.voiceUri !== 'string') {
      throw new ValidationError('voiceUri must be a string')
    }
    const trimmed = obj.voiceUri.trim()
    if (trimmed.length > MAX_TTS_VOICE_URI) {
      throw new ValidationError(`voiceUri is longer than ${MAX_TTS_VOICE_URI} characters`)
    }
    voiceUri = trimmed.length > 0 ? trimmed : null
  }
  return { text, lang, voiceUri }
}

export function createAndroidTtsApi(
  transport: AndroidTtsTransport = createCapacitorTtsTransport()
): TtsApi {
  return {
    async getVoices(): Promise<Result<TtsVoiceInfo[]>> {
      try {
        const res = await transport.getVoices()
        if (!res || typeof res !== 'object' || res.ok !== true) {
          return normalizeError(res)
        }
        const voices = normalizeVoices(res.data)
        if (!voices) {
          return { ok: false, error: 'TTS error' }
        }
        return { ok: true, data: voices }
      } catch {
        return { ok: false, error: 'TTS error' }
      }
    },

    async speak(input: TtsSpeakInput): Promise<Result<true>> {
      let valid: { text: string; lang: TtsLang; voiceUri: string | null }
      try {
        valid = validateSpeakInput(input)
      } catch (e) {
        if (e instanceof ValidationError) {
          return { ok: false, error: e.message }
        }
        return { ok: false, error: 'TTS error' }
      }

      try {
        const res = await transport.speak(valid)
        if (!res || typeof res !== 'object' || res.ok !== true) {
          return normalizeError(res)
        }
        return { ok: true, data: true }
      } catch {
        return { ok: false, error: 'TTS error' }
      }
    },

    async stop(): Promise<Result<true>> {
      try {
        const res = await transport.stop()
        if (!res || typeof res !== 'object' || res.ok !== true) {
          return normalizeError(res)
        }
        return { ok: true, data: true }
      } catch {
        return { ok: false, error: 'TTS error' }
      }
    }
  }
}
