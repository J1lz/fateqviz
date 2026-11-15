import { t } from '../../strings'
import { Modal } from './Modal'

export function ConfirmDialog({ title, body, onConfirm, onCancel }: { title: string; body: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Modal title={title} onCancel={onCancel}>
      <p className="dialog__body" data-testid="confirm-body">{body}</p>
      <div className="dialog__actions">
        <button type="button" className="btn" data-testid="confirm-cancel" onClick={onCancel}>{t.cancel}</button>
        <button type="button" className="btn btn--danger" data-testid="confirm-ok" onClick={onConfirm}>{t.delete}</button>
      </div>
    </Modal>
  )
}
