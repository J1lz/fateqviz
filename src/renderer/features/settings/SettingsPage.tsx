import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { AppSettings, SettingsPatch } from '../../../shared/settings'
import type { TtsApi, TtsVoiceInfo } from '../../../shared/tts'
import { useI18n } from '../../i18n'
import type { Strings } from '../../strings'
import { ErrorNote } from '../sets/Modal'
import '../sets/sets.css'
import '../study/flashcards.css'
import { useTts, type TtsNoticeKind } from '../study/useTts'
import './settings.css'

const STAR_PATH = 'M12 1.5l3 6.9 7.4.7-5.6 4.9 1.7 7.3L12 17.5l-6.5 3.8 1.7-7.3-5.6-4.9 7.4-.7z'

interface VoiceOption {
  voiceURI: string
  name: string
  lang: string
}

function getNativeTts(): TtsApi | null {
  if (typeof window === 'undefined') return null
  const api = (window as { fateqviz?: { tts?: TtsApi } }).fateqviz
  return api?.tts ?? null
}

function dedupeVoiceOptions(raw: readonly Pick<TtsVoiceInfo, 'voiceURI' | 'name' | 'lang'>[]): VoiceOption[] {
  const seen = new Set<string>()
  const list: VoiceOption[] = []
  for (const v of raw) {
    if (!v.voiceURI || seen.has(v.voiceURI)) continue
    seen.add(v.voiceURI)
    list.push({ voiceURI: v.voiceURI, name: v.name || v.voiceURI, lang: v.lang || '' })
  }
  return list
}

function readSystemVoices(): VoiceOption[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !window.speechSynthesis) {
    return []
  }
  try {
    return dedupeVoiceOptions(window.speechSynthesis.getVoices())
  } catch {
    return []
  }
}

function ttsNoticeMessage(kind: TtsNoticeKind | null, t: Strings): string | null {
  if (kind === 'unsupported') return t.ttsErrUnsupported
  if (kind === 'no-voices') return t.ttsErrNoVoices
  if (kind === 'missing-ru-voice') return t.ttsErrMissingRuVoice
  if (kind === 'missing-en-voice') return t.ttsErrMissingEnVoice
  return null
}

