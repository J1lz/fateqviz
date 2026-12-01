import { useCallback, useEffect, useRef, useState } from 'react'
import type { Card, MatchSessionResult } from '../../../shared/dbTypes'
import {
  buildMatchRound,
  formatMatchTime,
  isMatchPair,
  isNewBestTime,
  MAX_MATCH_PAIRS,
  MIN_MATCH_CARDS,
  MISMATCH_PENALTY_MS,
  type MatchTile
} from '../../../shared/match'
import { useI18n } from '../../i18n'
import { callApi, mapError } from '../sets/draft'
import { ErrorNote } from '../sets/Modal'
import '../sets/sets.css'
import './flashcards.css'
import './match.css'

const STAR_PATH = 'M12 1.5l3 6.9 7.4.7-5.6 4.9 1.7 7.3L12 17.5l-6.5 3.8 1.7-7.3-5.6-4.9 7.4-.7z'
const WRONG_RESET_MS = 450
const PENALTY_SHOW_MS = 900

type Phase = 'loading' | 'tooFew' | 'active' | 'finish'
type TileState = 'idle' | 'selected' | 'matched' | 'wrong'

function gridColumnsFor(tileCount: number): number {
  if (tileCount <= 4) return 2
  if (tileCount <= 6) return 3
  return 4
}

