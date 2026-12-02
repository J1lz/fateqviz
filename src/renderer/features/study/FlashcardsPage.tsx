import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react'
import type { SetWithCount } from '../../../shared/dbTypes'
import { cardImageUrl } from '../../../shared/media'
import { useI18n } from '../../i18n'
import type { Strings } from '../../strings'
import { callApi, mapError } from '../sets/draft'
import { ErrorNote } from '../sets/Modal'
import '../sets/sets.css'
import './flashcards.css'
import {
  canNext,
  canPrev,
  cardFaces,
  classifyFlashcardSwipe,
  currentCard,
  flipCard,
  initFlashcards,
  nextCard,
  prevCard,
  toggleShuffle,
  toggleTermFirst,
  updateCardStar,
  type FlashcardsState
} from './flashcardsState'
import { useTts, type TtsNoticeKind } from './useTts'

const STAR_PATH = 'M12 1.5l3 6.9 7.4.7-5.6 4.9 1.7 7.3L12 17.5l-6.5 3.8 1.7-7.3-5.6-4.9 7.4-.7z'

type StudySession = {
  state: FlashcardsState
  seq: number
  dir: 'none' | 'next' | 'prev'
}

export function FlashcardsPage({
  setId,
  defaultShuffle = false,
  ttsVoiceUri = '',
  onBack
}: {
  setId: number
  defaultShuffle?: boolean
  ttsVoiceUri?: string
  onBack: () => void
}) {
  const { lang, t } = useI18n()
  const [set, setSet] = useState<SetWithCount | null>(null)
  const [session, setSession] = useState<StudySession | null>(null)
  const [error, setError] = useState<string | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const defaultShuffleRef = useRef(defaultShuffle)
  defaultShuffleRef.current = defaultShuffle
  const tts = useTts(lang, ttsVoiceUri)
  const handleBack = useCallback(() => {
    tts.stop()
    tts.clearNotice()
    onBack()
  }, [onBack, tts.clearNotice, tts.stop])
  const backRef = useRef(handleBack)
  backRef.current = handleBack

  useEffect(() => {
    void (async () => {
      const [sr, cr] = await Promise.all([
        callApi(window.fateqviz.db.getSet(setId)),
        callApi(window.fateqviz.db.listCards(setId))
      ])
      if (!sr.ok) return setError(mapError(sr.error, t))
      if (!cr.ok) return setError(mapError(cr.error, t))
      setSet(sr.data)
      setSession({ state: initFlashcards(cr.data, { shuffle: defaultShuffleRef.current }), seq: 0, dir: 'none' })
      setError(null)
    })()
  }, [setId, t])

  const state = session?.state ?? null
  const loaded = set !== null && state !== null
  const card = state ? currentCard(state) : null
  const total = state ? state.order.length : 0

  const onFlip = useCallback(() => {
    setSession((cur) => (cur ? { ...cur, state: flipCard(cur.state) } : cur))
  }, [])

  const onPrev = useCallback(() => {
    setSession((cur) => {
      if (!cur) return cur
      const prev = prevCard(cur.state)
      if (prev === cur.state) return cur
      return { state: prev, seq: cur.seq + 1, dir: 'prev' }
    })
  }, [])

  const onNext = useCallback(() => {
    setSession((cur) => {
      if (!cur) return cur
      const next = nextCard(cur.state)
      if (next === cur.state) return cur
      return { state: next, seq: cur.seq + 1, dir: 'next' }
    })
  }, [])

  const touchStartRef = useRef<{ id: number; x: number; y: number } | null>(null)
  const suppressClickUntilRef = useRef(0)

  const onCardTouchStart = useCallback((e: TouchEvent<HTMLDivElement>) => {
    suppressClickUntilRef.current = 0
    if (e.touches.length !== 1) {
      touchStartRef.current = null
      return
    }
    const touch = e.touches[0]
    touchStartRef.current = { id: touch.identifier, x: touch.clientX, y: touch.clientY }
  }, [])

  const onCardTouchEnd = useCallback(
    (e: TouchEvent<HTMLDivElement>) => {
      const start = touchStartRef.current
      touchStartRef.current = null
      if (!start) return
      let match: { clientX: number; clientY: number } | null = null
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === start.id) {
          match = e.changedTouches[i]
          break
        }
      }
      if (!match) return
      const dir = classifyFlashcardSwipe(match.clientX - start.x, match.clientY - start.y)
      if (!dir) return
      suppressClickUntilRef.current = Date.now() + 400
      if (dir === 'next') onNext()
      else onPrev()
    },
    [onNext, onPrev]
  )

  const onCardTouchCancel = useCallback(() => {
    touchStartRef.current = null
  }, [])

  const onCardClick = useCallback(() => {
    if (suppressClickUntilRef.current > 0) {
      const until = suppressClickUntilRef.current
      suppressClickUntilRef.current = 0
      if (Date.now() <= until) return
    }
    onFlip()
  }, [onFlip])

  const onShuffle = useCallback(() => {
    setSession((cur) => (cur ? { state: toggleShuffle(cur.state), seq: cur.seq + 1, dir: 'none' } : cur))
  }, [])

  const onFrontSide = useCallback(() => {
    setSession((cur) => (cur ? { state: toggleTermFirst(cur.state), seq: cur.seq + 1, dir: 'none' } : cur))
  }, [])

  const onToggleStar = useCallback(async () => {
    if (!card) return
    const targetId = card.id
    const r = await callApi(window.fateqviz.db.toggleStar(targetId))
    if (!r.ok) {
      setError(mapError(r.error, t))
      return
    }
    setError(null)
    setSession((cur) => (cur ? { ...cur, state: updateCardStar(cur.state, r.data.id, r.data.starred) } : cur))
  }, [card, t])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return
      const target = e.target instanceof HTMLElement ? e.target : null
      const inField = !!target?.closest('input, textarea, select')

      if (e.key === 'Escape') {
        e.preventDefault()
        backRef.current()
        return
      }
      if (inField) return

      if (e.key === 'ArrowRight') {
        e.preventDefault()
        onNext()
        return
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        onPrev()
        return
      }

      // Guard against native <button> or link targets so Space/Enter on toolbar/control buttons never flips the card.
      if (target?.closest('button, a')) return

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) onFlip()
        return
      }
      if (e.key === 'Enter' && target && cardRef.current?.contains(target)) {
        e.preventDefault()
        if (!e.repeat) onFlip()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onFlip, onNext, onPrev])

  const faces = card && state ? cardFaces(card, state.termFirst) : null
  const side = state?.flipped ? 'back' : 'front'
  const sideText = state?.flipped ? t.sideBack : t.sideFront
  const frontIsLong = faces ? faces.prompt.length > 140 : false
  const backIsLong = faces ? faces.answer.length > 140 : false
  const motionClass = session && session.dir !== 'none' ? ` fcard__motion--${session.dir}` : ''
  const imageUrl = card ? cardImageUrl(card.image_path) : null
  const showImageOnFront = Boolean(imageUrl && state && !state.termFirst)
  const showImageOnBack = Boolean(imageUrl && state && state.termFirst)
  const visibleText = faces ? (state?.flipped ? faces.answer : faces.prompt) : ''
  const ttsNoticeText = ttsNoticeMessage(tts.notice, t)

  useEffect(() => {
    tts.stop()
    tts.clearNotice()
  }, [card?.id, state?.flipped, state?.termFirst, state?.shuffled, setId, tts.clearNotice, tts.stop])

  return (
    <div className="stage study-stage page-enter" data-testid="flashcards" data-loaded={loaded}>
      <StudyCorners />
      <div className="stage__body study__body">
        <header className="study__head">
          <div className="study__head-left">
            <button type="button" className="btn" data-testid="btn-study-back" onClick={handleBack}>
              ← {t.studyBack}
            </button>
          </div>
          <div className="study__heading">
            <Star className="stage__star" />
            <h1 className="study__title" data-testid="study-heading">{t.studyHeading}</h1>
            <Star className="stage__star" />
          </div>
          <div className="study__head-right">
            {state && total > 0 && (
              <span className="study__progress" data-testid="study-progress">
                {state.index + 1} / {total}
              </span>
            )}
          </div>
        </header>

        <div className="stage__rule" aria-hidden="true">
          <Star className="stage__rule-star" />
        </div>

        {error && <ErrorNote text={error} />}

        {!loaded && error && (
          <div className="empty" data-testid="study-load-error">
            <p className="empty__title">{t.loadErrorTitle}</p>
            <p>{t.loadErrorHint}</p>
            <button type="button" className="btn btn--primary" onClick={handleBack}>
              ← {t.studyBack}
            </button>
          </div>
        )}

        {loaded && total === 0 && (
          <div className="empty" data-testid="study-empty">
            <p className="empty__title">{t.noCards}</p>
            <button type="button" className="btn btn--primary" onClick={handleBack}>
              ← {t.studyBack}
            </button>
          </div>
        )}

        {loaded && session && state && card && faces && (
          <>
            <div className="study__toolbar">
              <p className="study__set-title" data-testid="study-set-title">{set.title}</p>
              <div className="study__toggles">
                <button
                  type="button"
                  className={`pill${state.shuffled ? ' pill--active' : ''}`}
                  data-testid="btn-shuffle"
                  aria-pressed={state.shuffled}
                  onClick={onShuffle}
                >
                  <ShuffleIcon />
                  <span>{t.shuffle}</span>
                </button>
                <button
                  type="button"
                  className={`pill${!state.termFirst ? ' pill--active' : ''}`}
                  data-testid="btn-front-side"
                  aria-pressed={!state.termFirst}
                  onClick={onFrontSide}
                >
                  <SwapIcon />
                  <span>{t.definitionFirst}</span>
                </button>
              </div>
            </div>

            <div className="sr-only" aria-live="polite" data-testid="study-live">
              {`${t.card} ${state.index + 1} / ${total}, ${sideText}`}
            </div>

            <div className="study__arena">
              <div className="fcard-stack">
                {total > 1 && <div className="fcard-backing" aria-hidden="true" />}
                <div
                  ref={cardRef}
                  role="button"
                  tabIndex={0}
                  className={`fcard${state.flipped ? ' fcard--flipped' : ''}`}
                  data-testid="flashcard"
                  data-side={side}
                  aria-label={`${t.flipCard}: ${sideText}`}
                  onClick={onCardClick}
                  onTouchStart={onCardTouchStart}
                  onTouchEnd={onCardTouchEnd}
                  onTouchCancel={onCardTouchCancel}
                >
                  <div key={session.seq} className={`fcard__motion${motionClass}`}>
                    <div
                      className={`fcard__rotator${state.flipped ? ' fcard__rotator--flipped' : ''}`}
                      data-testid="flashcard-rotator"
                    >
                      <div className="fcard__face fcard__face--front" aria-hidden={state.flipped}>
                        <div className="fcard__inner">
                          <div className="fcard__front-bar">
                            <span className="fcard__badge" data-testid={!state.flipped ? 'flashcard-side' : undefined}>
                              {t.sideFront}
                            </span>
                            <span className="fcard__kind" data-testid={!state.flipped ? 'flashcard-kind' : undefined}>
                              {state.termFirst ? t.term : t.definition}
                            </span>
                          </div>
                          <div className={`fcard__body${showImageOnFront ? ' fcard__body--with-image' : ''}`}>
                            {showImageOnFront && imageUrl && (
                              <div className="fcard__media">
                                <img
                                  className="fcard__image"
                                  data-testid={!state.flipped ? 'flashcard-image' : undefined}
                                  src={imageUrl}
                                  alt={`${t.cardImageAlt}: ${card.term}`}
                                />
                              </div>
                            )}
                            <p
                              className={`fcard__text${frontIsLong ? ' fcard__text--long' : ''}${showImageOnFront ? ' fcard__text--with-image' : ''}`}
                              data-testid={!state.flipped ? 'flashcard-text' : undefined}
                            >
                              {faces.prompt}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="fcard__face fcard__face--back" aria-hidden={!state.flipped}>
                        <div className="fcard__inner">
                          <div
                            className="fcard__back-head"
                            data-testid={state.flipped ? 'flashcard-back-header' : undefined}
                          >
                            <p
                              className="fcard__front-title"
                              data-testid={state.flipped ? 'flashcard-front-title' : undefined}
                            >
                              {faces.prompt}
                            </p>
                            <span
                              className="fcard__badge fcard__badge--back"
                              data-testid={state.flipped ? 'flashcard-side' : undefined}
                            >
                              {t.sideBack}
                            </span>
                          </div>
                          <div className={`fcard__body${showImageOnBack ? ' fcard__body--with-image' : ''}`}>
                            {showImageOnBack && imageUrl && (
                              <div className="fcard__media">
                                <img
                                  className="fcard__image"
                                  data-testid={state.flipped ? 'flashcard-image' : undefined}
                                  src={imageUrl}
                                  alt={`${t.cardImageAlt}: ${card.term}`}
                                />
                              </div>
                            )}
                            <p
                              className={`fcard__text fcard__text--back${backIsLong ? ' fcard__text--long' : ''}${showImageOnBack ? ' fcard__text--with-image' : ''}`}
                              data-testid={state.flipped ? 'flashcard-text' : undefined}
                            >
                              {faces.answer}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="study__controls">
              <button
                type="button"
                className="btn study__nav-btn"
                data-testid="btn-prev"
                disabled={!canPrev(state)}
                onClick={onPrev}
              >
                ← {t.prevCard}
              </button>
              <button
                type="button"
                className={`btn study__star-btn${card.starred === 1 ? ' study__star-btn--active' : ''}`}
                data-testid="btn-star"
                aria-pressed={card.starred === 1}
                onClick={() => void onToggleStar()}
              >
                <svg className="study__star-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d={STAR_PATH} />
                </svg>
                <span>{t.star}</span>
              </button>
              <button
                type="button"
                className={`btn study__speak-btn${tts.speaking ? ' study__speak-btn--active' : ''}`}
                data-testid="btn-speak"
                aria-pressed={tts.speaking}
                aria-label={tts.speaking ? t.stopSpeaking : t.speak}
                onClick={() => tts.speak(visibleText)}
              >
                <SpeakerIcon speaking={tts.speaking} />
                <span>{tts.speaking ? t.stopSpeaking : t.speak}</span>
              </button>
              <button
                type="button"
                className="btn btn--primary study__nav-btn"
                data-testid="btn-next"
                disabled={!canNext(state)}
                onClick={onNext}
              >
                {t.nextCard} →
              </button>
            </div>

            {ttsNoticeText && (
              <p className="study__tts-notice" role="status" data-testid="tts-notice">
                <TtsNoticeIcon label={t.ttsNoticeIcon} />
                <span>{ttsNoticeText}</span>
              </p>
            )}

            <p className="study__hint" data-testid="study-hint">{t.studyKeysHint}</p>
          </>
        )}
      </div>
    </div>
  )
}

function ttsNoticeMessage(kind: TtsNoticeKind | null, t: Strings): string | null {
  if (kind === 'unsupported') return t.ttsErrUnsupported
  if (kind === 'no-voices') return t.ttsErrNoVoices
  if (kind === 'missing-ru-voice') return t.ttsErrMissingRuVoice
  if (kind === 'missing-en-voice') return t.ttsErrMissingEnVoice
  return null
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

function ShuffleIcon() {
  return (
    <svg className="study__pill-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M3 6h3.5l7 8H17M14.5 11.5L17 14l-2.5 2.5M3 14h3.5l2-2.3M11.5 8.3l2-2.3H17M14.5 3.5L17 6l-2.5 2.5" />
    </svg>
  )
}

function SwapIcon() {
  return (
    <svg className="study__pill-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M4 7h12M13 4l3 3-3 3M16 13H4M7 10l-3 3 3 3" />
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

function StudyCorners() {
  return (
    <>
      <Ribbon className="orn--tl orn--gold" />
      <Ribbon className="orn--tr orn--rose" />
      <Ribbon className="orn--bl orn--rose" />
      <Ticket className="orn--br orn--gold" />
    </>
  )
}
