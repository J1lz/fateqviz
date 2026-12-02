import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { defaultSettings, parseSettings, type AppSettings, type SettingsPatch } from '../shared/settings'
import { ErrorBoundary } from './components/ErrorBoundary'
import { TitleBar } from './components/TitleBar'
import { ImportPage } from './features/import/ImportPage'
import { callApi, mapError } from './features/sets/draft'
import { ALL, filterAfterEditor, type Filter } from './features/sets/folders'
import { HomePage } from './features/sets/HomePage'
import { SetEditor } from './features/sets/SetEditor'
import { SettingsPage } from './features/settings/SettingsPage'
import { StatsPage } from './features/stats/StatsPage'
import { FlashcardsPage } from './features/study/FlashcardsPage'
import { LearnPage } from './features/study/LearnPage'
import { MatchPage } from './features/study/MatchPage'
import { ReviewPage } from './features/study/ReviewPage'
import { TestPage } from './features/study/TestPage'
import { I18nProvider } from './i18n'
import {
  dispatchBack,
  getInitialTheme,
  minimizeAndroidApp,
  registerAndroidBackButton,
  syncSystemTheme
} from './platform'
import { langOf, STRINGS } from './strings'

export type View =
  | { kind: 'home' }
  | { kind: 'import'; folderId: number | null }
  | { kind: 'editor'; id: number }
  | { kind: 'flashcards'; id: number }
  | { kind: 'learn'; id: number }
  | { kind: 'test'; id: number }
  | { kind: 'review'; setId: number | null; returnTo: 'home' | 'editor' }
  | { kind: 'match'; id: number }
  | { kind: 'stats'; setId: number | null; returnTo: 'home' | 'editor' }
  | { kind: 'settings' }

export function backViewOf(view: View): View | null {
  switch (view.kind) {
    case 'home':
      return null
    case 'settings':
    case 'import':
    case 'editor':
      return { kind: 'home' }
    case 'flashcards':
    case 'learn':
    case 'test':
    case 'match':
      return { kind: 'editor', id: view.id }
    case 'review':
    case 'stats':
      return view.returnTo === 'editor' && view.setId !== null ? { kind: 'editor', id: view.setId } : { kind: 'home' }
  }
}

function getFallbackLang() {
  return langOf(typeof navigator === 'undefined' ? 'en' : navigator.language)
}

