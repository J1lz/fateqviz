import { cardImageUrl } from '../../../shared/media'
import { useI18n } from '../../i18n'

interface Props {
  imagePath: string | null
  n: number
  busy?: boolean
  onPick: () => void
  onRemove: () => void
}

function ImageIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <rect x="2" y="3" width="12" height="10" rx="1.5" />
      <circle cx="5.5" cy="6.2" r="1.1" />
      <path d="M2.5 11.5l3.2-3.1 2.2 2.1 2.1-2.2 3.5 3.2" />
    </svg>
  )
}

function ReplaceIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M3 7a5 5 0 0 1 8.8-2.8L13 5.5" />
      <path d="M13 2.5v3h-3" />
      <path d="M13 9a5 5 0 0 1-8.8 2.8L3 10.5" />
      <path d="M3 13.5v-3h3" />
    </svg>
  )
}

function RemoveIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M4 4l8 8M12 4L4 12" />
    </svg>
  )
}

export function CardImageControl({ imagePath, n, busy = false, onPick, onRemove }: Props) {
  const { t } = useI18n()
  const url = cardImageUrl(imagePath)

  if (!url) {
    return (
      <div className="crow__media">
        <button
          type="button"
          className="icon-btn"
          data-testid="card-add-image"
          aria-label={`${t.addImage} ${n}`}
          title={t.addImage}
          disabled={busy}
          onClick={onPick}
        >
          <ImageIcon />
        </button>
      </div>
    )
  }

  return (
    <div className="crow__media" data-testid="card-image-control">
      <div className="crow__thumb-frame">
        <img
          className="crow__thumb"
          data-testid="card-image-thumb"
          src={url}
          alt={`${t.cardImageAlt} ${n}`}
        />
      </div>
      <button
        type="button"
        className="icon-btn"
        data-testid="card-replace-image"
        aria-label={`${t.replaceImage} ${n}`}
        title={t.replaceImage}
        disabled={busy}
        onClick={onPick}
      >
        <ReplaceIcon />
      </button>
      <button
        type="button"
        className="icon-btn icon-btn--danger"
        data-testid="card-remove-image"
        aria-label={`${t.removeImage} ${n}`}
        title={t.removeImage}
        disabled={busy}
        onClick={onRemove}
      >
        <RemoveIcon />
      </button>
    </div>
  )
}
