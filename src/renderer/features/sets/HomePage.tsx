import { useCallback, useEffect, useState } from 'react'
import type { SetWithCount } from '../../../shared/dbTypes'
import { t } from '../../strings'
import { DeckCard } from './DeckCard'
import { callApi, mapError } from './draft'
import { ErrorNote } from './Modal'
import { NewSetDialog } from './NewSetDialog'
import './sets.css'

export function HomePage({ onOpen }: { onOpen: (id: number) => void }) {
  const [sets, setSets] = useState<SetWithCount[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const load = useCallback(async () => {
    const r = await callApi(window.fateqviz.db.listSets())
    if (r.ok) {
      setSets(r.data)
      setError(null)
    } else setError(mapError(r.error, t))
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="page" data-testid="home" data-loaded={sets !== null}>
      <div className="page__head">
        <h1 className="banner">{t.mySets}</h1>
        <button type="button" className="btn btn--primary" data-testid="btn-new-set" onClick={() => setCreating(true)}>
          + {t.newSet}
        </button>
      </div>
      {error && <ErrorNote text={error} />}
      {sets?.length === 0 && (
        <div className="empty" data-testid="empty">
          <p className="empty__title">{t.noSets}</p>
          <p>{t.noSetsHint}</p>
          <button type="button" className="btn btn--primary" data-testid="btn-empty-new" onClick={() => setCreating(true)}>
            + {t.newSet}
          </button>
        </div>
      )}
      <div className="grid">
        {sets?.map((s, i) => <DeckCard key={s.id} set={s} index={i} onOpen={() => onOpen(s.id)} />)}
      </div>
      {creating && <NewSetDialog onCancel={() => setCreating(false)} onCreated={onOpen} />}
    </div>
  )
}
