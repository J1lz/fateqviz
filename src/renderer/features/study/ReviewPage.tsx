import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DueCard, SrsRating } from '../../../shared/dbTypes'
import { formatInterval, previewRatings, SRS_RATINGS } from '../../../shared/srs'
import { useI18n } from '../../i18n'
import { callApi, mapError } from '../sets/draft'
import { ErrorNote } from '../sets/Modal'
import '../sets/sets.css'
import './flashcards.css'
import './review.css'

const STAR_PATH = 'M12 1.5l3 6.9 7.4.7-5.6 4.9 1.7 7.3L12 17.5l-6.5 3.8 1.7-7.3-5.6-4.9 7.4-.7z'

type Phase = 'loading' | 'empty' | 'caughtUp' | 'active' | 'finish'
type RatingStats = Record<SrsRating, number>

const emptyStats = (): RatingStats => ({ 1: 0, 2: 0, 3: 0, 4: 0 })

export function ReviewPage({ setId, onBack }: { setId: number | null; onBack: () => void }) {
  const { lang, t } = useI18n()
  const [phase, setPhase] = useState<Phase>('loading')
  const [queue, setQueue] = useState<DueCard[]>([])
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [previewNow, setPreviewNow] = useState(() => Date.now())
  const [submitting, setSubmitting] = useState(false)
  const [stats, setStats] = useState<RatingStats>(emptyStats)
  const [error, setError] = useState<string | null>(null)
  const backRef = useRef(onBack)
  backRef.current = onBack

  const loadDue = useCallback(async () => {
    setError(null)
    if (setId === null) {
      const [dueRes, sumRes] = await Promise.all([
        callApi(window.fateqviz.db.listDueCards(null)),
        callApi(window.fateqviz.db.getDueSummary())
      ])
      if (!dueRes.ok) {
        setError(mapError(dueRes.error, t))
        setPhase('empty')
        return
      }
      if (!sumRes.ok) {
        setError(mapError(sumRes.error, t))
        setPhase('empty')
        return
      }
      if (dueRes.data.length > 0) {
        setQueue(dueRes.data)
        setIndex(0)
        setRevealed(false)
        setStats(emptyStats())
        setPreviewNow(Date.now())
        setPhase('active')
      } else if (sumRes.data.totalCards > 0) {
        setQueue([])
        setPhase('caughtUp')
      } else {
        setQueue([])
        setPhase('empty')
      }
      return
    }

    const [dueRes, setRes] = await Promise.all([
      callApi(window.fateqviz.db.listDueCards(setId)),
      callApi(window.fateqviz.db.getSet(setId))
    ])
    if (!dueRes.ok) {
      setError(mapError(dueRes.error, t))
      setPhase('empty')
      return
    }
    if (!setRes.ok) {
      setError(mapError(setRes.error, t))
      setPhase('empty')
      return
    }
    if (dueRes.data.length > 0) {
      setQueue(dueRes.data)
      setIndex(0)
      setRevealed(false)
      setStats(emptyStats())
      setPreviewNow(Date.now())
      setPhase('active')
    } else if (setRes.data.card_count > 0) {
      setQueue([])
      setPhase('caughtUp')
    } else {
      setQueue([])
      setPhase('empty')
    }
  }, [setId, t])

  useEffect(() => {
    void loadDue()
  }, [loadDue])

  const startAhead = useCallback(async () => {
    if (submitting) return
    setSubmitting(true)
    setError(null)
    const r = await callApi(window.fateqviz.db.listDueCards(setId, undefined, true))
    setSubmitting(false)
    if (!r.ok) {
      setError(mapError(r.error, t))
      return
    }
    if (r.data.length === 0) {
      setQueue([])
      setPhase('empty')
      return
    }
    setQueue(r.data)
    setIndex(0)
    setRevealed(false)
    setStats(emptyStats())
    setPreviewNow(Date.now())
    setPhase('active')
  }, [setId, submitting, t])

  const card = phase === 'active' ? queue[index] ?? null : null
  const previews = useMemo(() => {
    if (!card) return null
    return previewRatings(card.id, card.card_state, previewNow)
  }, [card, previewNow])

  const onReveal = useCallback(() => {
    if (phase !== 'active' || revealed || submitting) return
    setRevealed(true)
  }, [phase, revealed, submitting])

  const onRate = useCallback(
    async (rating: SrsRating) => {
      if (phase !== 'active' || !revealed || submitting || !card) return
      setSubmitting(true)
      const r = await callApi(window.fateqviz.db.reviewCard(card.id, rating))
      setSubmitting(false)
      if (!r.ok) {
        setError(mapError(r.error, t))
        return
      }
      setError(null)
      setStats((prev) => ({ ...prev, [rating]: prev[rating] + 1 }))
      if (index + 1 < queue.length) {
        setIndex((i) => i + 1)
        setRevealed(false)
        setPreviewNow(Date.now())
      } else {
        setRevealed(false)
        setPhase('finish')
      }
    },
    [card, index, phase, queue.length, revealed, submitting, t]
  )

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
      if (inField || phase !== 'active') return

      if (!revealed) {
        if (target?.closest('button, a')) return
        if (e.key === ' ' || e.code === 'Space' || e.key === 'Enter') {
          e.preventDefault()
          if (!e.repeat) onReveal()
        }
        return
      }

      if (!e.repeat && (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4')) {
        e.preventDefault()
        void onRate(Number(e.key) as SrsRating)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onRate, onReveal, phase, revealed])

  const loaded = phase !== 'loading'
  const backLabel = setId === null ? t.back : t.studyBack
  const totalReviewed = stats[1] + stats[2] + stats[3] + stats[4]
  const promptIsLong = card ? card.term.length > 140 : false
  const answerIsLong = card ? card.definition.length > 140 : false

  const ratingLabels: Record<SrsRating, string> = {
    1: t.reviewAgain,
    2: t.reviewHard,
    3: t.reviewGood,
    4: t.reviewEasy
  }

  return (
    <div className="stage study-stage review-stage page-enter" data-testid="review" data-loaded={loaded}>
      <ReviewCorners />
      <div className="stage__body review__body">
        <header className="study__head">
          <div className="study__head-left">
            <button type="button" className="btn" data-testid="btn-review-back" onClick={onBack}>
              ← {backLabel}
            </button>
          </div>
          <div className="study__heading">
            <Star className="stage__star" />
            <h1 className="study__title" data-testid="review-heading">{t.reviewHeading}</h1>
            <Star className="stage__star" />
          </div>
          <div className="study__head-right">
            {phase === 'active' && queue.length > 0 && (
              <span className="review__progress" data-testid="review-progress">
                {index + 1} / {queue.length}
              </span>
            )}
            {(phase === 'finish' || phase === 'caughtUp') && (
              <span className="review__progress" data-testid="review-progress">
                {t.reviewDoneBadge}
              </span>
            )}
          </div>
        </header>

        <div className="stage__rule" aria-hidden="true">
          <Star className="stage__rule-star" />
        </div>

        {error && <ErrorNote text={error} testid="review-error" />}

        {phase === 'empty' && (
          <div className="review__center">
            <div className="empty" data-testid="review-empty">
              <p className="empty__title">{error ? t.loadErrorTitle : t.noCards}</p>
              {error && <p>{t.loadErrorHint}</p>}
              <button type="button" className="btn btn--primary" data-testid="btn-review-done" onClick={onBack}>
                ← {backLabel}
              </button>
            </div>
          </div>
        )}

        {phase === 'caughtUp' && (
          <div className="review__center">
            <div className="review-summary" data-testid="review-caught-up">
              <div className="review-summary__inner">
                <CheckCircleIcon className="review-summary__icon" />
                <h2 className="review-summary__title">{t.reviewCaughtUpTitle}</h2>
                <p className="review-summary__hint">{t.reviewCaughtUpHint}</p>
                <div className="review-summary__actions">
                  <button
                    type="button"
                    className="btn btn--primary"
                    data-testid="btn-review-ahead"
                    disabled={submitting}
                    onClick={() => void startAhead()}
                  >
                    {t.reviewAheadBtn}
                  </button>
                  <button type="button" className="btn" data-testid="btn-review-done" onClick={onBack}>
                    ← {backLabel}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {phase === 'active' && card && previews && (
          <div className="review__workspace">
            <div className="review__meta">
              <p className="review__set-title" data-testid="review-set-title">{card.set_title}</p>
            </div>

            <div className="review-card" data-testid="review-card" data-card-id={card.id} data-revealed={revealed}>
              <div className="review-card__inner">
                {!revealed ? (
                  <>
                    <div className="review-card__bar">
                      <span className="fcard__badge">{t.sideFront}</span>
                      <span className="fcard__kind">{t.term}</span>
                    </div>
                    <div className="review-card__body">
                      <p className={`review-card__text${promptIsLong ? ' review-card__text--long' : ''}`} data-testid="review-prompt">
                        {card.term}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="review-card__back-head">
                      <p className="review-card__front-title" data-testid="review-prompt">{card.term}</p>
                      <span className="fcard__badge fcard__badge--back">{t.sideBack}</span>
                    </div>
                    <div className="review-card__body">
                      <p
                        className={`review-card__text review-card__text--back${answerIsLong ? ' review-card__text--long' : ''}`}
                        data-testid="review-answer"
                      >
                        {card.definition}
                      </p>
                    </div>
                  </>
                )}
              </div>
            </div>

            {!revealed ? (
              <div className="review__reveal-wrap">
                <button
                  type="button"
                  className="btn btn--primary review__reveal-btn"
                  data-testid="btn-review-reveal"
                  onClick={onReveal}
                >
                  {t.reviewShowAnswer}
                </button>
              </div>
            ) : (
              <div className="review__ratings" role="group" aria-label={t.reviewHeading}>
                {SRS_RATINGS.map((rating) => (
                  <button
                    key={rating}
                    type="button"
                    className={`rate-btn rate-btn--${rating}`}
                    data-testid={`btn-rate-${rating}`}
                    disabled={submitting}
                    onClick={() => void onRate(rating)}
                  >
                    <span className="rate-btn__top">
                      <span className="rate-btn__key">{rating}</span>
                      <RatingIcon rating={rating} />
                    </span>
                    <span className="rate-btn__label">{ratingLabels[rating]}</span>
                    <span className="rate-btn__interval" data-testid={`rate-interval-${rating}`}>
                      {formatInterval(previews[rating].intervalMs, lang)}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <p className="study__hint" data-testid="review-hint">
              {revealed ? t.reviewKeysBack : t.reviewKeysFront}
            </p>
          </div>
        )}

        {phase === 'finish' && (
          <div className="review__center">
            <div className="review-summary" data-testid="review-finish">
              <div className="review-summary__inner">
                <h2 className="review-summary__title">{t.reviewFinishTitle}</h2>
                <div className="review-summary__stats">
                  <div className="review-stat">
                    <span className="review-stat__val" data-testid="review-stat-total">{totalReviewed}</span>
                    <span className="review-stat__label">{t.reviewStatTotal}</span>
                  </div>
                  <div className="review-stat review-stat--again">
                    <span className="review-stat__val" data-testid="review-stat-again">{stats[1]}</span>
                    <span className="review-stat__label">{t.reviewAgain}</span>
                  </div>
                  <div className="review-stat review-stat--hard">
                    <span className="review-stat__val" data-testid="review-stat-hard">{stats[2]}</span>
                    <span className="review-stat__label">{t.reviewHard}</span>
                  </div>
                  <div className="review-stat review-stat--good">
                    <span className="review-stat__val" data-testid="review-stat-good">{stats[3]}</span>
                    <span className="review-stat__label">{t.reviewGood}</span>
                  </div>
                  <div className="review-stat review-stat--easy">
                    <span className="review-stat__val" data-testid="review-stat-easy">{stats[4]}</span>
                    <span className="review-stat__label">{t.reviewEasy}</span>
                  </div>
                </div>
                <div className="review-summary__actions">
                  <button
                    type="button"
                    className="btn btn--primary"
                    data-testid="btn-review-ahead"
                    disabled={submitting}
                    onClick={() => void startAhead()}
                  >
                    {t.reviewAheadBtn}
                  </button>
                  <button type="button" className="btn" data-testid="btn-review-done" onClick={onBack}>
                    ← {backLabel}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function RatingIcon({ rating }: { rating: SrsRating }) {
  if (rating === 1) {
    return (
      <svg className="rate-btn__icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path d="M4.5 10a5.5 5.5 0 1 1 1.6 3.9M4.5 6v4h4" />
      </svg>
    )
  }
  if (rating === 2) {
    return (
      <svg className="rate-btn__icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <circle cx="10" cy="10" r="7" />
        <path d="M10 6.5V10l2.5 1.8" />
      </svg>
    )
  }
  if (rating === 3) {
    return (
      <svg className="rate-btn__icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path d="M4.5 10.5l3.6 3.6 7.4-7.6" />
      </svg>
    )
  }
  return (
    <svg className="rate-btn__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={STAR_PATH} />
    </svg>
  )
}

function CheckCircleIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9.5" />
      <path d="M8 12.5l2.7 2.8 5.5-5.8" />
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

function ReviewCorners() {
  return (
    <>
      <Ribbon className="orn--tl orn--gold" />
      <Ribbon className="orn--tr orn--rose" />
      <Ribbon className="orn--bl orn--rose" />
      <Ticket className="orn--br orn--gold" />
    </>
  )
}
