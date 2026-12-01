import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Card, SetWithCount } from '../../../shared/dbTypes'
import { normalizeAnswer } from '../../../shared/learn'
import {
  ALL_TEST_TYPES,
  generateTest,
  gradeTest,
  hasEnabledTypes,
  type GeneratedTest,
  type GradedItem,
  type TestQuestion,
  type TestQuestionType,
  type TestResult
} from '../../../shared/testgen'
import { FeedbackBadge } from '../../components/FeedbackBadge'
import { useI18n } from '../../i18n'
import type { Strings } from '../../strings'
import { callApi, mapError } from '../sets/draft'
import { ErrorNote } from '../sets/Modal'
import '../sets/sets.css'
import './flashcards.css'
import './test.css'

const STAR_PATH = 'M12 1.5l3 6.9 7.4.7-5.6 4.9 1.7 7.3L12 17.5l-6.5 3.8 1.7-7.3-5.6-4.9 7.4-.7z'

const TYPE_OPTIONS: readonly { type: TestQuestionType; testid: string }[] = [
  { type: 'mcq', testid: 'test-type-mcq' },
  { type: 'truefalse', testid: 'test-type-truefalse' },
  { type: 'written', testid: 'test-type-written' },
  { type: 'matching', testid: 'test-type-matching' }
]

function typeLabel(type: TestQuestionType, t: Strings): string {
  switch (type) {
    case 'mcq':
      return t.testTypeMcq
    case 'truefalse':
      return t.testTypeTrueFalse
    case 'written':
      return t.testTypeWritten
    case 'matching':
      return t.testTypeMatching
  }
}

