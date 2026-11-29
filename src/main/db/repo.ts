import type { Db } from './connection'
import type { Card, Folder, NewSetInput, SetWithCount } from '../../shared/dbTypes'

// Plain functions over a db handle. Inputs are assumed validated (see validate.ts); every statement is parameterized.
export class NotFoundError extends Error {}

const now = () => Date.now()
const must = <T>(row: T | undefined, what: string): T => {
  if (row === undefined) throw new NotFoundError(`${what} not found`)
  return row
}
const changed = (n: number) => (n ? true : undefined)

// ---- folders
export function listFolders(db: Db): Folder[] {
  return db.prepare('SELECT id, name, created_at FROM folders ORDER BY name COLLATE NOCASE, id').all() as Folder[]
}
function getFolder(db: Db, id: number): Folder {
  return must(db.prepare('SELECT id, name, created_at FROM folders WHERE id = ?').get(id) as Folder | undefined, 'Folder')
}
export function createFolder(db: Db, name: string): Folder {
  const id = db.prepare('INSERT INTO folders (name, created_at) VALUES (?, ?)').run(name, now()).lastInsertRowid
  return getFolder(db, Number(id))
}
export function renameFolder(db: Db, id: number, name: string): Folder {
  must(changed(db.prepare('UPDATE folders SET name = ? WHERE id = ?').run(name, id).changes), 'Folder')
  return getFolder(db, id)
}
export function deleteFolder(db: Db, id: number): void {
  must(changed(db.prepare('DELETE FROM folders WHERE id = ?').run(id).changes), 'Folder') // sets: ON DELETE SET NULL
}

// ---- sets
export function listSets(db: Db): SetWithCount[] {
  return db.prepare(`SELECT s.id, s.folder_id, s.title, s.description, s.created_at, s.updated_at,
  (SELECT COUNT(*) FROM cards c WHERE c.set_id = s.id) AS card_count FROM sets s ORDER BY s.created_at DESC, s.id DESC`).all() as SetWithCount[]
}
export function getSet(db: Db, id: number): SetWithCount {
  return must(db.prepare(`SELECT s.id, s.folder_id, s.title, s.description, s.created_at, s.updated_at,
  (SELECT COUNT(*) FROM cards c WHERE c.set_id = s.id) AS card_count FROM sets s WHERE s.id = ?`).get(id) as SetWithCount | undefined, 'Set')
}
export function createSet(db: Db, input: NewSetInput): SetWithCount {
  return db.transaction(() => {
    const t = now()
    const id = Number(
      db
        .prepare('INSERT INTO sets (folder_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .run(input.folderId ?? null, input.title, input.description ?? '', t, t).lastInsertRowid
    )
    for (const c of input.cards ?? []) addCard(db, id, c)
    return getSet(db, id)
  })()
}
export function updateSet(db: Db, id: number, patch: { title: string; description: string }): SetWithCount {
  must(changed(db.prepare('UPDATE sets SET title = ?, description = ?, updated_at = ? WHERE id = ?').run(patch.title, patch.description, now(), id).changes), 'Set')
  return getSet(db, id)
}
export function deleteSet(db: Db, id: number): void {
  must(changed(db.prepare('DELETE FROM sets WHERE id = ?').run(id).changes), 'Set') // cards: ON DELETE CASCADE
}
export function moveSet(db: Db, id: number, folderId: number | null): SetWithCount {
  must(changed(db.prepare('UPDATE sets SET folder_id = ?, updated_at = ? WHERE id = ?').run(folderId, now(), id).changes), 'Set')
  return getSet(db, id)
}

// ---- cards
const touchSet = (db: Db, setId: number) => db.prepare('UPDATE sets SET updated_at = ? WHERE id = ?').run(now(), setId)
export function listCards(db: Db, setId: number): Card[] {
  return db.prepare('SELECT id, set_id, position, term, definition, image_path, starred FROM cards WHERE set_id = ? ORDER BY position').all(setId) as Card[]
}
function getCard(db: Db, id: number): Card {
  return must(db.prepare('SELECT id, set_id, position, term, definition, image_path, starred FROM cards WHERE id = ?').get(id) as Card | undefined, 'Card')
}
export function addCard(db: Db, setId: number, c: { term: string; definition: string; starred?: 0 | 1 }): Card {
  return db.transaction(() => {
    must(db.prepare('SELECT id FROM sets WHERE id = ?').get(setId), 'Set')
    const starred = c.starred === 1 ? 1 : 0
    const r = db
      .prepare('INSERT INTO cards (set_id, position, term, definition, starred) SELECT ?, COALESCE(MAX(position) + 1, 0), ?, ?, ? FROM cards WHERE set_id = ?')
      .run(setId, c.term, c.definition, starred, setId)
    touchSet(db, setId)
    return getCard(db, Number(r.lastInsertRowid))
  })()
}
export function updateCard(db: Db, id: number, c: { term: string; definition: string }): Card {
  return db.transaction(() => {
    const card = getCard(db, id)
    db.prepare('UPDATE cards SET term = ?, definition = ? WHERE id = ?').run(c.term, c.definition, id)
    touchSet(db, card.set_id)
    return getCard(db, id)
  })()
}
export function deleteCard(db: Db, id: number): void {
  db.transaction(() => {
    const card = getCard(db, id)
    db.prepare('DELETE FROM cards WHERE id = ?').run(id)
    db.prepare('UPDATE cards SET position = position - 1 WHERE set_id = ? AND position > ?').run(card.set_id, card.position)
    touchSet(db, card.set_id)
  })()
}
// Full order: orderedIds must be exactly the set's card ids, each once.
export function reorderCards(db: Db, setId: number, orderedIds: number[]): Card[] {
  return db.transaction(() => {
    must(db.prepare('SELECT id FROM sets WHERE id = ?').get(setId), 'Set')
    const ids = listCards(db, setId).map((c) => c.id)
    if (orderedIds.length !== ids.length || new Set(orderedIds).size !== ids.length || !orderedIds.every((i) => ids.includes(i)))
      throw new NotFoundError('Order must list every card of the set exactly once')
    const upd = db.prepare('UPDATE cards SET position = ? WHERE id = ? AND set_id = ?')
    orderedIds.forEach((id, i) => upd.run(i, id, setId))
    touchSet(db, setId)
    return listCards(db, setId)
  })()
}
export function moveCard(db: Db, id: number, direction: 'up' | 'down'): Card[] {
  return db.transaction(() => {
    const card = getCard(db, id)
    const ids = listCards(db, card.set_id).map((c) => c.id)
    const i = ids.indexOf(id)
    const j = direction === 'up' ? i - 1 : i + 1
    if (j < 0 || j >= ids.length) return listCards(db, card.set_id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    return reorderCards(db, card.set_id, ids)
  })()
}
export function toggleStar(db: Db, id: number): Card {
  must(changed(db.prepare('UPDATE cards SET starred = 1 - starred WHERE id = ?').run(id).changes), 'Card')
  return getCard(db, id)
}
