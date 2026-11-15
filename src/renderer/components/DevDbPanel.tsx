import { useCallback, useEffect, useState } from 'react'
import type { SetWithCount } from '../../shared/dbTypes'
import { t } from '../strings'
import './DevDbPanel.css'

// TEMPORARY stage 1 panel: proves persistence through the real IPC path. Replaced at stage 2.
export function DevDbPanel() {
  const [sets, setSets] = useState<SetWithCount[] | null>(null)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    const r = await window.fateqviz.db.listSets()
    if (r.ok) setSets(r.data)
    setError(!r.ok)
  }, [])
  useEffect(() => void load(), [load])

  const create = async () => {
    const r = await window.fateqviz.db.createSet({
      title: `${t.testSetName} ${(sets?.length ?? 0) + 1}`,
      cards: t.sampleCards.map(([term, definition]) => ({ term, definition }))
    })
    setError(!r.ok)
    if (r.ok) await load()
  }

  return (
    <section className="dev-db" data-testid="dev-db-panel" data-loaded={sets !== null}>
      <h2>{t.devDbTitle}</h2>
      <button type="button" data-testid="btn-create-test-set" onClick={create}>
        {t.createTestSet}
      </button>
      {error && <p className="dev-db-error">{t.dbError}</p>}
      {sets?.length === 0 && <p>{t.noSets}</p>}
      <ul>
        {sets?.map((s) => (
          <li key={s.id} data-testid="set-row">
            <span data-testid="set-title">{s.title}</span>
            <span data-testid="set-count">
              {s.card_count} {t.cardsWord}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