export function TestPage({ setId, onBack }: { setId: number; onBack: () => void }) {
  const { t } = useI18n()
  const [set, setSet] = useState<SetWithCount | null>(null)
  const [cards, setCards] = useState<Card[]>([])
  const [error, setError] = useState<string | null>(null)

  const [countRaw, setCountRaw] = useState('10')
  const [selectedTypes, setSelectedTypes] = useState<TestQuestionType[]>([...ALL_TEST_TYPES])
  const [configError, setConfigError] = useState<string | null>(null)

  const [test, setTest] = useState<GeneratedTest | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [result, setResult] = useState<TestResult | null>(null)

  const scrollRef = useRef<HTMLDivElement>(null)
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
      setCountRaw(String(Math.min(10, cr.data.length)))
      setSelectedTypes([...ALL_TEST_TYPES])
      setConfigError(null)
      setTest(null)
      setAnswers({})
      setResult(null)
      setError(null)
    })()
  }, [setId, t])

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

  const loaded = set !== null
  const submitted = result !== null

  const gradedById = useMemo(() => {
    const map = new Map<string, GradedItem>()
    if (result) {
      for (const item of result.items) map.set(item.id, item)
    }
    return map
  }, [result])

  const answeredCount = useMemo(() => {
    if (!test) return 0
    let count = 0
    for (const q of test.items) {
      if (q.type === 'matching') {
        for (const pair of q.pairs) {
          if ((answers[pair.id] ?? '').trim().length > 0) count++
        }
      } else if ((answers[q.id] ?? '').trim().length > 0) {
        count++
      }
    }
    return count
  }, [test, answers])

  const toggleType = useCallback((type: TestQuestionType) => {
    setConfigError(null)
    setSelectedTypes((cur) =>
      cur.includes(type) ? cur.filter((x) => x !== type) : [...cur, type]
    )
  }, [])

  const startTest = useCallback(() => {
    if (cards.length === 0) return
    const trimmed = countRaw.trim()
    const parsed = Number(trimmed)
    if (!trimmed || !Number.isInteger(parsed) || parsed < 1 || parsed > cards.length) {
      setConfigError(t.testConfigErrCount.replace('{max}', String(cards.length)))
      return
    }
    if (!hasEnabledTypes(selectedTypes)) {
      setConfigError(t.testConfigErrTypes)
      return
    }
    setConfigError(null)
    const generated = generateTest(cards, { count: parsed, types: selectedTypes })
    setTest(generated)
    setAnswers({})
    setResult(null)
    scrollRef.current?.scrollTo({ top: 0 })
  }, [cards, countRaw, selectedTypes, t])

  const setAnswer = useCallback((id: string, value: string) => {
    setAnswers((cur) => ({ ...cur, [id]: value }))
  }, [])

  const submitTest = useCallback(() => {
    if (!test || result) return
    const graded = gradeTest(test, answers, {
      trueLabel: t.testTrue,
      falseLabel: t.testFalse,
      emptyLabel: t.learnNoAnswer
    })
    setResult(graded)
    scrollRef.current?.scrollTo({ top: 0 })
    if (graded.items.length > 0) {
      const reviewedAt = Date.now()
      const entries = graded.items.map((item) => ({
        cardId: item.card.id,
        mode: 'test' as const,
        correct: (item.correct ? 1 : 0) as 0 | 1,
        reviewedAt
      }))
      for (let i = 0; i < entries.length; i += 500) {
        void callApi(window.fateqviz.db.logStudyAnswers(entries.slice(i, i + 500))).then((res) => {
          if (!res.ok) setError(mapError(res.error, t))
        })
      }
    }
  }, [test, result, answers, t])

  const resetToConfig = useCallback(() => {
    setTest(null)
    setAnswers({})
    setResult(null)
    setConfigError(null)
    scrollRef.current?.scrollTo({ top: 0 })
  }, [])

  const statusText = !test
    ? t.testStatusConfig
    : result
      ? `${result.score} / ${result.total}`
      : `${answeredCount} / ${test.totalItems}`

  return (
    <div className="stage study-stage test-stage page-enter" data-testid="test" data-loaded={loaded}>
      <TestCorners />
      <div className="stage__body test__body">
        <header className="study__head">
          <div className="study__head-left">
            <button type="button" className="btn" data-testid="btn-test-back" onClick={onBack}>
              ← {t.studyBack}
            </button>
          </div>
          <div className="study__heading">
            <Star className="stage__star" />
            <h1 className="study__title" data-testid="test-heading">{t.testHeading}</h1>
            <Star className="stage__star" />
          </div>
          <div className="study__head-right">
            {loaded && cards.length > 0 && (
              <span className="test__status" data-testid="test-status">
                {statusText}
              </span>
            )}
          </div>
        </header>

        <div className="stage__rule" aria-hidden="true">
          <Star className="stage__rule-star" />
        </div>

        {error && <ErrorNote text={error} />}

        <div className="stage__scroll test__scroll" ref={scrollRef}>
          {!loaded && error && (
            <div className="empty" data-testid="test-load-error">
              <p className="empty__title">{t.loadErrorTitle}</p>
              <p>{t.loadErrorHint}</p>
              <button type="button" className="btn btn--primary" onClick={onBack}>
                ← {t.studyBack}
              </button>
            </div>
          )}

          {loaded && cards.length === 0 && (
            <div className="empty" data-testid="test-empty">
              <p className="empty__title">{t.noCards}</p>
              <button type="button" className="btn btn--primary" onClick={onBack}>
                ← {t.studyBack}
              </button>
            </div>
          )}

          {loaded && cards.length > 0 && !test && (
            <section className="test-card test-config" data-testid="test-config">
              <div className="test-card__inner">
                <div className="test-config__head">
                  <h2 className="test-config__title">{t.testConfigTitle}</h2>
                  <p className="test-config__set" data-testid="test-set-title">{set.title}</p>
                </div>

                <label className="test-config__count-field">
                  <span className="test-config__label">
                    {t.testCountLabel}{' '}
                    <span className="test-config__hint">
                      ({t.testCountHint.replace('{max}', String(cards.length))})
                    </span>
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={cards.length}
                    step={1}
                    className="test-config__input"
                    data-testid="test-count"
                    value={countRaw}
                    onChange={(e) => {
                      setConfigError(null)
                      setCountRaw(e.target.value)
                    }}
                  />
                </label>

                <fieldset className="test-config__types">
                  <legend className="test-config__label">{t.testTypesLabel}</legend>
                  <div className="test-config__type-grid">
                    {TYPE_OPTIONS.map((opt) => {
                      const checked = selectedTypes.includes(opt.type)
                      return (
                        <label
                          key={opt.type}
                          className={`test-type-toggle${checked ? ' test-type-toggle--on' : ''}`}
                        >
                          <input
                            type="checkbox"
                            className="test-type-toggle__input"
                            data-testid={opt.testid}
                            checked={checked}
                            onChange={() => toggleType(opt.type)}
                          />
                          <span className="test-type-toggle__box" aria-hidden="true">
                            {checked && <CheckSvg className="test-type-toggle__check" />}
                          </span>
                          <span className="test-type-toggle__text">{typeLabel(opt.type, t)}</span>
                        </label>
                      )
                    })}
                  </div>
                </fieldset>

                {configError && <ErrorNote text={configError} testid="test-config-error" />}

                <div className="test-config__actions">
                  <button
                    type="button"
                    className="btn btn--primary"
                    data-testid="btn-test-start"
                    onClick={startTest}
                  >
                    {t.testStart}
                  </button>
                </div>
                <p className="study__hint">{t.testKeysHint}</p>
              </div>
            </section>
          )}

          {loaded && test && (
            <div className="test-session">
              {result && (
                <section className="test-card test-results" data-testid="test-results">
                  <div className="test-card__inner">
                    <div className="test-results__top">
                      <div>
                        <h2 className="test-results__title">{t.testResultsTitle}</h2>
                        <p className="test-results__set">{set.title}</p>
                      </div>
                      <FeedbackBadge kind={result.percent >= 70 ? 'correct' : 'wrong'} />
                    </div>

                    <div className="test-results__summary">
                      <div className="test-results__metric">
                        <span className="test-results__val" data-testid="test-score">
                          {result.score} / {result.total}
                        </span>
                        <span className="test-results__label">{t.testScoreLabel}</span>
                      </div>
                      <div className="test-results__metric">
                        <span className="test-results__val" data-testid="test-percent">
                          {result.percent}%
                        </span>
                        <span className="test-results__label">{t.learnStatAccuracy}</span>
                      </div>
                    </div>

                    <div className="test-wrong-review" data-testid="test-wrong-review">
                      <h3 className="test-wrong-review__title">{t.testWrongReviewTitle}</h3>
                      {result.wrongItems.length === 0 ? (
                        <p className="test-wrong-review__all-ok">{t.testAllCorrect}</p>
                      ) : (
                        <ul className="test-wrong-review__list">
                          {result.wrongItems.map((item) => (
                            <li
                              key={item.id}
                              className="test-wrong-item"
                              data-testid="test-wrong-item"
                            >
                              <div className="test-wrong-item__prompt">{item.prompt}</div>
                              <div className="test-wrong-item__meta">
                                <span>
                                  <span className="test-correction-label">{t.learnYourAnswerLabel}: </span>
                                  <span className="test-correction-wrong">{item.submittedLabel}</span>
                                </span>
                                <span>
                                  <span className="test-correction-label">{t.learnExpectedLabel}: </span>
                                  <strong className="test-correction-right">{item.expectedLabel}</strong>
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="test-results__actions">
                      <button
                        type="button"
                        className="btn btn--primary"
                        data-testid="btn-test-new"
                        onClick={resetToConfig}
                      >
                        {t.testNew}
                      </button>
                      <button
                        type="button"
                        className="btn"
                        data-testid="btn-test-done"
                        onClick={onBack}
                      >
                        ← {t.studyBack}
                      </button>
                    </div>
                  </div>
                </section>
              )}

              <div className="test-questions" data-testid="test-questions">
                {test.items.map((q, index) => (
                  <QuestionCard
                    key={q.id}
                    question={q}
                    index={index}
                    answers={answers}
                    submitted={submitted}
                    gradedById={gradedById}
                    onAnswer={setAnswer}
                  />
                ))}
              </div>

              {!submitted && (
                <div className="test-submit-row">
                  <button
                    type="button"
                    className="btn btn--primary test-submit-btn"
                    data-testid="btn-test-submit"
                    onClick={submitTest}
                  >
                    {t.testSubmit}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function QuestionCard({
  question,
  index,
  answers,
  submitted,
  gradedById,
  onAnswer
}: {
  question: TestQuestion
  index: number
  answers: Record<string, string>
  submitted: boolean
  gradedById: Map<string, GradedItem>
  onAnswer: (id: string, value: string) => void
}) {
  const { t } = useI18n()
  return (
    <article
      className="test-card test-q"
      data-testid="test-question"
      data-question-type={question.type}
      data-question-id={question.id}
    >
      <div className="test-card__inner">
        <div className="test-q__head">
          <span className="fcard__badge">{typeLabel(question.type, t)}</span>
          <span className="test-q__num">
            {t.testQuestionNum} {index + 1}
          </span>
        </div>

        {question.type === 'mcq' && (
          <>
            <p className="test-q__prompt" data-testid="test-prompt">{question.prompt}</p>
            <div className="test-bars" role="group" aria-label={question.prompt}>
              {question.choices.map((choice, ci) => {
                const chosen = answers[question.id] ?? ''
                const isSelected = chosen !== '' && normalizeAnswer(chosen) === normalizeAnswer(choice)
                const isExpected = normalizeAnswer(choice) === normalizeAnswer(question.expected)
                const state = submitted
                  ? isExpected
                    ? 'correct'
                    : isSelected
                      ? 'wrong'
                      : 'idle'
                  : isSelected
                    ? 'selected'
                    : 'idle'
                return (
                  <AnswerBar
                    key={`${question.id}-c-${ci}`}
                    testid="test-mcq-option"
                    choice={choice}
                    state={state}
                    disabled={submitted}
                    onClick={() => onAnswer(question.id, choice)}
                  />
                )
              })}
            </div>
          </>
        )}

        {question.type === 'truefalse' && (
          <>
            <p className="test-q__prompt" data-testid="test-prompt">{question.prompt}</p>
            <div className="test-tf-shown" data-testid="test-tf-shown">
              <span className="test-tf-shown__label">{t.definition}:</span>
              <span className="test-tf-shown__text">{question.shownDefinition}</span>
            </div>
            <div className="test-bars test-bars--tf" role="group" aria-label={question.prompt}>
              {(['true', 'false'] as const).map((val) => {
                const chosen = answers[question.id] ?? ''
                const isSelected = chosen === val
                const isExpected = (val === 'true') === question.isTrue
                const state = submitted
                  ? isExpected
                    ? 'correct'
                    : isSelected
                      ? 'wrong'
                      : 'idle'
                  : isSelected
                    ? 'selected'
                    : 'idle'
                return (
                  <AnswerBar
                    key={val}
                    testid={val === 'true' ? 'test-tf-true' : 'test-tf-false'}
                    choice={val === 'true' ? t.testTrue : t.testFalse}
                    state={state}
                    disabled={submitted}
                    onClick={() => onAnswer(question.id, val)}
                  />
                )
              })}
            </div>
            {submitted && gradedById.get(question.id) && !gradedById.get(question.id)!.correct && (
              <div className="test-q__correction">
                <span className="test-correction-label">{t.learnExpectedLabel}: </span>
                <strong className="test-correction-right">
                  {gradedById.get(question.id)!.expectedLabel}
                </strong>
              </div>
            )}
          </>
        )}

        {question.type === 'written' && (() => {
          const graded = gradedById.get(question.id)
          const state = submitted && graded ? (graded.correct ? 'correct' : 'wrong') : 'idle'
          return (
            <>
              <p className="test-q__prompt" data-testid="test-prompt">{question.prompt}</p>
              <div className="test-written" data-answer-state={state}>
                <input
                  type="text"
                  className={`test-written__input${state !== 'idle' ? ` test-written__input--${state}` : ''}`}
                  data-testid="test-written-input"
                  aria-label={`${t.learnAnswerLabel}: ${question.prompt}`}
                  placeholder={t.learnInputPlaceholder}
                  value={answers[question.id] ?? ''}
                  disabled={submitted}
                  onChange={(e) => onAnswer(question.id, e.target.value)}
                />
                {submitted && graded && (
                  <div className="test-written__feedback">
                    <FeedbackBadge
                      kind={graded.correct ? 'correct' : 'wrong'}
                      testid={`test-written-badge-${question.id}`}
                    />
                    {!graded.correct && (
                      <span className="test-q__correction-inline">
                        <span className="test-correction-label">{t.learnExpectedLabel}: </span>
                        <strong className="test-correction-right">{question.expected}</strong>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </>
          )
        })()}

        {question.type === 'matching' && (
          <div className="test-match-list">
            {question.pairs.map((pair) => {
              const graded = gradedById.get(pair.id)
              const state = submitted && graded ? (graded.correct ? 'correct' : 'wrong') : 'idle'
              return (
                <div
                  key={pair.id}
                  className={`test-match-row${state !== 'idle' ? ` test-match-row--${state}` : ''}`}
                  data-testid="test-match-row"
                  data-answer-state={state}
                >
                  <div className="test-match-row__term" data-testid="test-match-term">
                    {pair.term}
                  </div>
                  <div className="test-match-row__control">
                    <select
                      className="test-match-select"
                      data-testid="test-match-select"
                      aria-label={pair.term}
                      value={answers[pair.id] ?? ''}
                      disabled={submitted}
                      onChange={(e) => onAnswer(pair.id, e.target.value)}
                    >
                      <option value="">{t.testMatchPlaceholder}</option>
                      {question.options.map((opt, oi) => (
                        <option key={`${pair.id}-o-${oi}`} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    {submitted && graded && (
                      <span
                        className={`test-match-icon test-match-icon--${state}`}
                        role="img"
                        aria-label={graded.correct ? t.feedbackCorrect : t.feedbackWrong}
                      >
                        {graded.correct ? <CheckSvg className="test-bar__svg" /> : <CrossSvg className="test-bar__svg" />}
                      </span>
                    )}
                  </div>
                  {submitted && graded && !graded.correct && (
                    <div className="test-match-row__expected">
                      <span className="test-correction-label">{t.learnExpectedLabel}: </span>
                      <strong className="test-correction-right">{pair.expected}</strong>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </article>
  )
}

function AnswerBar({
  testid,
  choice,
  state,
  disabled,
  onClick
}: {
  testid: string
  choice: string
  state: 'idle' | 'selected' | 'correct' | 'wrong'
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={`test-bar test-bar--${state}`}
      data-testid={testid}
      data-choice={choice}
      data-answer-state={state}
      aria-pressed={!disabled ? state === 'selected' : undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {(state === 'correct' || state === 'wrong') && (
        <span className="test-bar__tab" aria-hidden="true">
          {state === 'correct' ? (
            <CheckSvg className="test-bar__svg" />
          ) : (
            <CrossSvg className="test-bar__svg" />
          )}
        </span>
      )}
      <span className="test-bar__body">{choice}</span>
    </button>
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

function Star({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={STAR_PATH} />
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

function TestCorners() {
  return (
    <>
      <Ticket className="orn--tl orn--gold" />
      <Ticket className="orn--tr orn--rose" />
      <Ticket className="orn--br orn--gold" />
    </>
  )
}
