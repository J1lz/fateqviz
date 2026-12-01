import { Component, type ErrorInfo, type ReactNode } from 'react'
import { useI18n } from '../i18n'

export interface ErrorFallbackProps {
  onHome: () => void
  onReload: () => void
}

export function ErrorFallback({ onHome, onReload }: ErrorFallbackProps) {
  const { t } = useI18n()
  return (
    <div className="stage page-enter error-stage" data-testid="error-stage">
      <div className="stage__body error-stage__body">
        <section className="panel error-fallback" role="alert" data-testid="error-fallback">
          <svg
            className="error-fallback__icon"
            viewBox="0 0 24 24"
            role="img"
            aria-label={t.errorIcon}
            focusable="false"
          >
            <circle cx="12" cy="12" r="9.5" />
            <path d="M12 7.5v5.5M12 16.5v.5" />
          </svg>
          <h1 className="error-fallback__title">{t.crashTitle}</h1>
          <p className="error-fallback__body">{t.crashBody}</p>
          <div className="error-fallback__actions">
            <button type="button" className="btn btn--primary" data-testid="btn-crash-home" onClick={onHome}>
              {t.crashReturnHome}
            </button>
            <button type="button" className="btn" data-testid="btn-crash-reload" onClick={onReload}>
              {t.crashReload}
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}

interface ErrorBoundaryProps {
  resetKey: string
  onResetHome: () => void
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[fateqviz] render error', error, info.componentStack)
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false })
    }
  }

  private handleHome = (): void => {
    this.setState({ hasError: false })
    this.props.onResetHome()
  }

  private handleReload = (): void => {
    if (typeof window !== 'undefined') {
      window.location.reload()
    }
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return <ErrorFallback onHome={this.handleHome} onReload={this.handleReload} />
    }
    return this.props.children
  }
}
