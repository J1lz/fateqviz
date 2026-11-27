import { useState } from 'react'
import { TitleBar } from './components/TitleBar'
import { ALL, filterAfterEditor, type Filter } from './features/sets/folders'
import { HomePage } from './features/sets/HomePage'
import { SetEditor } from './features/sets/SetEditor'

type View = { kind: 'home' } | { kind: 'editor'; id: number }

export function App() {
  const [view, setView] = useState<View>({ kind: 'home' })
  const [filter, setFilter] = useState<Filter>(ALL)
  return (
    <div className="app">
      <TitleBar />
      <main className="content">
        {view.kind === 'home' ? (
          <HomePage filter={filter} onFilter={setFilter} onOpen={(id) => setView({ kind: 'editor', id })} />
        ) : (
          // Home remounts on return, so the list is always fresh.
          <SetEditor
            key={view.id}
            setId={view.id}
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
