import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import type { DueSummary, Folder, SetWithCount } from '../../../shared/dbTypes'
import { cardCountLabel, setCountLabel } from '../../../shared/plural'
import { useI18n } from '../../i18n'
import { pushBackHandler } from '../../platform'
import { ConfirmDialog } from './ConfirmDialog'
import { DeckCard } from './DeckCard'
import { callApi, mapError } from './draft'
import { FolderDialog } from './FolderDialog'
import { ALL, UNSORTED, countSets, filterSets, sameFilter, selectionAfterDelete, validFilter, type Filter } from './folders'
import { ErrorNote } from './Modal'
import { NewSetDialog } from './NewSetDialog'
import { BackupDialog } from '../import/BackupDialog'
import './sets.css'

export function HomePage({
  filter,
  settingsLoaded = true,
  onFilter,
  onOpen,
  onImport,
  onReview,
  onStats,
  onSettings,
  onRestoredSettings
}: {
  filter: Filter
  settingsLoaded?: boolean
  onFilter: (f: Filter) => void
  onOpen: (id: number) => void
  onImport: (folderId: number | null) => void
  onReview: () => void
  onStats: () => void
  onSettings: () => void
  onRestoredSettings: () => Promise<void>
}) {
  const { lang, t } = useI18n()
  const [sets, setSets] = useState<SetWithCount[] | null>(null)
  const [folders, setFolders] = useState<Folder[] | null>(null)
  const [dueSummary, setDueSummary] = useState<DueSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [backupOpen, setBackupOpen] = useState(false)
  const [folderModal, setFolderModal] = useState<'new' | 'rename' | null>(null)
  const [deletingFolder, setDeletingFolder] = useState(false)
  const [contextMenu, setContextMenu] = useState<{
    set: SetWithCount
    x: number
    y: number
    alignRight?: boolean
    trigger: HTMLButtonElement | null
  } | null>(null)
  const [deletingSet, setDeletingSet] = useState<SetWithCount | null>(null)
  const [deletingSetBusy, setDeletingSetBusy] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuDeleteRef = useRef<HTMLButtonElement>(null)

  const load = useCallback(async () => {
    const [sr, fr, dr] = await Promise.all([
      callApi(window.fateqviz.db.listSets()),
      callApi(window.fateqviz.db.listFolders()),
      callApi(window.fateqviz.db.getDueSummary())
    ])
    if (!sr.ok) return setError(mapError(sr.error, t))
    if (!fr.ok) return setError(mapError(fr.error, t))
    if (!dr.ok) return setError(mapError(dr.error, t))
    setSets(sr.data)
    setFolders(fr.data)
    setDueSummary(dr.data)
    setError(null)
  }, [t])
  useEffect(() => {
    void load()
  }, [load])

  const loaded = settingsLoaded && sets !== null && folders !== null && dueSummary !== null
  const active = folders ? validFilter(filter, folders) : filter
  const selectedFolder = active.kind === 'folder' ? folders?.find((f) => f.id === active.id) ?? null : null
  const counts = sets && folders ? countSets(sets, folders) : { all: 0, unsorted: 0, byFolder: {} as Record<number, number> }
  const visible = sets ? filterSets(sets, active) : []

  const removeFolder = async () => {
    if (!selectedFolder) return
    const id = selectedFolder.id
    const r = await callApi(window.fateqviz.db.deleteFolder(id))
    setDeletingFolder(false)
    if (!r.ok) {
      setError(mapError(r.error, t))
      return
    }
    onFilter(selectionAfterDelete(active, id))
    await load()
  }

  const openContextMenu = (set: SetWithCount, e: ReactMouseEvent<HTMLButtonElement>) => {
    e.preventDefault()
    const trigger = e.currentTarget
    let x = e.clientX
    let y = e.clientY
    if (x === 0 && y === 0) {
      const rect = trigger.getBoundingClientRect()
      x = Math.round(rect.left + rect.width / 2)
      y = Math.round(rect.top + rect.height / 2)
    }
    setContextMenu({ set, x, y, trigger })
  }

  const openActionsMenu = (set: SetWithCount, e: ReactMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    const trigger = e.currentTarget
    const rect = trigger.getBoundingClientRect()
    setContextMenu({
      set,
      x: Math.round(rect.right),
      y: Math.round(rect.bottom + 4),
      alignRight: true,
      trigger
    })
  }

  useLayoutEffect(() => {
    if (!contextMenu || !menuRef.current) return
    const el = menuRef.current
    const rect = el.getBoundingClientRect()
    const pad = 8
    const titlebarRect = document.querySelector('[data-testid="titlebar"]')?.getBoundingClientRect()
    const minTop = titlebarRect && titlebarRect.bottom > 0 ? Math.ceil(titlebarRect.bottom) + 4 : 44
    const maxLeft = Math.max(pad, window.innerWidth - rect.width - pad)
    const maxTop = Math.max(minTop, window.innerHeight - rect.height - pad)
    const targetX = contextMenu.alignRight ? contextMenu.x - rect.width : contextMenu.x
    const clampedX = Math.min(Math.max(pad, targetX), maxLeft)
    const clampedY = Math.min(Math.max(minTop, contextMenu.y), maxTop)
    el.style.left = `${clampedX}px`
    el.style.top = `${clampedY}px`
  }, [contextMenu])

  useEffect(() => {
    if (!contextMenu) return
    menuDeleteRef.current?.focus()
    const close = () => setContextMenu(null)
    const closeWithFocus = () => {
      const trigger = contextMenu.trigger
      setContextMenu(null)
      if (trigger?.isConnected) trigger.focus()
    }
    const popBack = pushBackHandler(closeWithFocus)
    const onOutsideDown = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return
      close()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeWithFocus()
      }
    }
    const onScroll = () => close()
    const onResize = () => close()
    const onBlur = () => close()
    document.addEventListener('pointerdown', onOutsideDown)
    document.addEventListener('mousedown', onOutsideDown)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onResize)
    window.addEventListener('blur', onBlur)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      popBack()
      document.removeEventListener('pointerdown', onOutsideDown)
      document.removeEventListener('mousedown', onOutsideDown)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [contextMenu])

  const handleMenuDelete = () => {
    if (!contextMenu) return
    const { set, trigger } = contextMenu
    if (trigger?.isConnected) trigger.focus()
    setContextMenu(null)
    setDeletingSet(set)
  }

  const removeSet = async () => {
    if (!deletingSet || deletingSetBusy) return
    setDeletingSetBusy(true)
    const r = await callApi(window.fateqviz.db.deleteSet(deletingSet.id))
    setDeletingSetBusy(false)
    setDeletingSet(null)
    if (!r.ok) {
      setError(mapError(r.error, t))
      return
    }
    await load()
  }

  return (
    <div className="stage page-enter" data-testid="home" data-loaded={loaded}>
      <StageCorners />
      <div className="stage__body">
        <header className="stage__head">
          <div className="stage__heading">
            <Star className="stage__star" />
            <h1 className="stage__title" data-testid="home-heading">{selectedFolder ? selectedFolder.name : t.mySets}</h1>
            <Star className="stage__star" />
          </div>
          <div className="page__actions stage__actions">
            {selectedFolder && (
              <>
                <button type="button" className="btn" data-testid="btn-rename-folder" onClick={() => setFolderModal('rename')}>
                  {t.rename}
                </button>
                <button type="button" className="btn btn--danger" data-testid="btn-delete-folder" onClick={() => setDeletingFolder(true)}>
                  {t.deleteFolder}
                </button>
              </>
            )}
            <button
              type="button"
              className="btn btn--with-badge"
              data-testid="btn-review-due"
              disabled={!dueSummary || dueSummary.totalCards === 0}
              onClick={onReview}
            >
              <span>{t.reviewDueBtn}</span>
              <span
                className="btn__badge"
                data-testid="home-due-count"
                data-count={dueSummary?.totalDue ?? 0}
              >
                {dueSummary?.totalDue ?? 0}
              </span>
            </button>
            <button
              type="button"
              className="btn"
              data-testid="btn-stats"
              onClick={onStats}
            >
              {t.statsBtn}
            </button>
            <button
              type="button"
              className="btn"
              data-testid="btn-backup"
              onClick={() => setBackupOpen(true)}
            >
              {t.backupBtn}
            </button>
            <button
              type="button"
              className="btn"
              data-testid="btn-import"
              onClick={() => onImport(selectedFolder ? selectedFolder.id : null)}
            >
              {t.importBtn}
            </button>
            <button
              type="button"
              className="btn"
              data-testid="btn-settings"
              onClick={onSettings}
            >
              {t.settingsBtn}
            </button>
            <button type="button" className="btn btn--primary" data-testid="btn-new-set" onClick={() => setCreating(true)}>
              + {t.newSet}
            </button>
          </div>
        </header>
        <div className="stage__rule" aria-hidden="true">
          <Star className="stage__rule-star" />
        </div>
        <div className="stage__scroll">
          <div className="filter-bar" role="group" aria-label={t.foldersFilter} data-testid="filter-bar">
            <button
              type="button"
              className={`pill${sameFilter(active, ALL) ? ' pill--active' : ''}`}
              aria-pressed={sameFilter(active, ALL)}
              data-testid="pill-all"
              onClick={() => onFilter(ALL)}
            >
              <span>{t.allSets}</span>
              <span className="pill__count" data-testid="pill-all-count">{counts.all}</span>
            </button>
            <button
              type="button"
              className={`pill${sameFilter(active, UNSORTED) ? ' pill--active' : ''}`}
              aria-pressed={sameFilter(active, UNSORTED)}
              data-testid="pill-unsorted"
              onClick={() => onFilter(UNSORTED)}
            >
              <span>{t.unsorted}</span>
              <span className="pill__count" data-testid="pill-unsorted-count">{counts.unsorted}</span>
            </button>
            {folders?.map((f) => {
              const sel = active.kind === 'folder' && active.id === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  className={`pill${sel ? ' pill--active' : ''}`}
                  aria-pressed={sel}
                  data-testid="pill-folder"
                  data-folder-id={f.id}
                  onClick={() => onFilter({ kind: 'folder', id: f.id })}
                >
                  <span className="pill__name" data-testid="pill-folder-name">{f.name}</span>
                  <span className="pill__count" data-testid="pill-folder-count">{counts.byFolder[f.id] ?? 0}</span>
                </button>
              )
            })}
            <button type="button" className="pill pill--new" data-testid="btn-new-folder" onClick={() => setFolderModal('new')}>
              + {t.newFolder}
            </button>
          </div>
          {error && <ErrorNote text={error} />}
          {loaded && visible.length === 0 && (
            <div className="empty" data-testid="empty">
              <p className="empty__title" data-testid="empty-title">{selectedFolder ? t.emptyFolder : sets.length === 0 ? t.noSets : t.emptyUnsorted}</p>
              <p data-testid="empty-hint">{selectedFolder ? t.emptyFolderHint : sets.length === 0 ? t.noSetsHint : t.emptyUnsortedHint}</p>
              <div className="empty__actions">
                <button type="button" className="btn btn--primary" data-testid="btn-empty-new" onClick={() => setCreating(true)}>
                  + {t.newSet}
                </button>
                {sets.length === 0 && (
                  <button
                    type="button"
                    className="btn"
                    data-testid="btn-empty-import"
                    onClick={() => onImport(selectedFolder ? selectedFolder.id : null)}
                  >
                    {t.importBtn}
                  </button>
                )}
              </div>
            </div>
          )}
          <div className="grid">
            {visible.map((s, i) => (
              <DeckCard
                key={s.id}
                set={s}
                index={i}
                onOpen={() => onOpen(s.id)}
                onContextMenu={(e) => openContextMenu(s, e)}
                onActionsClick={(e) => openActionsMenu(s, e)}
              />
            ))}
          </div>
        </div>
      </div>
      {backupOpen && (
        <BackupDialog
          onClose={() => setBackupOpen(false)}
          onRestored={async () => {
            await onRestoredSettings()
            onFilter(ALL)
            await load()
          }}
        />
      )}
      {creating && (
        <NewSetDialog
          folderId={selectedFolder ? selectedFolder.id : null}
          onCancel={() => setCreating(false)}
          onCreated={onOpen}
        />
      )}
      {folderModal && folders && (
        <FolderDialog
          folder={folderModal === 'rename' ? selectedFolder ?? undefined : undefined}
          folders={folders}
          onCancel={() => setFolderModal(null)}
          onSaved={async (f) => {
            setFolderModal(null)
            onFilter({ kind: 'folder', id: f.id })
            await load()
          }}
        />
      )}
      {deletingFolder && selectedFolder && (
        <ConfirmDialog
          title={t.confirmDeleteFolderTitle}
          body={t.confirmDeleteFolderBody
            .replace('{name}', selectedFolder.name)
            .replace('{count}', setCountLabel(counts.byFolder[selectedFolder.id] ?? 0, lang))}
          onCancel={() => setDeletingFolder(false)}
          onConfirm={removeFolder}
        />
      )}
      {contextMenu && (
        <div
          ref={menuRef}
          className="context-menu"
          role="menu"
          aria-label={`${t.setActionsMenu}: ${contextMenu.set.title}`}
          data-testid="deck-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <button
            ref={menuDeleteRef}
            type="button"
            role="menuitem"
            className="context-menu__item context-menu__item--danger"
            data-testid="deck-menu-delete"
            onClick={handleMenuDelete}
          >
            <svg className="context-menu__icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path d="M2.5 4.5h11M6 4.5V3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M4.5 4.5l.7 8.5a1 1 0 0 0 1 .9h3.6a1 1 0 0 0 1-.9l.7-8.5M6.8 7.2v4.2M9.2 7.2v4.2" />
            </svg>
            <span>{t.delete}</span>
          </button>
        </div>
      )}
      {deletingSet && (
        <ConfirmDialog
          title={t.confirmDeleteTitle}
          body={t.confirmDeleteBody
            .replace('{title}', deletingSet.title)
            .replace('{count}', cardCountLabel(deletingSet.card_count, lang))}
          disabled={deletingSetBusy}
          onCancel={() => {
            if (!deletingSetBusy) setDeletingSet(null)
          }}
          onConfirm={() => void removeSet()}
        />
      )}
    </div>
  )
}

