import type { Db } from './connection'
import type { Result } from '../../shared/dbTypes'
import * as repo from './repo'
import * as v from './validate'

// One entry per DbApi method. Each validates its raw arguments first. No SQL text ever crosses IPC.
type Handler = (db: Db, a: unknown[]) => unknown
const H: Record<string, Handler> = {
  createFolder: (db, [n]) => repo.createFolder(db, v.vFolderName(n)),
  renameFolder: (db, [id, n]) => repo.renameFolder(db, v.vId(id), v.vFolderName(n)),
  deleteFolder: (db, [id]) => (repo.deleteFolder(db, v.vId(id)), null),
  listFolders: (db) => repo.listFolders(db),
  createSet: (db, [s]) => repo.createSet(db, v.vNewSet(s)),
  updateSet: (db, [id, p]) => repo.updateSet(db, v.vId(id), v.vSetPatch(p)),
  deleteSet: (db, [id]) => (repo.deleteSet(db, v.vId(id)), null),
  getSet: (db, [id]) => repo.getSet(db, v.vId(id)),
  listSets: (db) => repo.listSets(db),
  moveSet: (db, [id, f]) => repo.moveSet(db, v.vId(id), v.vNullableId(f, 'folderId')),
  addCard: (db, [sid, c]) => repo.addCard(db, v.vId(sid), v.vCardInput(c)),
  updateCard: (db, [id, c]) => repo.updateCard(db, v.vId(id), v.vCardInput(c)),
  deleteCard: (db, [id]) => (repo.deleteCard(db, v.vId(id)), null),
  listCards: (db, [sid]) => repo.listCards(db, v.vId(sid)),
  reorderCards: (db, [sid, ids]) => repo.reorderCards(db, v.vId(sid), v.vIdList(ids)),
  moveCard: (db, [id, d]) => repo.moveCard(db, v.vId(id), v.vDirection(d)),
  toggleStar: (db, [id]) => repo.toggleStar(db, v.vId(id)),
  getDueSummary: (db, [at]) => repo.getDueSummary(db, v.vOptionalTimestamp(at)),
  listDueCards: (db, [sid, at, includeNotDue]) =>
    repo.listDueCards(db, v.vOptionalNullableId(sid, 'setId'), v.vOptionalTimestamp(at), v.vOptionalBool(includeNotDue, 'includeNotDue')),
  reviewCard: (db, [cid, rating, at]) => repo.reviewCard(db, v.vId(cid, 'cardId'), v.vRating(rating), v.vOptionalTimestamp(at)),
  getMatchBest: (db, [sid]) => repo.getMatchBest(db, v.vId(sid, 'setId')),
  recordMatchSession: (db, [sid, elapsedMs, startedAt, finishedAt]) => {
    const setId = v.vId(sid, 'setId')
    const elapsed = v.vMatchElapsedMs(elapsedMs)
    const range = v.vMatchRange(startedAt, finishedAt)
    return repo.recordMatchSession(db, setId, elapsed, range.startedAt, range.finishedAt)
  },
  logStudyAnswers: (db, [entries]) => repo.logStudyAnswers(db, v.vStudyLogEntries(entries)),
  getStatsOverview: (db, [days, at, tzOffsetMinutes]) =>
    repo.getStatsOverview(
      db,
      v.vStatsDays(days),
      v.vOptionalTimestamp(at),
      v.vTzOffsetMinutes(tzOffsetMinutes)
    ),
  getSetCardHistory: (db, [sid]) => repo.getSetCardHistory(db, v.vId(sid, 'setId')),
  getSettings: (db) => repo.getSettings(db),
  updateSettings: (db, [patch]) => repo.updateSettings(db, v.vSettingsPatch(patch))
}
export const DB_METHODS = Object.keys(H)

// Never throws: validation and not-found messages are safe to show, anything else is logged and masked.
export function callDb(getDb: () => Db, method: string, args: unknown[]): Result<unknown> {
  const h = Object.hasOwn(H, method) ? H[method] : undefined
  if (!h) return { ok: false, error: 'Unknown method' }
  try {
    return { ok: true, data: h(getDb(), args) }
  } catch (e) {
    if (e instanceof v.ValidationError || e instanceof repo.NotFoundError) return { ok: false, error: e.message }
    console.error('[db]', method, e)
    return { ok: false, error: 'Database error' }
  }
}