export function SettingsPage({
  settings,
  loaded,
  saveError,
  onUpdate,
  onBack
}: {
  settings: AppSettings
  loaded: boolean
  saveError: string | null
  onUpdate: (patch: SettingsPatch) => Promise<void>
  onBack: () => void
}) {
  const { lang, t } = useI18n()
  const [voices, setVoices] = useState<VoiceOption[]>(() => (getNativeTts() ? [] : readSystemVoices()))
  const tts = useTts(lang, settings.ttsVoiceUri)
  const voiceSelectId = useId()
  const themeLabelId = useId()
  const langLabelId = useId()
  const shuffleLabelId = useId()
  const motionLabelId = useId()

  const handleBack = useCallback(() => {
    tts.stop()
    tts.clearNotice()
    onBack()
  }, [onBack, tts.clearNotice, tts.stop])

  const backRef = useRef(handleBack)
  backRef.current = handleBack

  useEffect(() => {
    const nativeTts = getNativeTts()
    if (nativeTts) {
      let active = true
      void nativeTts
        .getVoices()
        .then((res) => {
          if (active && res.ok) {
            setVoices(dedupeVoiceOptions(res.data))
          }
        })
        .catch(() => {})
      return () => {
        active = false
      }
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !window.speechSynthesis) {
      return
    }
    const synth = window.speechSynthesis
    const syncVoices = () => setVoices(readSystemVoices())
    syncVoices()
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', syncVoices)
    }
    return () => {
      if (typeof synth.removeEventListener === 'function') {
        synth.removeEventListener('voiceschanged', syncVoices)
      }
    }
  }, [])

  useEffect(() => {
    tts.stop()
    tts.clearNotice()
  }, [settings.ttsVoiceUri, settings.language, tts.clearNotice, tts.stop])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key !== 'Escape') return
      const target = e.target instanceof HTMLElement ? e.target : null
      if (target?.tagName === 'SELECT') return
      e.preventDefault()
      backRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const hasSavedMissingVoice = useMemo(() => {
    if (!settings.ttsVoiceUri) return false
    return !voices.some((v) => v.voiceURI === settings.ttsVoiceUri)
  }, [settings.ttsVoiceUri, voices])

  const ttsNoticeText = ttsNoticeMessage(tts.notice, t)

  return (
    <div className="stage study-stage settings-stage page-enter" data-testid="settings" data-loaded={loaded}>
      <SettingsCorners />
      <div className="stage__body settings__body">
        <header className="study__head">
          <div className="study__head-left">
            <button type="button" className="btn" data-testid="btn-settings-back" onClick={handleBack}>
              ← {t.back}
            </button>
          </div>
          <div className="study__heading">
            <Star className="stage__star" />
            <h1 className="study__title" data-testid="settings-heading">{t.settingsHeading}</h1>
            <Star className="stage__star" />
          </div>
          <div className="study__head-right">
            <span className="settings__hint-pill">{t.settingsKeysHint}</span>
          </div>
        </header>

        <div className="stage__rule" aria-hidden="true">
          <Star className="stage__rule-star" />
        </div>

        {saveError && <ErrorNote text={saveError} testid="settings-error" />}

        <div className="stage__scroll settings__scroll">
          <section className="settings-panel">
            <h2 className="settings-panel__title">{t.settingsSectionAppearance}</h2>

            <div className="settings-row">
              <div className="settings-row__info">
                <span id={themeLabelId} className="settings-row__label">{t.settingsThemeLabel}</span>
                <p className="settings-row__hint">{t.settingsThemeHint}</p>
              </div>
              <div className="settings-row__control settings-pills" role="group" aria-labelledby={themeLabelId}>
                <button
                  type="button"
                  className={`pill${settings.theme === 'light' ? ' pill--active' : ''}`}
                  data-testid="settings-theme-light"
                  aria-pressed={settings.theme === 'light'}
                  onClick={() => void onUpdate({ theme: 'light' })}
                >
                  <SunIcon />
                  <span>{t.settingsThemeLight}</span>
                </button>
                <button
                  type="button"
                  className={`pill${settings.theme === 'dark' ? ' pill--active' : ''}`}
                  data-testid="settings-theme-dark"
                  aria-pressed={settings.theme === 'dark'}
                  onClick={() => void onUpdate({ theme: 'dark' })}
                >
                  <MoonIcon />
                  <span>{t.settingsThemeDark}</span>
                </button>
              </div>
            </div>

            <div className="settings-row">
              <div className="settings-row__info">
                <span id={langLabelId} className="settings-row__label">{t.settingsLangLabel}</span>
                <p className="settings-row__hint">{t.settingsLangHint}</p>
              </div>
              <div className="settings-row__control settings-pills" role="group" aria-labelledby={langLabelId}>
                <button
                  type="button"
                  className={`pill${settings.language === 'en' ? ' pill--active' : ''}`}
                  data-testid="settings-lang-en"
                  aria-pressed={settings.language === 'en'}
                  onClick={() => void onUpdate({ language: 'en' })}
                >
                  <span>{t.settingsLangEn}</span>
                </button>
                <button
                  type="button"
                  className={`pill${settings.language === 'ru' ? ' pill--active' : ''}`}
                  data-testid="settings-lang-ru"
                  aria-pressed={settings.language === 'ru'}
                  onClick={() => void onUpdate({ language: 'ru' })}
                >
                  <span>{t.settingsLangRu}</span>
                </button>
              </div>
            </div>
          </section>

          <section className="settings-panel">
            <h2 className="settings-panel__title">{t.settingsSectionStudy}</h2>

            <div className="settings-row">
              <div className="settings-row__info">
                <span id={shuffleLabelId} className="settings-row__label">{t.settingsShuffleLabel}</span>
                <p className="settings-row__hint">{t.settingsShuffleHint}</p>
              </div>
              <div className="settings-row__control">
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.defaultShuffle}
                  aria-labelledby={shuffleLabelId}
                  className={`settings-switch${settings.defaultShuffle ? ' settings-switch--on' : ''}`}
                  data-testid="settings-default-shuffle"
                  onClick={() => void onUpdate({ defaultShuffle: !settings.defaultShuffle })}
                >
                  <SwitchIcon on={settings.defaultShuffle} />
                  <span>{settings.defaultShuffle ? t.settingsSwitchOn : t.settingsSwitchOff}</span>
                </button>
              </div>
            </div>

            <div className="settings-row">
              <div className="settings-row__info">
                <span id={motionLabelId} className="settings-row__label">{t.settingsMotionLabel}</span>
                <p className="settings-row__hint">{t.settingsMotionHint}</p>
              </div>
              <div className="settings-row__control">
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.reducedMotion}
                  aria-labelledby={motionLabelId}
                  className={`settings-switch${settings.reducedMotion ? ' settings-switch--on' : ''}`}
                  data-testid="settings-reduced-motion"
                  onClick={() => void onUpdate({ reducedMotion: !settings.reducedMotion })}
                >
                  <SwitchIcon on={settings.reducedMotion} />
                  <span>{settings.reducedMotion ? t.settingsSwitchOn : t.settingsSwitchOff}</span>
                </button>
              </div>
            </div>
          </section>

          <section className="settings-panel">
            <h2 className="settings-panel__title">{t.settingsSectionSpeech}</h2>

            <div className="settings-tts">
              <div className="settings-tts__info">
                <label htmlFor={voiceSelectId} className="settings-row__label">{t.settingsTtsVoiceLabel}</label>
                <p className="settings-row__hint">{t.settingsTtsVoiceHint}</p>
              </div>

              <div className="settings-tts__controls">
                <select
                  id={voiceSelectId}
                  className="settings-tts__select"
                  data-testid="settings-tts-voice"
                  aria-label={t.settingsTtsVoiceLabel}
                  value={settings.ttsVoiceUri}
                  onChange={(e) => void onUpdate({ ttsVoiceUri: e.target.value })}
                >
                  <option value="">{t.settingsTtsAuto}</option>
                  {hasSavedMissingVoice && (
                    <option value={settings.ttsVoiceUri}>
                      {t.settingsTtsMissing.replace('{uri}', settings.ttsVoiceUri)}
                    </option>
                  )}
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.lang ? `${v.name} (${v.lang})` : v.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className={`btn settings-tts__test${tts.speaking ? ' study__speak-btn--active' : ''}`}
                  data-testid="btn-settings-tts-test"
                  aria-pressed={tts.speaking}
                  onClick={() => tts.speak(t.settingsTtsSample)}
                >
                  <SpeakerIcon speaking={tts.speaking} />
                  <span>{tts.speaking ? t.stopSpeaking : t.settingsTtsTest}</span>
                </button>
              </div>

              {voices.length === 0 && (
                <p className="settings-tts__empty">{t.settingsTtsNoVoicesHint}</p>
              )}

              {ttsNoticeText && (
                <p className="study__tts-notice" role="status" data-testid="tts-notice">
                  <TtsNoticeIcon label={t.ttsNoticeIcon} />
                  <span>{ttsNoticeText}</span>
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

function SunIcon() {
  return (
    <svg className="settings-pill__icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle cx="10" cy="10" r="3.6" />
      <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg className="settings-pill__icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M14.5 12.6A5.8 5.8 0 0 1 7.4 5.5a5.9 5.9 0 1 0 7.1 7.1z" />
    </svg>
  )
}

function SwitchIcon({ on }: { on: boolean }) {
  return (
    <svg className="settings-switch__icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      {on ? <path d="M4 10.5l4 4 8-8.5" /> : <circle cx="10" cy="10" r="4.5" />}
    </svg>
  )
}

function SpeakerIcon({ speaking }: { speaking: boolean }) {
  return (
    <svg className="study__speak-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path className="study__speak-cone" d="M4 9.5h4.2L13 5.5v13l-4.8-4H4z" />
      <path d="M16.2 9.2a4 4 0 0 1 0 5.6" />
      {speaking && <path d="M18.8 6.6a7.6 7.6 0 0 1 0 10.8" />}
    </svg>
  )
}

function TtsNoticeIcon({ label }: { label: string }) {
  return (
    <svg className="study__tts-icon" viewBox="0 0 20 20" role="img" aria-label={label} focusable="false">
      <circle cx="10" cy="10" r="8" />
      <path d="M10 6.5v4.5M10 13.8h.01" />
    </svg>
  )
}

function Star({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={STAR_PATH} />
    </svg>
  )
}

function Ribbon({ className }: { className: string }) {
  return (
    <svg className={`orn ${className}`} viewBox="0 0 96 64" aria-hidden="true" focusable="false">
      <path className="orn__shade" d="M70 10l14-4-4 12 10 6-16 4z" />
      <path className="orn__shade" d="M22 44l-14 4 6 8-12 4 18 2z" />
      <path className="orn__fill" d="M14 40c18-10 30-2 44-12 10-7 14-16 24-18l4 14c-10 2-14 11-24 18-14 10-26 2-44 12z" />
      <path className="orn__line" d="M22 47c14-7 25-1 37-9M30 37c10-4 18-1 27-7" />
      <g transform="translate(60 38) scale(.62)">
        <path className="orn__star" d={STAR_PATH} />
      </g>
      <g transform="translate(4 14) scale(.5)">
        <path className="orn__star" d={STAR_PATH} />
      </g>
    </svg>
  )
}

function Ticket({ className }: { className: string }) {
  return (
    <svg className={`orn ${className}`} viewBox="0 0 96 64" aria-hidden="true" focusable="false">
      <g transform="rotate(-16 54 34)">
        <path className="orn__fill" d="M24 18h60v9a5 5 0 0 0 0 10v9H24v-9a5 5 0 0 0 0-10z" />
        <path className="orn__dash" d="M32 24h44v16H32z" />
      </g>
      <g transform="translate(2 34) scale(.66)">
        <path className="orn__star" d={STAR_PATH} />
      </g>
    </svg>
  )
}

function SettingsCorners() {
  return (
    <>
      <Ribbon className="orn--tl orn--gold" />
      <Ribbon className="orn--tr orn--rose" />
      <Ticket className="orn--br orn--gold" />
    </>
  )
}