export function MatchPage({ setId, onBack }: { setId: number; onBack: () => void }) {
  const { lang, t } = useI18n()
  const [phase, setPhase] = useState<Phase>('loading')
  const [setTitle, setSetTitle] = useState('')
  const [cards, setCards] = useState<Card[]>([])
  const [bestMs, setBestMs] = useState<number | null>(null)
  const [tiles, setTiles] = useState<MatchTile[]>([])
  const [matchedIds, setMatchedIds] = useState<Set<string>>(() => new Set())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [wrongIds, setWrongIds] = useState<[string, string] | null>(null)
  const [penaltyVisible, setPenaltyVisible] = useState(false)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [mismatches, setMismatches] = useState(0)
  const [finalResult, setFinalResult] = useState<MatchSessionResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  const startedAtRef = useRef(0)
  const penaltyMsRef = useRef(0)
  const finishedRef = useRef(false)
  const bestMsRef = useRef<number | null>(null)
  const wrongTimerRef = useRef<number | null>(null)
  const penaltyTimerRef = useRef<number | null>(null)
  const mountedRef = useRef(true)
  const backRef = useRef(onBack)
  backRef.current = onBack
  bestMsRef.current = bestMs

  const clearFeedbackTimers = useCallback(() => {
    if (wrongTimerRef.current !== null) {
      window.clearTimeout(wrongTimerRef.current)
      wrongTimerRef.current = null
    }
    if (penaltyTimerRef.current !== null) {
      window.clearTimeout(penaltyTimerRef.current)
      penaltyTimerRef.current = null
    }
  }, [])

  const startRound = useCallback(
    (sourceCards: Card[]) => {
      clearFeedbackTimers()
      const roundTiles = buildMatchRound(sourceCards, MAX_MATCH_PAIRS)
      if (roundTiles.length < MIN_MATCH_CARDS * 2) {
        setTiles([])
        setPhase('tooFew')
        return
      }
      setTiles(roundTiles)
      setMatchedIds(new Set())
      setSelectedId(null)
      setWrongIds(null)
      setPenaltyVisible(false)
      setMismatches(0)
      setFinalResult(null)
      setError(null)
      startedAtRef.current = Date.now()
      penaltyMsRef.current = 0
      finishedRef.current = false
      setElapsedMs(0)
      setPhase('active')
    },
    [clearFeedbackTimers]
  )

  useEffect(() => {
    mountedRef.current = true
    void (async () => {
      const [s, c, b] = await Promise.all([
        callApi(window.fateqviz.db.getSet(setId)),
        callApi(window.fateqviz.db.listCards(setId)),
        callApi(window.fateqviz.db.getMatchBest(setId))
      ])
      if (!mountedRef.current) return
      if (!s.ok) {
        setError(mapError(s.error, t))
        setPhase('tooFew')
        return
      }
      if (!c.ok) {
        setError(mapError(c.error, t))
        setPhase('tooFew')
        return
      }
      if (!b.ok) {
        setError(mapError(b.error, t))
        setPhase('tooFew')
        return
      }
      setSetTitle(s.data.title)
      setCards(c.data)
      setBestMs(b.data)
      if (c.data.length < MIN_MATCH_CARDS) {
        setPhase('tooFew')
      } else {
        startRound(c.data)
      }
    })()

    return () => {
      mountedRef.current = false
      clearFeedbackTimers()
    }
  }, [setId, startRound, clearFeedbackTimers, t])

  useEffect(() => {
    if (phase !== 'active') return
    const id = window.setInterval(() => {
      if (finishedRef.current) return
      setElapsedMs(Date.now() - startedAtRef.current + penaltyMsRef.current)
    }, 100)
    return () => window.clearInterval(id)
  }, [phase])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key === 'Escape') {
        e.preventDefault()
        backRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const finishRound = useCallback(
    async (finalElapsedMs: number, startedAt: number, finishedAt: number) => {
      const res = await callApi(window.fateqviz.db.recordMatchSession(setId, finalElapsedMs, startedAt, finishedAt))
      if (!mountedRef.current) return
      if (res.ok) {
        setBestMs(res.data.bestMs)
        setFinalResult(res.data)
        setError(null)
      } else {
        const prev = bestMsRef.current
        const isNew = isNewBestTime(finalElapsedMs, prev)
        setFinalResult({
          sessionId: 0,
          elapsedMs: finalElapsedMs,
          bestMs: isNew ? finalElapsedMs : prev!,
          isNewBest: isNew
        })
        setError(mapError(res.error, t))
      }
      setPhase('finish')
    },
    [setId, t]
  )

  const handleTileClick = (tile: MatchTile) => {
    if (phase !== 'active' || finishedRef.current) return
    if (matchedIds.has(tile.id)) return

    // Clicking any tile while wrong feedback is showing clears it immediately.
    if (wrongIds !== null) {
      if (wrongTimerRef.current !== null) {
        window.clearTimeout(wrongTimerRef.current)
        wrongTimerRef.current = null
      }
      setWrongIds(null)
    }

    if (selectedId === tile.id) {
      setSelectedId(null)
      return
    }

    if (selectedId === null) {
      setSelectedId(tile.id)
      return
    }

    const first = tiles.find((x) => x.id === selectedId)
    if (!first || matchedIds.has(first.id)) {
      setSelectedId(tile.id)
      return
    }

    if (isMatchPair(first, tile)) {
      const nextMatched = new Set(matchedIds)
      nextMatched.add(first.id)
      nextMatched.add(tile.id)
      setMatchedIds(nextMatched)
      setSelectedId(null)

      if (nextMatched.size === tiles.length) {
        finishedRef.current = true
        clearFeedbackTimers()
        setPenaltyVisible(false)
        const finishedAt = Date.now()
        const finalElapsedMs = Math.max(1, finishedAt - startedAtRef.current + penaltyMsRef.current)
        setElapsedMs(finalElapsedMs)
        void finishRound(finalElapsedMs, startedAtRef.current, finishedAt)
      }
      return
    }

    // Mismatch: add +1000ms penalty, increment mismatch counter, shake both tiles with cross icon.
    penaltyMsRef.current += MISMATCH_PENALTY_MS
    setMismatches((n) => n + 1)
    setElapsedMs(Date.now() - startedAtRef.current + penaltyMsRef.current)
    setSelectedId(null)
    setWrongIds([first.id, tile.id])
    setPenaltyVisible(true)

    if (wrongTimerRef.current !== null) window.clearTimeout(wrongTimerRef.current)
    wrongTimerRef.current = window.setTimeout(() => {
      wrongTimerRef.current = null
      setWrongIds(null)
    }, WRONG_RESET_MS)

    if (penaltyTimerRef.current !== null) window.clearTimeout(penaltyTimerRef.current)
    penaltyTimerRef.current = window.setTimeout(() => {
      penaltyTimerRef.current = null
      setPenaltyVisible(false)
    }, PENALTY_SHOW_MS)
  }

  const loaded = phase !== 'loading'
  const cols = gridColumnsFor(tiles.length)
  const dense = tiles.length > 8
  const totalPairs = Math.floor(tiles.length / 2)
  const matchedPairs = Math.floor(matchedIds.size / 2)

  const stateOf = (tile: MatchTile): TileState => {
    if (matchedIds.has(tile.id)) return 'matched'
    if (wrongIds !== null && (wrongIds[0] === tile.id || wrongIds[1] === tile.id)) return 'wrong'
    if (selectedId === tile.id) return 'selected'
    return 'idle'
  }

  return (
    <div className="stage study-stage match-stage page-enter" data-testid="match" data-loaded={loaded}>
      <MatchCorners />
      <div className="stage__body match__body">
        <header className="match__head">
          <div className="study__head-left">
            <button type="button" className="btn" data-testid="btn-match-back" onClick={onBack}>
              ← {t.studyBack}
            </button>
          </div>
          <div className="study__heading">
            <Star className="stage__star" />
            <h1 className="study__title match__title" data-testid="match-heading">{t.matchHeading}</h1>
            <Star className="stage__star" />
          </div>
          <div className="match__status">
            <span className="match__pill match__pill--timer" data-testid="match-timer" aria-label={t.matchTimerLabel}>
              <ClockIcon className="match__pill-icon" />
              <span>{formatMatchTime(elapsedMs, lang)}</span>
            </span>
            <span
              className="match__pill match__pill--best"
              data-testid="match-best"
              data-best-ms={bestMs !== null ? String(bestMs) : ''}
            >
              <TrophyStarIcon className="match__pill-icon" />
              <span>
                {t.matchBestLabel}: {bestMs !== null ? formatMatchTime(bestMs, lang) : t.matchNoBest}
              </span>
            </span>
          </div>
        </header>

        <div className="stage__rule" aria-hidden="true">
          <Star className="stage__rule-star" />
        </div>

        {error && <ErrorNote text={error} testid="match-error" />}

        {phase === 'tooFew' && (
          <div className="match__center">
            <div className="empty" data-testid="match-too-few">
              <p className="empty__title">{error ? t.loadErrorTitle : t.matchTooFewTitle}</p>
              <p>{error ? t.loadErrorHint : t.matchTooFewHint}</p>
              <button type="button" className="btn btn--primary" data-testid="btn-match-done" onClick={onBack}>
                ← {t.studyBack}
              </button>
            </div>
          </div>
        )}

        {phase === 'active' && (
          <div className="match__workspace">
            <div className="match__meta">
              <p className="match__set-title" data-testid="match-set-title">{setTitle}</p>
              <div className="match__meta-right">
                {penaltyVisible && (
                  <span className="match__penalty feedback-shake" role="status" data-testid="match-penalty">
                    <CrossIcon className="match__penalty-icon" />
                    <span>{t.matchPenalty}</span>
                  </span>
                )}
                <span className="match__pairs" data-testid="match-pairs">
                  {t.matchPairsLabel.replace('{done}', String(matchedPairs)).replace('{total}', String(totalPairs))}
                </span>
              </div>
            </div>

            <div
              className={`match__board match__board--cols-${cols}${dense ? ' match__board--dense' : ''}`}
              role="group"
              aria-label={t.matchBoardLabel}
              data-testid="match-board"
              data-cols={cols}
            >
              {tiles.map((tile) => {
                const state = stateOf(tile)
                const isLong = tile.text.length > (dense ? 55 : 85)
                return (
                  <button
                    key={tile.id}
                    type="button"
                    className={`match-tile match-tile--${state}${state === 'wrong' ? ' feedback-shake' : ''}`}
                    data-testid="match-tile"
                    data-card-id={tile.cardId}
                    data-kind={tile.kind}
                    data-state={state}
                    disabled={state === 'matched'}
                    aria-pressed={state === 'selected'}
                    onClick={() => handleTileClick(tile)}
                  >
                    <span className={`match-tile__text${isLong ? ' match-tile__text--long' : ''}`}>{tile.text}</span>
                    {state === 'matched' && (
                      <span className="match-tile__badge match-tile__badge--matched" role="img" aria-label={t.matchTileMatched}>
                        <CheckIcon className="match-tile__icon" />
                      </span>
                    )}
                    {state === 'wrong' && (
                      <span className="match-tile__badge match-tile__badge--wrong" role="img" aria-label={t.matchTileWrong}>
                        <CrossIcon className="match-tile__icon" />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            <p className="study__hint" data-testid="match-hint">{t.matchKeysHint}</p>
          </div>
        )}

        {phase === 'finish' && finalResult && (
          <div className="match__center">
            <div className="match-finish" data-testid="match-finish">
              <div className="match-finish__inner">
                <h2 className="match-finish__title">{t.matchFinishTitle}</h2>
                {finalResult.isNewBest && (
                  <span className="match-new-best feedback-stamp" role="status" data-testid="match-new-best">
                    <TrophyStarIcon className="match-new-best__icon" />
                    <span>{t.matchNewBest}</span>
                  </span>
                )}
                <div className="match-finish__stats">
                  <div className="match-stat">
                    <span className="match-stat__val" data-testid="match-final-time">
                      {formatMatchTime(finalResult.elapsedMs, lang)}
                    </span>
                    <span className="match-stat__label">{t.matchStatTime}</span>
                  </div>
                  <div className="match-stat match-stat--best">
                    <span className="match-stat__val" data-testid="match-finish-best">
                      {formatMatchTime(finalResult.bestMs, lang)}
                    </span>
                    <span className="match-stat__label">{t.matchStatBest}</span>
                  </div>
                  <div className="match-stat match-stat--miss">
                    <span className="match-stat__val" data-testid="match-mismatches">{mismatches}</span>
                    <span className="match-stat__label">{t.matchStatMismatches}</span>
                  </div>
                </div>
                <div className="match-finish__actions">
                  <button
                    type="button"
                    className="btn btn--primary"
                    data-testid="btn-match-again"
                    onClick={() => startRound(cards)}
                  >
                    {t.matchPlayAgain}
                  </button>
                  <button type="button" className="btn" data-testid="btn-match-done" onClick={onBack}>
                    ← {t.studyBack}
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

function CheckIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M4 10.5l4 4 8-8.5" />
    </svg>
  )
}

function CrossIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M5 5l10 10M15 5l-10 10" />
    </svg>
  )
}

function ClockIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle cx="10" cy="10" r="7.2" />
      <path d="M10 6v4.2l2.8 1.8" />
    </svg>
  )
}

function TrophyStarIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={STAR_PATH} />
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

function MatchCorners() {
  return (
    <>
      <Ribbon className="orn--tl orn--gold" />
      <Ribbon className="orn--tr orn--rose" />
      <Ribbon className="orn--bl orn--rose" />
      <Ticket className="orn--br orn--gold" />
    </>
  )
}
