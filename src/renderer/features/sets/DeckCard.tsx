import type { CSSProperties, MouseEvent } from 'react'
import type { SetWithCount } from '../../../shared/dbTypes'
import { cardCountLabel } from '../../../shared/plural'
import { useI18n } from '../../i18n'

const STAGGER_CAP = 8

// Playing-card tile: cream face, thick outer outline, thin inset frame (double outline).
// Texture lives only in the two decorative zones (thin top band, lower halftone zone).
// Text sits only on flat paper: the title area and the count pill.
export function DeckCard({
  set,
  index,
  onOpen,
  onContextMenu
}: {
  set: SetWithCount
  index: number
  onOpen: () => void
  onContextMenu?: (e: MouseEvent<HTMLButtonElement>) => void
}) {
  const { lang } = useI18n()
  const stagger = index < STAGGER_CAP
  const style = stagger ? ({ '--stagger-i': index } as CSSProperties) : undefined
  return (
    <button
      type="button"
      className={`deck deck--t${index % 6}${stagger ? ' deck--stagger' : ''}`}
      style={style}
      data-testid="deck"
      data-set-id={set.id}
      onClick={onOpen}
      onContextMenu={onContextMenu}
    >
      <span className="deck__inner">
        <span className="deck__zone deck__zone--top" aria-hidden="true" />
        <span className="deck__label"><span className="deck__clamp" data-testid="deck-title">{set.title}</span></span>
        <span className="deck__zone deck__zone--bottom">
          <span className="deck__pill" data-testid="deck-count">{cardCountLabel(set.card_count, lang)}</span>
        </span>
      </span>
    </button>
  )
}
