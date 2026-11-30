import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Card } from '../../../shared/dbTypes'
import { useI18n } from '../../i18n'
import { cardEdit } from './draft'
import { CardImageControl } from './imageControl'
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
  imageBusy?: boolean
  onSave: (id: number, term: string, definition: string) => void
  onMove: (id: number, dir: 'up' | 'down') => void
  onDelete: (id: number) => void
  onPickImage: (id: number) => void
  onRemoveImage: (id: number) => void
}

export function CardRow({ card, n, first, last, imageBusy = false, onSave, onMove, onDelete, onPickImage, onRemoveImage }: Props) {
  const { t } = useI18n()
  const [term, setTerm] = useState(card.term)
  const [definition, setDefinition] = useState(card.definition)
  const [error, setError] = useState<string | null>(null)
  // Keep latest draft values in a ref so blur cannot read stale state if it fires before React flushes an input update.
  const draft = useRef({ term: card.term, definition: card.definition })
  // Server values win whenever they change (save, reorder reload).
  useEffect(() => {
    draft.current = { term: card.term, definition: card.definition }
    setTerm(card.term)
    setDefinition(card.definition)
  }, [card.term, card.definition])

  const commit = (field: 'term' | 'definition', value: string) => {
    const nextTerm = field === 'term' ? value : draft.current.term
    const nextDef = field === 'definition' ? value : draft.current.definition
    const r = cardEdit(card, nextTerm, nextDef)
    if (r === 'save') {
      setError(null)
      draft.current = { term: nextTerm, definition: nextDef }
      onSave(card.id, nextTerm, nextDef)
      return
    }
    setError(r === 'empty' ? t.errBothRequired : null)
    draft.current = { term: card.term, definition: card.definition }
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
        <input
          data-testid="card-term"
          aria-label={`${t.term} ${n}`}
          value={term}
          maxLength={5000}
          onChange={(e) => {
            draft.current.term = e.target.value
            setTerm(e.target.value)
          }}
          onBlur={(e) => commit('term', e.currentTarget.value)}
          onKeyDown={enter}
        />
        <input
          data-testid="card-def"
          aria-label={`${t.definition} ${n}`}
          value={definition}
          maxLength={5000}
          onChange={(e) => {
            draft.current.definition = e.target.value
            setDefinition(e.target.value)
          }}
          onBlur={(e) => commit('definition', e.currentTarget.value)}
          onKeyDown={enter}
        />
      </div>
      <CardImageControl
        imagePath={card.image_path}
        n={n}
        busy={imageBusy}
        onPick={() => onPickImage(card.id)}
        onRemove={() => onRemoveImage(card.id)}
      />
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
