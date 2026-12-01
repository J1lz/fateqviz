import { useEffect, useState } from 'react'
import logoUrl from '../../../assets/icon-64.png'
import type { AppPlatform } from '../global'
import { useI18n } from '../i18n'
import { getPlatform } from '../platform'
import './TitleBar.css'

const Star = () => (
  <svg className="titlebar__deco" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.1 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z" />
  </svg>
)

export function TitleBar({ platform }: { platform?: AppPlatform } = {}) {
  const { t } = useI18n()
  const [maxed, setMaxed] = useState(false)
  const resolved = platform ?? getPlatform()
  const isAndroid = resolved === 'android'
  // Preload API may be missing (preload failed): keep the bar, disable the buttons.
  const real = !isAndroid && typeof window !== 'undefined' ? (window.fateqviz as Window['fateqviz'] | undefined) : undefined
  if (!isAndroid && typeof window !== 'undefined' && !real) {
    console.error('window.fateqviz is missing: preload did not run, window buttons disabled')
  }
  const api = real ?? { minimize() {}, toggleMaximize() {}, close() {} }
  useEffect(() => {
    if (isAndroid || !real) return
    void real.isMaximized().then(setMaxed)
    return real.onMaximizeChange(setMaxed)
  }, [isAndroid, real])

  if (isAndroid) {
    return (
      <header className="titlebar titlebar--android" data-testid="titlebar" data-platform="android">
        <div className="titlebar__title">
          <img className="titlebar__logo" src={logoUrl} alt="" width={24} height={24} draggable={false} data-testid="logo" />
          <span>{t.appTitle}</span>
          <Star />
        </div>
      </header>
    )
  }

  return (
    <header className="titlebar" data-testid="titlebar" onDoubleClick={() => api.toggleMaximize()}>
      <div className="titlebar__title">
        <img className="titlebar__logo" src={logoUrl} alt="" width={24} height={24} draggable={false} data-testid="logo" />
        <span>{t.appTitle}</span>
        <Star />
      </div>
      <div className="titlebar__buttons" onDoubleClick={(e) => e.stopPropagation()}>
        <button type="button" className="tb-btn" data-testid="btn-minimize" aria-label={t.minimize} disabled={!real} onClick={() => api.minimize()}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 12h10" /></svg>
        </button>
        <button
          type="button"
          className="tb-btn"
          data-testid="btn-maximize"
          data-maximized={maxed}
          aria-label={maxed ? t.restore : t.maximize}
          disabled={!real}
          onClick={() => api.toggleMaximize()}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            {maxed ? <path d="M5 5V2h9v9h-3M2 5h9v9H2z" /> : <path d="M2.5 2.5h11v11h-11z" />}
          </svg>
        </button>
        <button type="button" className="tb-btn tb-btn--close" data-testid="btn-close" aria-label={t.close} disabled={!real} onClick={() => api.close()}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
        </button>
      </div>
    </header>
  )
}