// Original decorative art, drawn here with plain SVG shapes. Colors come from sets.css classes (tokens only).
// Everything is aria-hidden and sits in the frame band or outside the stage, never over text.
const STAR_PATH = 'M12 1.5l3 6.9 7.4.7-5.6 4.9 1.7 7.3L12 17.5l-6.5 3.8 1.7-7.3-5.6-4.9 7.4-.7z'

function Star({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={STAR_PATH} />
    </svg>
  )
}

function Ribbon({ className }: { className: string }) {
  return (
    <svg className={`orn ${className}`} viewBox="0 0 96 64" aria-hidden="true" focusable="false">
      <path className="orn__shade" d="M70 10l14-4-4 12 10 6-16 4z" />
      <path className="orn__shade" d="M22 44l-14 4 6 8-12 4 18 2z" />
      <path className="orn__fill" d="M14 40c18-10 30-2 44-12 10-7 14-16 24-18l4 14c-10 2-14 11-24 18-14 10-26 2-44 12z" />
      <path className="orn__line" d="M22 47c14-7 25-1 37-9M30 37c10-4 18-1 27-7" />
      <g transform="translate(60 38) scale(.62)">
        <path className="orn__star" d={STAR_PATH} />
      </g>
      <g transform="translate(4 14) scale(.5)">
        <path className="orn__star" d={STAR_PATH} />
      </g>
    </svg>
  )
}

function Ticket({ className }: { className: string }) {
  return (
    <svg className={`orn ${className}`} viewBox="0 0 96 64" aria-hidden="true" focusable="false">
      <g transform="rotate(-16 54 34)">
        <path className="orn__fill" d="M24 18h60v9a5 5 0 0 0 0 10v9H24v-9a5 5 0 0 0 0-10z" />
        <path className="orn__dash" d="M32 24h44v16H32z" />
      </g>
      <g transform="translate(2 34) scale(.66)">
        <path className="orn__star" d={STAR_PATH} />
      </g>
    </svg>
  )
}

function StageCorners() {
  return (
    <>
      <Ribbon className="orn--tl orn--gold" />
      <Ribbon className="orn--tr orn--rose" />
      <Ribbon className="orn--bl orn--rose" />
      <Ticket className="orn--br orn--gold" />
    </>
  )
}
