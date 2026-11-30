import { useCallback, useEffect, useRef, useState } from 'react'
import { selectVoiceForText, type TtsFallbackLang } from '../../../shared/tts'

export type TtsNoticeKind = 'unsupported' | 'no-voices' | 'missing-ru-voice' | 'missing-en-voice'

export interface UseTtsResult {
  supported: boolean
  speaking: boolean
  notice: TtsNoticeKind | null
  speak: (text: string) => void
  stop: () => void
  clearNotice: () => void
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
  const supported = hasSpeechSynthesis()
  const [speaking, setSpeaking] = useState(false)
  const [notice, setNotice] = useState<TtsNoticeKind | null>(null)
  const voicesRef = useRef<SpeechSynthesisVoice[]>([])
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null)
  const speakingRef = useRef(false)
  speakingRef.current = speaking

  useEffect(() => {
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
  }, [supported])

  const stop = useCallback(() => {
    activeUtteranceRef.current = null
    setSpeaking(false)
    if (!supported) return
    try {
      window.speechSynthesis.cancel()
    } catch {
      // Ignore cancellation failure.
    }
  }, [supported])

  const clearNotice = useCallback(() => {
    setNotice(null)
  }, [])

  const speak = useCallback(
    (rawText: string) => {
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
    [fallbackLang, preferredVoiceUri, stop, supported]
  )

  return { supported, speaking, notice, speak, stop, clearNotice }
}
