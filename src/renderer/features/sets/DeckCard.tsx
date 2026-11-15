import type { SetWithCount } from '../../../shared/dbTypes'
import { cardCountLabel } from '../../../shared/plural'
import { lang } from '../../strings'

// Tile look: texture only on the two decorative zones, text only on flat paper (label and pill).
export function DeckCard({ set, index, onOpen }: { set: SetWithCount; index: number; onOpen: () => void }) {
  return (
    <button type="button" className={`deck deck--t${index % 6}`} data-testid="deck" onClick={onOpen}>
      <span className="deck__inner">
        <span className="deck__zone" aria-hidden="true" />
        <span className="deck__label"><span className="deck__clamp" data-testid="deck-title">{set.title}</span></span>
        <span className="deck__zone deck__zone--bottom">
          <span className="deck__pill" data-testid="deck-count">{cardCountLabel(set.card_count, lang)}</span>
        </span>
      </span>
    </button>
  )
}
