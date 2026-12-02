import { useCallback, useEffect, useRef, useState } from 'react'
import {
  selectVoiceForText,
  type TtsApi,
  type TtsFallbackLang,
  type TtsVoiceInfo
} from '../../../shared/tts'

export type TtsNoticeKind = 'unsupported' | 'no-voices' | 'missing-ru-voice' | 'missing-en-voice'

export interface UseTtsResult {
  supported: boolean
  speaking: boolean
  notice: TtsNoticeKind | null
  speak: (text: string) => void
  stop: () => void
  clearNotice: () => void
}

export interface NativeTtsControllerState {
  voices: TtsVoiceInfo[]
  speaking: boolean
  notice: TtsNoticeKind | null
  destroyed: boolean
  seq: number
}

export interface NativeTtsController {
  loadVoices: () => Promise<TtsVoiceInfo[]>
  speak: (rawText: string, options: { fallbackLang: TtsFallbackLang; preferredVoiceUri?: string }) => Promise<void>
  stop: () => void
  dispose: () => void
}

export function createNativeTtsController(
  nativeTts: TtsApi,
  callbacks: {
    onSpeakingChange: (speaking: boolean) => void
    onNoticeChange: (notice: TtsNoticeKind | null) => void
  }
): NativeTtsController {
  const state: NativeTtsControllerState = {
    voices: [],
    speaking: false,
    notice: null,
    destroyed: false,
    seq: 0
  }

  const setSpeaking = (next: boolean) => {
    state.speaking = next
    if (!state.destroyed) callbacks.onSpeakingChange(next)
  }

  const setNotice = (next: TtsNoticeKind | null) => {
    state.notice = next
    if (!state.destroyed) callbacks.onNoticeChange(next)
  }

  const stop = () => {
    state.seq += 1
    setSpeaking(false)
    try {
      void nativeTts.stop().catch(() => {})
    } catch {
      // Ignore stop errors.
    }
  }

  const loadVoices = async (): Promise<TtsVoiceInfo[]> => {
    try {
      const res = await nativeTts.getVoices()
      if (!state.destroyed && res && res.ok) {
        state.voices = res.data
        return res.data
      }
    } catch {
      // Ignore native voice enumeration failures.
    }
    return state.voices
  }

  const speak = async (
    rawText: string,
    options: { fallbackLang: TtsFallbackLang; preferredVoiceUri?: string }
  ): Promise<void> => {
    if (state.destroyed) return
    if (state.speaking) {
      stop()
      return
    }
    const text = rawText.trim()
    if (!text) return

    const seq = ++state.seq
    let voicePool = state.voices
    if (voicePool.length === 0) {
      voicePool = await loadVoices()
      if (state.destroyed || state.seq !== seq) return
    }

    const preferred = options.preferredVoiceUri?.trim() || undefined
    const selection = selectVoiceForText(text, voicePool, {
      fallbackLang: options.fallbackLang,
      preferredVoiceUri: preferred
    })

    if (selection.status === 'no-voices') {
      setNotice('no-voices')
      setSpeaking(false)
      return
    }
    if (selection.status === 'missing-lang-voice' || !selection.voice) {
      setNotice(selection.lang === 'ru-RU' ? 'missing-ru-voice' : 'missing-en-voice')
      setSpeaking(false)
      return
    }

    setNotice(null)
    setSpeaking(true)
    try {
      await nativeTts.speak({
        text,
        lang: selection.lang,
        voiceUri: selection.voice.voiceURI
      })
    } catch {
      // Fall through to clear speaking state.
    }
    if (state.destroyed || state.seq !== seq) return
    setSpeaking(false)
  }

  const dispose = () => {
    state.destroyed = true
    state.seq += 1
    state.speaking = false
    try {
      void nativeTts.stop().catch(() => {})
    } catch {
      // Ignore teardown stop failures.
    }
  }

  return { loadVoices, speak, stop, dispose }
}

function getNativeTts(): TtsApi | null {
  if (typeof window === 'undefined') return null
  const api = (window as { fateqviz?: { tts?: TtsApi } }).fateqviz
  return api?.tts ?? null
}

function hasSpeechSynthesis(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    !!window.speechSynthesis &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  )
}

