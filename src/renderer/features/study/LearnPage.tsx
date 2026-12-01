import { useCallback, useEffect, useRef, useState } from 'react'
import type { Card, SetWithCount } from '../../../shared/dbTypes'
import {
  advanceLearn,
  currentQuestion,
  initLearn,
  learnProgress,
  normalizeAnswer,
  submitMcq,
  submitTyped,
  type LearnState
} from '../../../shared/learn'
import { FeedbackBadge } from '../../components/FeedbackBadge'
import { useI18n } from '../../i18n'
import { callApi, mapError } from '../sets/draft'
import { ErrorNote } from '../sets/Modal'
import '../sets/sets.css'
import './flashcards.css'
import './learn.css'

const STAR_PATH = 'M12 1.5l3 6.9 7.4.7-5.6 4.9 1.7 7.3L12 17.5l-6.5 3.8 1.7-7.3-5.6-4.9 7.4-.7z'

export function LearnPage({ setId, onBack }: { setId: number; onBack: () => void }) {
  const { t } = useI18n()
  const [set, setSet] = useState<SetWithCount | null>(null)
  const [cards, setCards] = useState<Card[]>([])
  const [state, setState] = useState<LearnState | null>(null)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const stateRef = useRef<LearnState | null>(null)
  stateRef.current = state
  const backRef = useRef(onBack)
  backRef.current = onBack

  useEffect(() => {
    void (async () => {
      const [sr, cr] = await Promise.all([
        callApi(window.fateqviz.db.getSet(setId)),
        callApi(window.fateqviz.db.listCards(setId))
      ])
      if (!sr.ok) return setError(mapError(sr.error, t))
      if (!cr.ok) return setError(mapError(cr.error, t))
      setSet(sr.data)
      setCards(cr.data)
      setState(initLearn(cr.data))
      setTyped('')
      setError(null)
    })()
  }, [setId, t])

  const loaded = set !== null && state !== null
  const question = state ? currentQuestion(state) : null
  const progress = state ? learnProgress(state) : null
  const inFeedback = state?.status === 'feedback'
  const feedback = state?.feedback ?? null

  const onChoose = useCallback((choice: string) => {
    const cur = stateRef.current
    if (!cur || cur.status !== 'asking' || cur.queue.length === 0) return
    const head = cur.queue[0]
    if (head.stage !== 'mcq') return
    const next = submitMcq(cur, choice)
    if (next === cur || !next.feedback) return
    stateRef.current = next
    setState(next)
    void callApi(
      window.fateqviz.db.logStudyAnswers([
        { cardId: head.card.id, mode: 'learn', correct: next.feedback.correct ? 1 : 0 }
      ])
    ).then((res) => {
      if (!res.ok) setError(mapError(res.error, t))
    })
  }, [t])

  const onSubmitWritten = useCallback(() => {
    const cur = stateRef.current
    if (!cur || cur.status !== 'asking' || cur.queue.length === 0) return
    const head = cur.queue[0]
    if (head.stage !== 'written') return
    const next = submitTyped(cur, typed)
    if (next === cur || !next.feedback) return
    stateRef.current = next
    setState(next)
    void callApi(
      window.fateqviz.db.logStudyAnswers([
        { cardId: head.card.id, mode: 'learn', correct: next.feedback.correct ? 1 : 0 }
      ])
    ).then((res) => {
      if (!res.ok) setError(mapError(res.error, t))
    })
  }, [typed, t])

  const onContinue = useCallback(() => {
    setTyped('')
    setState((cur) => (cur ? advanceLearn(cur) : cur))
  }, [])

  const onRestart = useCallback(() => {
    setTyped('')
    setState(initLearn(cards))
  }, [cards])

  // Auto-focus the flat-paper typed input when entering a written question.
  useEffect(() => {
    if (state?.status === 'asking' && question?.stage === 'written') {
      inputRef.current?.focus()
    }
  }, [state?.status, question?.stage, question?.card.id, state?.wrongCount, state?.correctCount])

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

      if (!state) return

      if (state.status === 'feedback') {
        if (e.key === 'Enter') {
          if (target?.closest('[data-testid="btn-learn-back"]')) return
          e.preventDefault()
          if (!e.repeat) onContinue()
        }
        return
      }

      if (state.status === 'asking' && question?.stage === 'mcq' && !inField) {
        if (e.key >= '1' && e.key <= '4') {
          const idx = Number(e.key) - 1
          if (idx < question.choices.length) {
            e.preventDefault()
            if (!e.repeat) onChoose(question.choices[idx])
          }
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [state, question, onChoose, onContinue])

  const ratio = progress && progress.totalCards > 0 ? progress.masteredCount / progress.totalCards : 0
  const promptLong = question ? question.card.term.length > 110 : false

  return (
    <div className="stage study-stage learn-stage page-enter" data-testid="learn" data-loaded={loaded}>
      <LearnCorners />
      <div className="stage__body learn__body">
        <header className="study__head">
          <div className="study__head-left">
            <button type="button" className="btn" data-testid="btn-learn-back" onClick={onBack}>
              ← {t.studyBack}
            </button>
          </div>
          <div className="study__heading">
            <Star className="stage__star" />
            <h1 className="study__title" data-testid="learn-heading">{t.learnHeading}</h1>
            <Star className="stage__star" />
          </div>
          <div className="study__head-right">
            {progress && progress.totalCards > 0 && (
              <span className="learn__progress" data-testid="learn-progress">
                {`${t.learnRound} ${progress.roundNumber}/${progress.totalRounds} · ${progress.masteredCount}/${progress.totalCards}`}
              </span>
            )}
          </div>
        </header>

        <div className="stage__rule" aria-hidden="true">
          <Star className="stage__rule-star" />
        </div>

        {error && <ErrorNote text={error} />}

        {!loaded && error && (
          <div className="empty" data-testid="learn-load-error">
            <p className="empty__title">{t.loadErrorTitle}</p>
            <p>{t.loadErrorHint}</p>
            <button type="button" className="btn btn--primary" onClick={onBack}>
              ← {t.studyBack}
            </button>
          </div>
        )}

        {loaded && progress && progress.totalCards === 0 && (
          <div className="empty" data-testid="learn-empty">
            <p className="empty__title">{t.noCards}</p>
            <button type="button" className="btn btn--primary" onClick={onBack}>
              ← {t.studyBack}
            </button>
          </div>
        )}

        {loaded && state && progress && progress.totalCards > 0 && (
          <>
            <div className="learn__meta">
              <p className="learn__set-title" data-testid="learn-set-title">{set.title}</p>
              <div
                className="learn__bar"
                data-testid="learn-progress-bar"
                role="progressbar"
                aria-label={t.learnProgressLabel}
                aria-valuemin={0}
                aria-valuemax={progress.totalCards}
                aria-valuenow={progress.masteredCount}
              >
                <div className="learn__bar-fill" style={{ transform: `scaleX(${ratio})` }} />
              </div>
            </div>

            {state.status === 'finished' ? (
              <div className="learn__workspace">
                <section className="learn-finish" data-testid="learn-finish">
                  <div className="learn-finish__inner">
                    <h2 className="learn-finish__title">{t.learnFinishTitle}</h2>
                    <div className="learn-finish__stats">
                      <div className="learn-stat">
                        <span className="learn-stat__val" data-testid="learn-stat-mastered">{progress.masteredCount}</span>
                        <span className="learn-stat__label">{t.learnStatMastered}</span>
                      </div>
                      <div className="learn-stat learn-stat--correct">
                        <span className="learn-stat__val" data-testid="learn-stat-correct">{progress.correctCount}</span>
                        <span className="learn-stat__label">{t.learnStatCorrect}</span>
                      </div>
                      <div className="learn-stat learn-stat--wrong">
                        <span className="learn-stat__val" data-testid="learn-stat-wrong">{progress.wrongCount}</span>
                        <span className="learn-stat__label">{t.learnStatWrong}</span>
                      </div>
                      <div className="learn-stat">
                        <span className="learn-stat__val" data-testid="learn-stat-accuracy">{progress.accuracy}%</span>
                        <span className="learn-stat__label">{t.learnStatAccuracy}</span>
                      </div>
                    </div>
                    <div className="learn-finish__actions">
                      <button
                        type="button"
                        className="btn btn--primary"
                        data-testid="btn-learn-restart"
                        onClick={onRestart}
                      >
                        {t.learnRestart}
                      </button>
                      <button type="button" className="btn" data-testid="btn-learn-done" onClick={onBack}>
                        ← {t.studyBack}
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            ) : question ? (
              <div className="learn__workspace">
                <div className="learn__prompt" data-stage={question.stage}>
                  <div className="learn__prompt-inner">
                    <div className="learn__prompt-bar">
                      <span className="fcard__badge" data-testid="learn-stage">
                        {question.stage === 'mcq' ? t.learnStageMcq : t.learnStageWritten}
                      </span>
                      <span className="fcard__kind">{t.term}</span>
                    </div>
                    <div className="learn__prompt-body">
                      <p
                        className={`learn__prompt-text${promptLong ? ' learn__prompt-text--long' : ''}`}
                        data-testid="learn-prompt"
                      >
                        {question.card.term}
                      </p>
                    </div>
                  </div>
                </div>

                {question.stage === 'mcq' ? (
                  <div className="learn__options" role="group" aria-label={t.learnStageMcq}>
                    {question.choices.map((choice, idx) => {
                      const normChoice = normalizeAnswer(choice)
                      const isExpected = inFeedback && feedback !== null && normChoice === normalizeAnswer(feedback.expected)
                      const isChosenWrong =
                        inFeedback &&
                        feedback !== null &&
                        !feedback.correct &&
                        normChoice === normalizeAnswer(feedback.submitted)
                      const optionState = isExpected ? 'correct' : isChosenWrong ? 'wrong' : inFeedback ? 'muted' : 'idle'
                      return (
                        <button
                          key={`${idx}-${choice}`}
                          type="button"
                          className={`learn__opt learn__opt--${optionState}`}
                          data-testid="learn-option"
                          data-index={idx}
                          data-option-state={optionState}
                          disabled={inFeedback}
                          onClick={() => onChoose(choice)}
                        >
                          <span className="learn__opt-num" aria-hidden="true">{idx + 1}</span>
                          <span className="learn__opt-text">{choice}</span>
                          {isExpected && <OptionIcon kind="correct" />}
                          {isChosenWrong && <OptionIcon kind="wrong" />}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <form
                    className="learn__typed"
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!inFeedback) onSubmitWritten()
                    }}
                  >
                    <input
                      ref={inputRef}
                      type="text"
                      className="learn__input"
                      data-testid="learn-input"
                      aria-label={t.learnAnswerLabel}
                      placeholder={t.learnInputPlaceholder}
                      value={typed}
                      disabled={inFeedback}
                      onChange={(e) => setTyped(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="btn btn--primary learn__submit"
                      data-testid="learn-submit"
                      disabled={inFeedback}
                    >
                      {t.learnCheck}
                    </button>
                  </form>
                )}

                {inFeedback && feedback ? (
                  <div className="learn__feedback" data-testid="learn-feedback">
                    <div className="learn__feedback-info">
                      <FeedbackBadge kind={feedback.correct ? 'correct' : 'wrong'} />
                      {!feedback.correct && (
                        <div className="learn__correction">
                          {feedback.kind === 'written' && (
                            <span className="learn__correction-item">
                              <span className="learn__correction-label">{t.learnYourAnswerLabel}: </span>
                              <span className="learn__correction-submitted" data-testid="learn-submitted">
                                {feedback.submitted.trim() || t.learnNoAnswer}
                              </span>
                            </span>
                          )}
                          <span className="learn__correction-item">
                            <span className="learn__correction-label">{t.learnExpectedLabel}: </span>
                            <strong className="learn__correction-expected" data-testid="learn-expected">
                              {feedback.expected}
                            </strong>
                          </span>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn--primary learn__continue"
                      data-testid="learn-continue"
                      onClick={onContinue}
                    >
                      {t.learnContinue} →
                    </button>
                  </div>
                ) : (
                  <p className="study__hint" data-testid="learn-hint">
                    {question.stage === 'mcq' ? t.learnMcqKeysHint : t.learnWrittenKeysHint}
                  </p>
                )}
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}

function OptionIcon({ kind }: { kind: 'correct' | 'wrong' }) {
  return (
    <svg
      className={`learn__opt-icon learn__opt-icon--${kind}`}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false"
    >
      {kind === 'correct' ? (
        <path d="M4 10.5l4 4 8-8.5" />
      ) : (
        <path d="M5 5l10 10M15 5l-10 10" />
      )}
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

function LearnCorners() {
  return (
    <>
      <Ribbon className="orn--tl orn--gold" />
      <Ribbon className="orn--tr orn--rose" />
      <Ribbon className="orn--bl orn--rose" />
      <Ticket className="orn--br orn--gold" />
    </>
  )
}
