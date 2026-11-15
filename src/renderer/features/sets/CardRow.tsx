import { useEffect, useState, type KeyboardEvent } from 'react'
import type { Card } from '../../../shared/dbTypes'
import { t } from '../../strings'
import { cardEdit } from './draft'
import { ErrorNote } from './Modal'

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d={d} />
  </svg>
)

interface Props {
  card: Card
  n: number
  first: boolean
  last: boolean
  onSave: (id: number, term: string, definition: string) => void
  onMove: (id: number, dir: 'up' | 'down') => void
  onDelete: (id: number) => void
}

export function CardRow({ card, n, first, last, onSave, onMove, onDelete }: Props) {
  const [term, setTerm] = useState(card.term)
  const [definition, setDefinition] = useState(card.definition)
  const [error, setError] = useState<string | null>(null)
  // Server values win whenever they change (save, reorder reload).
  useEffect(() => {
    setTerm(card.term)
    setDefinition(card.definition)
  }, [card.term, card.definition])

  const commit = () => {
    const r = cardEdit(card, term, definition)
    if (r === 'save') {
      setError(null)
      onSave(card.id, term, definition)
      return
    }
    setError(r === 'empty' ? t.errBothRequired : null)
    setTerm(card.term)
    setDefinition(card.definition)
  }
  // Enter leaves the field: one code path (blur) does the save.
  const enter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') e.currentTarget.blur()
  }

  return (
    <li className="crow" data-testid="card-row">
      <span className="crow__n" aria-hidden="true">{n}</span>
      <div className="crow__fields">
        <input data-testid="card-term" aria-label={`${t.term} ${n}`} value={term} maxLength={5000} onChange={(e) => setTerm(e.target.value)} onBlur={commit} onKeyDown={enter} />
        <input data-testid="card-def" aria-label={`${t.definition} ${n}`} value={definition} maxLength={5000} onChange={(e) => setDefinition(e.target.value)} onBlur={commit} onKeyDown={enter} />
      </div>
      <div className="crow__actions">
        <button type="button" className="icon-btn" data-testid="card-up" aria-label={`${t.moveUp} ${n}`} disabled={first} onClick={() => onMove(card.id, 'up')}>
          <Icon d="M3 10l5-5 5 5" />
        </button>
        <button type="button" className="icon-btn" data-testid="card-down" aria-label={`${t.moveDown} ${n}`} disabled={last} onClick={() => onMove(card.id, 'down')}>
          <Icon d="M3 6l5 5 5-5" />
        </button>
        <button type="button" className="icon-btn icon-btn--danger" data-testid="card-delete" aria-label={`${t.deleteCard} ${n}`} onClick={() => onDelete(card.id)}>
          <Icon d="M3 3l10 10M13 3L3 13" />
        </button>
      </div>
      {error && (
        <div className="crow__error">
          <ErrorNote text={error} testid="card-error" />
        </div>
      )}
    </li>
  )
}