export function useTts(fallbackLang: TtsFallbackLang, preferredVoiceUri?: string): UseTtsResult {
  const nativeTts = getNativeTts()
  const supported = nativeTts !== null || hasSpeechSynthesis()
  const [speaking, setSpeaking] = useState(false)
  const [notice, setNotice] = useState<TtsNoticeKind | null>(null)
  const voicesRef = useRef<SpeechSynthesisVoice[]>([])
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null)
  const nativeControllerRef = useRef<NativeTtsController | null>(null)
  const speakingRef = useRef(false)
  speakingRef.current = speaking

  useEffect(() => {
    if (nativeTts) {
      const controller = createNativeTtsController(nativeTts, {
        onSpeakingChange: setSpeaking,
        onNoticeChange: setNotice
      })
      nativeControllerRef.current = controller
      void controller.loadVoices()
      return () => {
        if (nativeControllerRef.current === controller) {
          nativeControllerRef.current = null
        }
        controller.dispose()
      }
    }

    if (!supported) return
    const synth = window.speechSynthesis
    const loadVoices = () => {
      try {
        voicesRef.current = synth.getVoices()
      } catch {
        voicesRef.current = []
      }
    }
    loadVoices()
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', loadVoices)
    }
    return () => {
      if (typeof synth.removeEventListener === 'function') {
        synth.removeEventListener('voiceschanged', loadVoices)
      }
      activeUtteranceRef.current = null
      try {
        synth.cancel()
      } catch {
        // Ignore teardown cancellation failure.
      }
    }
  }, [nativeTts, supported])

  const stop = useCallback(() => {
    if (nativeTts) {
      const controller = nativeControllerRef.current
      if (controller) {
        controller.stop()
      } else {
        setSpeaking(false)
        void nativeTts.stop().catch(() => {})
      }
      return
    }

    activeUtteranceRef.current = null
    setSpeaking(false)
    if (!supported) return
    try {
      window.speechSynthesis.cancel()
    } catch {
      // Ignore cancellation failure.
    }
  }, [nativeTts, supported])

  const clearNotice = useCallback(() => {
    setNotice(null)
  }, [])

  const speak = useCallback(
    (rawText: string) => {
      if (nativeTts) {
        const controller = nativeControllerRef.current
        if (!controller) return
        void controller.speak(rawText, { fallbackLang, preferredVoiceUri })
        return
      }

      if (speakingRef.current) {
        stop()
        return
      }
      if (!supported) {
        setNotice('unsupported')
        setSpeaking(false)
        return
      }
      const text = rawText.trim()
      if (!text) return

      const synth = window.speechSynthesis
      let liveVoices: SpeechSynthesisVoice[] = []
      try {
        liveVoices = synth.getVoices()
      } catch {
        liveVoices = []
      }
      const voicePool = liveVoices.length > 0 ? liveVoices : voicesRef.current
      const preferred = preferredVoiceUri?.trim() || undefined
      const selection = selectVoiceForText(text, voicePool, {
        fallbackLang,
        preferredVoiceUri: preferred
      })

      if (selection.status === 'no-voices') {
        setNotice('no-voices')
        setSpeaking(false)
        return
      }
      if (selection.status === 'missing-lang-voice' || !selection.voice) {
        setNotice(selection.lang === 'ru-RU' ? 'missing-ru-voice' : 'missing-en-voice')
        setSpeaking(false)
        return
      }

      setNotice(null)
      try {
        synth.cancel()
      } catch {
        // Ignore pre-speak cancel error.
      }

      const utterance = new window.SpeechSynthesisUtterance(text)
      utterance.lang = selection.lang
      const matchedVoice =
        voicePool.find((v) => v.voiceURI === selection.voice!.voiceURI && v.name === selection.voice!.name) ??
        voicePool.find((v) => v.voiceURI === selection.voice!.voiceURI)
      if (matchedVoice) {
        try {
          utterance.voice = matchedVoice
        } catch {
          // Fall back to utterance.lang if the voice object is not a native SpeechSynthesisVoice.
        }
      }

      utterance.onend = () => {
        if (activeUtteranceRef.current === utterance) {
          activeUtteranceRef.current = null
          setSpeaking(false)
        }
      }
      utterance.onerror = () => {
        if (activeUtteranceRef.current === utterance) {
          activeUtteranceRef.current = null
          setSpeaking(false)
        }
      }

      activeUtteranceRef.current = utterance
      setSpeaking(true)
      try {
        synth.speak(utterance)
      } catch {
        activeUtteranceRef.current = null
        setSpeaking(false)
        setNotice('unsupported')
      }
    },
    [fallbackLang, nativeTts, preferredVoiceUri, stop, supported]
  )

  return { supported, speaking, notice, speak, stop, clearNotice }
}
