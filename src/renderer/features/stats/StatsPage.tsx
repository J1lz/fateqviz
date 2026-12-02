import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CardHistoryRow, CardStateKey, StatsOverview } from '../../../shared/dbTypes'
import { cardCountLabel } from '../../../shared/plural'
import { formatShortDayLabel } from '../../../shared/stats'
import { useI18n } from '../../i18n'
import type { Strings } from '../../strings'
import { callApi, mapError } from '../sets/draft'
import { ErrorNote } from '../sets/Modal'
import '../sets/sets.css'
import '../study/flashcards.css'
import './stats.css'

const STAR_PATH = 'M12 1.5l3 6.9 7.4.7-5.6 4.9 1.7 7.3L12 17.5l-6.5 3.8 1.7-7.3-5.6-4.9 7.4-.7z'

const STATE_ORDER: readonly CardStateKey[] = ['new', 'learning', 'review', 'relearning']

function stateLabel(state: CardStateKey, t: Strings): string {
  switch (state) {
    case 'new':
      return t.statsStateNew
    case 'learning':
      return t.statsStateLearning
    case 'review':
      return t.statsStateReview
    case 'relearning':
      return t.statsStateRelearning
  }
}

export function StatsPage({
  initialSetId,
  returnTo,
  onBack
}: {
  initialSetId: number | null
  returnTo: 'home' | 'editor'
  onBack: () => void
}) {
  const { lang, t } = useI18n()
  const [overview, setOverview] = useState<StatsOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [expandedSetId, setExpandedSetId] = useState<number | null>(initialSetId)
  const [cardHistoryBySet, setCardHistoryBySet] = useState<Record<number, CardHistoryRow[]>>({})
  const [loadingSetId, setLoadingSetId] = useState<number | null>(null)
  const backRef = useRef(onBack)
  backRef.current = onBack

  const loadSetHistory = useCallback(async (setId: number) => {
    setLoadingSetId(setId)
    const r = await callApi(window.fateqviz.db.getSetCardHistory(setId))
    setLoadingSetId((cur) => (cur === setId ? null : cur))
    if (!r.ok) {
      setError(mapError(r.error, t))
      return
    }
    setError(null)
    setCardHistoryBySet((prev) => ({ ...prev, [setId]: r.data }))
  }, [t])

  useEffect(() => {
    let active = true
    void (async () => {
      const tzOffsetMinutes = -new Date().getTimezoneOffset()
      const r = await callApi(window.fateqviz.db.getStatsOverview(14, Date.now(), tzOffsetMinutes))
      if (!active) return
      if (!r.ok) {
        setError(mapError(r.error, t))
        return
      }
      setOverview(r.data)
      setError(null)
      if (initialSetId !== null && r.data.sets.some((s) => s.setId === initialSetId)) {
        setExpandedSetId(initialSetId)
        await loadSetHistory(initialSetId)
      }
    })()
    return () => {
      active = false
    }
  }, [initialSetId, loadSetHistory, t])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key !== 'Escape') return
      e.preventDefault()
      backRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const toggleSet = useCallback(
    async (setId: number) => {
      if (expandedSetId === setId) {
        setExpandedSetId(null)
        return
      }
      setExpandedSetId(setId)
      if (cardHistoryBySet[setId] === undefined) {
        await loadSetHistory(setId)
      }
    },
    [expandedSetId, cardHistoryBySet, loadSetHistory]
  )

  const loaded = overview !== null
  const historyTotal = useMemo(
    () => (overview ? overview.history.reduce((sum, b) => sum + b.total, 0) : 0),
    [overview]
  )
  const maxDayTotal = useMemo(
    () => (overview ? overview.history.reduce((mx, b) => Math.max(mx, b.total), 0) : 0),
    [overview]
  )

  const backLabel = returnTo === 'editor' ? t.studyBack : t.back

  return (
    <div className="stage study-stage stats-stage page-enter" data-testid="stats" data-loaded={loaded}>
      <StatsCorners />
      <div className="stage__body stats__body">
        <header className="study__head">
          <div className="study__head-left">
            <button type="button" className="btn" data-testid="btn-stats-back" onClick={onBack}>
              ← {backLabel}
            </button>
          </div>
          <div className="study__heading">
            <Star className="stage__star" />
            <h1 className="study__title" data-testid="stats-heading">{t.statsHeading}</h1>
            <Star className="stage__star" />
          </div>
          <div className="study__head-right">
            <span className="stats__hint-pill">{t.statsKeysHint}</span>
          </div>
        </header>

        <div className="stage__rule" aria-hidden="true">
          <Star className="stage__rule-star" />
        </div>

        {error && <ErrorNote text={error} />}

        <div className="stage__scroll stats__scroll">
          {!loaded && error && (
            <div className="empty" data-testid="stats-load-error">
              <p className="empty__title">{t.loadErrorTitle}</p>
              <p>{t.loadErrorHint}</p>
              <button type="button" className="btn btn--primary" onClick={onBack}>
                ← {backLabel}
              </button>
            </div>
          )}

          {loaded && overview.totals.sets === 0 && (
            <div className="empty" data-testid="stats-empty">
              <p className="empty__title">{t.statsEmptyTitle}</p>
              <p>{t.statsEmptyHint}</p>
              <button type="button" className="btn btn--primary" onClick={onBack}>
                ← {backLabel}
              </button>
            </div>
          )}

          {loaded && overview.totals.sets > 0 && (
            <>
              <section className="stats-summary" data-testid="stats-summary" aria-label={t.statsHeading}>
                <div
                  className="stats-kpi"
                  data-testid="stats-sets-cards"
                  data-sets={overview.totals.sets}
                  data-cards={overview.totals.cards}
                >
                  <span className="stats-kpi__val">
                    {overview.totals.sets} / {overview.totals.cards}
                  </span>
                  <span className="stats-kpi__label">{t.statsKpiSetsCards}</span>
                </div>
                <div className="stats-kpi stats-kpi--mastery">
                  <span
                    className="stats-kpi__val"
                    data-testid="stats-mastery"
                    data-value={overview.totals.overallMasteryPercent}
                  >
                    {overview.totals.overallMasteryPercent}%
                  </span>
                  <span className="stats-kpi__label">{t.statsKpiMastery}</span>
                </div>
                <div className="stats-kpi">
                  <span
                    className="stats-kpi__val"
                    data-testid="stats-reviews"
                    data-value={overview.totals.reviews}
                  >
                    {overview.totals.reviews}
                  </span>
                  <span className="stats-kpi__label">{t.statsKpiReviews}</span>
                </div>
                <div className="stats-kpi stats-kpi--accuracy">
                  <span
                    className="stats-kpi__val"
                    data-testid="stats-accuracy"
                    data-value={overview.totals.accuracyPercent ?? ''}
                  >
                    {overview.totals.accuracyPercent !== null
                      ? `${overview.totals.accuracyPercent}%`
                      : t.statsNoData}
                  </span>
                  <span className="stats-kpi__label">{t.statsKpiAccuracy}</span>
                </div>
              </section>

              <div className="stats-mid">
                <section className="stats-panel" data-testid="stats-states">
                  <div className="stats-panel__head">
                    <h2 className="stats-panel__title">{t.statsStatesTitle}</h2>
                  </div>
                  <div className="stats-states__grid">
                    {STATE_ORDER.map((key) => {
                      const count = overview.totals.byState[key]
                      return (
                        <div
                          key={key}
                          className={`stats-state-tile stats-state-tile--${key}`}
                          data-testid={`stats-state-${key}`}
                          data-count={count}
                        >
                          <span className="stats-state-tile__icon" aria-hidden="true">
                            <StateIcon state={key} />
                          </span>
                          <div className="stats-state-tile__body">
                            <span className="stats-state-tile__val">{count}</span>
                            <span className="stats-state-tile__label">{stateLabel(key, t)}</span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  <div
                    className="stats-segbar"
                    role="img"
                    aria-label={t.statsStatesBarLabel}
                    data-testid="stats-states-bar"
                  >
                    {STATE_ORDER.map((key) => {
                      const count = overview.totals.byState[key]
                      if (count <= 0) return null
                      return (
                        <div
                          key={key}
                          className={`stats-segbar__seg stats-segbar__seg--${key}`}
                          style={{ flexGrow: count }}
                          title={`${stateLabel(key, t)}: ${count}`}
                        />
                      )
                    })}
                  </div>
                </section>

                <section className="stats-panel" data-testid="stats-history-chart">
                  <div className="stats-panel__head">
                    <h2 className="stats-panel__title">{t.statsHistoryTitle}</h2>
                    <div className="stats-legend">
                      <span className="stats-legend__item stats-legend__item--correct">
                        <CheckSvg className="stats-legend__svg" />
                        <span>{t.statsHistoryCorrect}</span>
                      </span>
                      <span className="stats-legend__item stats-legend__item--wrong">
                        <CrossSvg className="stats-legend__svg" />
                        <span>{t.statsHistoryWrong}</span>
                      </span>
                    </div>
                  </div>
                  {overview.totals.reviews === 0 || historyTotal === 0 ? (
                    <p className="stats-history-empty" data-testid="stats-history-empty">
                      {t.statsHistoryEmpty}
                    </p>
                  ) : (
                    <div className="stats-chart">
                      {overview.history.map((bucket) => {
                        const barHeightPx =
                          bucket.total > 0 && maxDayTotal > 0
                            ? Math.max(10, Math.round((bucket.total / maxDayTotal) * 56))
                            : 0
                        const correctPct = bucket.total > 0 ? (bucket.correct / bucket.total) * 100 : 0
                        const wrongPct = bucket.total > 0 ? 100 - correctPct : 0
                        const shortLabel = formatShortDayLabel(bucket.dateKey, lang)
                        const barLabel = t.statsHistoryBarLabel
                          .replace('{date}', bucket.dateKey)
                          .replace('{total}', String(bucket.total))
                          .replace('{correct}', String(bucket.correct))
                          .replace('{wrong}', String(bucket.wrong))
                        return (
                          <div
                            key={bucket.dateKey}
                            className="stats-bar-col"
                            data-testid="stats-history-bar"
                            data-date={bucket.dateKey}
                            data-total={bucket.total}
                            data-correct={bucket.correct}
                            data-wrong={bucket.wrong}
                            title={barLabel}
                            aria-label={barLabel}
                          >
                            <div className="stats-bar-col__track">
                              {bucket.total > 0 ? (
                                <>
                                  <span className="stats-bar-col__count">{bucket.total}</span>
                                  <div className="stats-bar-col__stack" style={{ height: `${barHeightPx}px` }}>
                                    {bucket.wrong > 0 && (
                                      <div className="stats-bar-col__wrong" style={{ height: `${wrongPct}%` }} />
                                    )}
                                    {bucket.correct > 0 && (
                                      <div className="stats-bar-col__correct" style={{ height: `${correctPct}%` }} />
                                    )}
                                  </div>
                                </>
                              ) : (
                                <div className="stats-bar-col__zero" aria-hidden="true" />
                              )}
                            </div>
                            <span className="stats-bar-col__day">{shortLabel}</span>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </section>
              </div>

              <section className="stats-panel" data-testid="stats-sets">
                <div className="stats-panel__head">
                  <h2 className="stats-panel__title">{t.statsSetsTitle}</h2>
                </div>
                <div className="stats-sets-list">
                  {overview.sets.map((s) => {
                    const isExpanded = expandedSetId === s.setId
                    const rows = cardHistoryBySet[s.setId]
                    const isLoading = loadingSetId === s.setId
                    return (
                      <article
                        key={s.setId}
                        className={`stats-set${isExpanded ? ' stats-set--expanded' : ''}`}
                        data-testid="stats-set-row"
                        data-set-id={s.setId}
                      >
                        <div className="stats-set__top">
                          <h3 className="stats-set__title">{s.title}</h3>
                          <div className="stats-set__right">
                            <span
                              className="stats-set__mastery"
                              data-testid="stats-set-mastery"
                              data-value={s.masteryPercent}
                            >
                              {s.masteryPercent}%
                            </span>
                            <button
                              type="button"
                              className="stats-set__toggle"
                              data-testid="btn-set-history"
                              aria-expanded={isExpanded}
                              onClick={() => void toggleSet(s.setId)}
                            >
                              <span>{isExpanded ? t.statsSetHideCards : t.statsSetShowCards}</span>
                              <ChevronSvg className="stats-set__toggle-icon" />
                            </button>
                          </div>
                        </div>

                        <div
                          className="stats-set__bar"
                          role="progressbar"
                          aria-label={`${s.title}: ${t.statsSetMasteryLabel}`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={s.masteryPercent}
                        >
                          <div
                            className="stats-set__bar-fill"
                            style={{ transform: `scaleX(${s.masteryPercent / 100})` }}
                          />
                        </div>

                        <div className="stats-set__meta">
                          <span>{cardCountLabel(s.cardCount, lang)}</span>
                          <span>
                            {t.statsStateNew}: {s.byState.new} · {t.statsStateLearning}: {s.byState.learning} ·{' '}
                            {t.statsStateReview}: {s.byState.review} · {t.statsStateRelearning}: {s.byState.relearning}
                          </span>
                          <span>
                            {t.statsSetReviewsLabel}: {s.reviewCount}
                            {s.accuracyPercent !== null ? ` (${s.accuracyPercent}%)` : ''}
                          </span>
                        </div>

                        {isExpanded && (
                          <div
                            className="stats-cards"
                            data-testid="stats-card-history"
                            data-set-id={s.setId}
                            data-loaded={rows !== undefined && !isLoading}
                          >
                            {rows !== undefined && rows.length === 0 ? (
                              <p className="stats-cards__empty">{t.statsCardEmpty}</p>
                            ) : rows !== undefined ? (
                              <>
                                <div className="stats-cards__head" aria-hidden="true">
                                  <span>{t.statsCardColTerm}</span>
                                  <span>{t.statsCardColState}</span>
                                  <span className="stats-card-row__num">{t.statsCardColReviews}</span>
                                  <span className="stats-card-row__num">{t.statsCardColAccuracy}</span>
                                  <span className="stats-card-row__num">{t.statsCardColLapses}</span>
                                </div>
                                {rows.map((card) => (
                                  <div
                                    key={card.cardId}
                                    className="stats-card-row"
                                    data-testid="stats-card-row"
                                    data-card-id={card.cardId}
                                    data-state={card.state}
                                  >
                                    <span className="stats-card-row__term">{card.term}</span>
                                    <span className={`stats-state-badge stats-state-badge--${card.state}`}>
                                      <StateIcon state={card.state} />
                                      <span>{stateLabel(card.state, t)}</span>
                                    </span>
                                    <span className="stats-card-row__num">
                                      <span className="stats-card-row__k" aria-hidden="true">{t.statsCardColReviews}</span>
                                      <span>{card.reviewCount}</span>
                                    </span>
                                    <span className="stats-card-row__num">
                                      <span className="stats-card-row__k" aria-hidden="true">{t.statsCardColAccuracy}</span>
                                      <span>{card.accuracyPercent !== null ? `${card.accuracyPercent}%` : t.statsNoData}</span>
                                    </span>
                                    <span
                                      className={`stats-card-row__lapses${card.lapses > 0 ? ' stats-card-row__lapses--nonzero' : ''}`}
                                    >
                                      <span className="stats-card-row__k" aria-hidden="true">{t.statsCardColLapses}</span>
                                      <span>{card.lapses}</span>
                                    </span>
                                  </div>
                                ))}
                              </>
                            ) : null}
                          </div>
                        )}
                      </article>
                    )
                  })}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function StateIcon({ state }: { state: CardStateKey }) {
  if (state === 'new') {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path d="M10 3v14M3 10h14M5.5 5.5l9 9M14.5 5.5l-9 9" />
      </svg>
    )
  }
  if (state === 'learning') {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path d="M4 15h4v-4h4V7h4" />
      </svg>
    )
  }
  if (state === 'review') {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path d="M4 10.5l4 4 8-8.5" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M4.5 9.5a5.5 5.5 0 1 1 1.6 3.9M4.5 5.5v4h4" />
    </svg>
  )
}

function CheckSvg({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M4 10.5l4 4 8-8.5" />
    </svg>
  )
}

function CrossSvg({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M5 5l10 10M15 5l-10 10" />
    </svg>
  )
}

function ChevronSvg({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M5 8l5 5 5-5" />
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

function StatsCorners() {
  return (
    <>
      <Ribbon className="orn--tl orn--gold" />
      <Ribbon className="orn--tr orn--rose" />
      <Ticket className="orn--br orn--gold" />
    </>
  )
}