export function App() {
  const fallbackLang = getFallbackLang()
  const [view, setView] = useState<View>({ kind: 'home' })
  const [filter, setFilter] = useState<Filter>(ALL)
  const [settings, setSettings] = useState<AppSettings>(() => ({
    ...defaultSettings(fallbackLang),
    theme: getInitialTheme()
  }))
  const [settingsLoaded, setSettingsLoaded] = useState(false)
  const [settingsError, setSettingsError] = useState<string | null>(null)
  const settingsQueue = useRef<Promise<unknown>>(Promise.resolve())
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const viewRef = useRef(view)
  viewRef.current = view

  useEffect(() => {
    return registerAndroidBackButton(() => {
      dispatchBack(() => {
        const prev = backViewOf(viewRef.current)
        if (prev) setView(prev)
        else minimizeAndroidApp()
      })
    })
  }, [])

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = settings.theme
    document.documentElement.dataset.reducedMotion = settings.reducedMotion ? 'true' : 'false'
  }, [settings.theme, settings.reducedMotion])

  useEffect(() => {
    if (!settingsLoaded) return
    void syncSystemTheme(settings.theme)
  }, [settingsLoaded, settings.theme])

  const reloadSettings = useCallback(async () => {
    const res = await callApi(window.fateqviz.db.getSettings())
    if (res.ok) {
      const parsed = parseSettings(res.data, fallbackLang)
      setSettings(parsed)
      setSettingsError(null)
    } else {
      setSettingsError(mapError(res.error, STRINGS[settingsRef.current.language]))
    }
    setSettingsLoaded(true)
  }, [fallbackLang])

  useEffect(() => {
    void reloadSettings()
  }, [reloadSettings])

  const updateSettings = useCallback(
    (patch: SettingsPatch): Promise<void> => {
      const optimistic: AppSettings = { ...settingsRef.current, ...patch }
      settingsRef.current = optimistic
      setSettings(optimistic)
      setSettingsError(null)

      const run = settingsQueue.current.then(async () => {
        const res = await callApi(window.fateqviz.db.updateSettings(patch))
        if (res.ok) {
          const synced = parseSettings(res.data, fallbackLang)
          settingsRef.current = synced
          setSettings(synced)
          setSettingsError(null)
        } else {
          setSettingsError(mapError(res.error, STRINGS[settingsRef.current.language]))
          const latest = await callApi(window.fateqviz.db.getSettings())
          if (latest.ok) {
            const recovered = parseSettings(latest.data, fallbackLang)
            settingsRef.current = recovered
            setSettings(recovered)
          }
        }
      })
      settingsQueue.current = run
      return run
    },
    [fallbackLang]
  )

  const viewKey = JSON.stringify(view)

  return (
    <I18nProvider lang={settings.language}>
      <div className="app" data-settings-loaded={settingsLoaded}>
        <TitleBar />
        <main className="content">
          <ErrorBoundary resetKey={viewKey} onResetHome={() => setView({ kind: 'home' })}>
            {view.kind === 'home' ? (
            <HomePage
              key="home"
              filter={filter}
              settingsLoaded={settingsLoaded}
              onFilter={setFilter}
              onOpen={(id) => setView({ kind: 'editor', id })}
              onImport={(folderId) => setView({ kind: 'import', folderId })}
              onReview={() => setView({ kind: 'review', setId: null, returnTo: 'home' })}
              onStats={() => setView({ kind: 'stats', setId: null, returnTo: 'home' })}
              onSettings={() => {
                setSettingsError(null)
                setView({ kind: 'settings' })
              }}
              onRestoredSettings={reloadSettings}
            />
          ) : view.kind === 'settings' ? (
            <SettingsPage
              key="settings"
              settings={settings}
              loaded={settingsLoaded}
              saveError={settingsError}
              onUpdate={updateSettings}
              onBack={() => setView({ kind: 'home' })}
            />
          ) : view.kind === 'import' ? (
            <ImportPage
              key="import"
              initialFolderId={view.folderId}
              onBack={() => setView({ kind: 'home' })}
              onImported={(id) => setView({ kind: 'editor', id })}
            />
          ) : view.kind === 'flashcards' ? (
            <FlashcardsPage
              key={`flashcards-${view.id}`}
              setId={view.id}
              defaultShuffle={settings.defaultShuffle}
              ttsVoiceUri={settings.ttsVoiceUri}
              onBack={() => setView({ kind: 'editor', id: view.id })}
            />
          ) : view.kind === 'learn' ? (
            <LearnPage
              key={`learn-${view.id}`}
              setId={view.id}
              onBack={() => setView({ kind: 'editor', id: view.id })}
            />
          ) : view.kind === 'test' ? (
            <TestPage
              key={`test-${view.id}`}
              setId={view.id}
              onBack={() => setView({ kind: 'editor', id: view.id })}
            />
          ) : view.kind === 'review' ? (
            <ReviewPage
              key={`review-${view.setId ?? 'all'}`}
              setId={view.setId}
              onBack={() =>
                setView(view.returnTo === 'editor' && view.setId !== null ? { kind: 'editor', id: view.setId } : { kind: 'home' })
              }
            />
          ) : view.kind === 'match' ? (
            <MatchPage
              key={`match-${view.id}`}
              setId={view.id}
              onBack={() => setView({ kind: 'editor', id: view.id })}
            />
          ) : view.kind === 'stats' ? (
            <StatsPage
              key={`stats-${view.setId ?? 'all'}-${view.returnTo}`}
              initialSetId={view.setId}
              returnTo={view.returnTo}
              onBack={() =>
                setView(view.returnTo === 'editor' && view.setId !== null ? { kind: 'editor', id: view.setId } : { kind: 'home' })
              }
            />
          ) : (
            // Home and editor remount on return, so lists, due counts and card stars are always fresh.
            <SetEditor
              key={`editor-${view.id}`}
              setId={view.id}
              onStudy={() => setView({ kind: 'flashcards', id: view.id })}
              onLearn={() => setView({ kind: 'learn', id: view.id })}
              onTest={() => setView({ kind: 'test', id: view.id })}
              onReview={() => setView({ kind: 'review', setId: view.id, returnTo: 'editor' })}
              onMatch={() => setView({ kind: 'match', id: view.id })}
              onStats={() => setView({ kind: 'stats', setId: view.id, returnTo: 'editor' })}
              onBack={(folderId) => {
                if (folderId !== undefined) setFilter((f) => filterAfterEditor(f, folderId))
                setView({ kind: 'home' })
              }}
            />
          )}
          </ErrorBoundary>
        </main>
      </div>
    </I18nProvider>
  )
}
