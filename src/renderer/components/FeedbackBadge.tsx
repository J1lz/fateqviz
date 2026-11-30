import { useI18n } from '../i18n'

export type FeedbackKind = 'correct' | 'wrong'

export interface FeedbackBadgeProps {
  kind: FeedbackKind
  label?: string
  testid?: string
}

export function FeedbackBadge({ kind, label, testid }: FeedbackBadgeProps) {
  const { t } = useI18n()
  const isCorrect = kind === 'correct'
  const text = label ?? (isCorrect ? t.feedbackCorrect : t.feedbackWrong)
  const motionClass = isCorrect ? 'feedback-stamp' : 'feedback-shake'

  return (
    <span
      role="status"
      className={`feedback-badge feedback-badge--${kind} ${motionClass}`}
      data-feedback={kind}
      data-testid={testid ?? `feedback-${kind}`}
    >
      <svg className="feedback-badge__icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        {isCorrect ? (
          <path d="M4 10.5l4 4 8-8.5" />
        ) : (
          <path d="M5 5l10 10M15 5l-10 10" />
        )}
      </svg>
      <span className="feedback-badge__label">{text}</span>
    </span>
  )
}
