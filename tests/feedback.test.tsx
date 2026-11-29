import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { FeedbackBadge } from '../src/renderer/components/FeedbackBadge'
import { t } from '../src/renderer/strings'

describe('FeedbackBadge', () => {
  it('renders correct state with inline SVG check icon and stamp motion class', () => {
    const html = renderToStaticMarkup(<FeedbackBadge kind="correct" />)
    expect(html).toContain('data-feedback="correct"')
    expect(html).toContain('data-testid="feedback-correct"')
    expect(html).toContain('feedback-badge--correct')
    expect(html).toContain('feedback-stamp')
    expect(html).toContain('<svg')
    expect(html).toContain('M4 10.5l4 4 8-8.5')
    expect(html).toContain(t.feedbackCorrect)
  })

  it('renders wrong state with inline SVG cross icon and shake motion class', () => {
    const html = renderToStaticMarkup(<FeedbackBadge kind="wrong" />)
    expect(html).toContain('data-feedback="wrong"')
    expect(html).toContain('data-testid="feedback-wrong"')
    expect(html).toContain('feedback-badge--wrong')
    expect(html).toContain('feedback-shake')
    expect(html).toContain('<svg')
    expect(html).toContain('M5 5l10 10M15 5l-10 10')
    expect(html).toContain(t.feedbackWrong)
  })

  it('supports custom label and testid for both modes', () => {
    const ok = renderToStaticMarkup(<FeedbackBadge kind="correct" label="Exact match" testid="custom-ok" />)
    const err = renderToStaticMarkup(<FeedbackBadge kind="wrong" label="Try again" testid="custom-err" />)
    expect(ok).toContain('data-testid="custom-ok"')
    expect(ok).toContain('Exact match')
    expect(ok).toContain('<svg')
    expect(err).toContain('data-testid="custom-err"')
    expect(err).toContain('Try again')
    expect(err).toContain('<svg')
  })
})
