import { useState } from 'react'
import { TitleBar } from './components/TitleBar'
import { ImportPage } from './features/import/ImportPage'
import { ALL, filterAfterEditor, type Filter } from './features/sets/folders'
import { HomePage } from './features/sets/HomePage'
import { SetEditor } from './features/sets/SetEditor'
import { FlashcardsPage } from './features/study/FlashcardsPage'
import { LearnPage } from './features/study/LearnPage'
import { MatchPage } from './features/study/MatchPage'
import { ReviewPage } from './features/study/ReviewPage'
import { TestPage } from './features/study/TestPage'
import { StatsPage } from './features/stats/StatsPage'

type View =
  | { kind: 'home' }
  | { kind: 'import'; folderId: number | null }
  | { kind: 'editor'; id: number }
  | { kind: 'flashcards'; id: number }
  | { kind: 'learn'; id: number }
  | { kind: 'test'; id: number }
  | { kind: 'review'; setId: number | null; returnTo: 'home' | 'editor' }
  | { kind: 'match'; id: number }
  | { kind: 'stats'; setId: number | null; returnTo: 'home' | 'editor' }

export function App() {
  const [view, setView] = useState<View>({ kind: 'home' })
  const [filter, setFilter] = useState<Filter>(ALL)
  return (
    <div className="app">
      <TitleBar />
      <main className="content">
        {view.kind === 'home' ? (
          <HomePage
            key="home"
            filter={filter}
            onFilter={setFilter}
            onOpen={(id) => setView({ kind: 'editor', id })}
            onImport={(folderId) => setView({ kind: 'import', folderId })}
            onReview={() => setView({ kind: 'review', setId: null, returnTo: 'home' })}
            onStats={() => setView({ kind: 'stats', setId: null, returnTo: 'home' })}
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
      </main>
    </div>
  )
}
