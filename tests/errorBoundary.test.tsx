import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ErrorBoundary, ErrorFallback } from '../src/renderer/components/ErrorBoundary'
import { I18nProvider } from '../src/renderer/i18n'
import { STRINGS } from '../src/renderer/strings'

describe('ErrorBoundary and ErrorFallback', () => {
  it('getDerivedStateFromError marks boundary as errored', () => {
    expect(ErrorBoundary.getDerivedStateFromError()).toEqual({ hasError: true })
  })

  it('ErrorFallback renders flat-paper alert with inline SVG icon and EN recovery actions', () => {
    const html = renderToStaticMarkup(
      <I18nProvider lang="en">
        <ErrorFallback onHome={() => {}} onReload={() => {}} />
      </I18nProvider>
    )
    expect(html).toContain('role="alert"')
    expect(html).toContain('data-testid="error-fallback"')
    expect(html).toContain('<svg')
    expect(html).toContain('type="button"')
    expect(html).toContain('data-testid="btn-crash-home"')
    expect(html).toContain('data-testid="btn-crash-reload"')
    expect(html).toContain(STRINGS.en.crashTitle)
    expect(html).toContain(STRINGS.en.crashBody)
    expect(html).toContain(STRINGS.en.crashReturnHome)
    expect(html).toContain(STRINGS.en.crashReload)
  })

  it('ErrorFallback renders localized RU crash messages', () => {
    const html = renderToStaticMarkup(
      <I18nProvider lang="ru">
        <ErrorFallback onHome={() => {}} onReload={() => {}} />
      </I18nProvider>
    )
    expect(html).toContain(STRINGS.ru.crashTitle)
    expect(html).toContain(STRINGS.ru.crashBody)
    expect(html).toContain(STRINGS.ru.crashReturnHome)
    expect(html).toContain(STRINGS.ru.crashReload)
  })

  it('ErrorBoundary renders children normally when no error occurs', () => {
    const html = renderToStaticMarkup(
      <I18nProvider lang="en">
        <ErrorBoundary resetKey="home" onResetHome={() => {}}>
          <div data-testid="child">ok</div>
        </ErrorBoundary>
      </I18nProvider>
    )
    expect(html).toContain('data-testid="child"')
    expect(html).not.toContain('data-testid="error-fallback"')
  })
})
