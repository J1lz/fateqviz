import { contextBridge, ipcRenderer } from 'electron'
import type { BackupApi, DbApi, MediaApi, Result } from '../shared/dbTypes'

// Fixed channel per named method; the renderer can never choose a channel or send SQL.
const db: DbApi = {
  createFolder: (n) => ipcRenderer.invoke('db:createFolder', n),
  renameFolder: (id, n) => ipcRenderer.invoke('db:renameFolder', id, n),
  deleteFolder: (id) => ipcRenderer.invoke('db:deleteFolder', id),
  listFolders: () => ipcRenderer.invoke('db:listFolders'),
  createSet: (s) => ipcRenderer.invoke('db:createSet', s),
  updateSet: (id, p) => ipcRenderer.invoke('db:updateSet', id, p),
  deleteSet: (id) => ipcRenderer.invoke('db:deleteSet', id),
  getSet: (id) => ipcRenderer.invoke('db:getSet', id),
  listSets: () => ipcRenderer.invoke('db:listSets'),
  moveSet: (id, f) => ipcRenderer.invoke('db:moveSet', id, f),
  addCard: (sid, c) => ipcRenderer.invoke('db:addCard', sid, c),
  updateCard: (id, c) => ipcRenderer.invoke('db:updateCard', id, c),
  deleteCard: (id) => ipcRenderer.invoke('db:deleteCard', id),
  listCards: (sid) => ipcRenderer.invoke('db:listCards', sid),
  reorderCards: (sid, ids) => ipcRenderer.invoke('db:reorderCards', sid, ids),
  moveCard: (id, d) => ipcRenderer.invoke('db:moveCard', id, d),
  toggleStar: (id) => ipcRenderer.invoke('db:toggleStar', id),
  getDueSummary: (now) => ipcRenderer.invoke('db:getDueSummary', now),
  listDueCards: (setId, now, includeNotDue) => ipcRenderer.invoke('db:listDueCards', setId, now, includeNotDue),
  reviewCard: (cardId, rating, now) => ipcRenderer.invoke('db:reviewCard', cardId, rating, now),
  getMatchBest: (setId) => ipcRenderer.invoke('db:getMatchBest', setId),
  recordMatchSession: (setId, elapsedMs, startedAt, finishedAt) =>
    ipcRenderer.invoke('db:recordMatchSession', setId, elapsedMs, startedAt, finishedAt),
  logStudyAnswers: (entries) => ipcRenderer.invoke('db:logStudyAnswers', entries),
  getStatsOverview: (days, now, tzOffsetMinutes) =>
    ipcRenderer.invoke('db:getStatsOverview', days, now, tzOffsetMinutes),
  getSetCardHistory: (setId) => ipcRenderer.invoke('db:getSetCardHistory', setId),
  getSettings: () => ipcRenderer.invoke('db:getSettings'),
  updateSettings: (patch) => ipcRenderer.invoke('db:updateSettings', patch)
}

const backup: BackupApi = {
  exportSet: (setId, format) => ipcRenderer.invoke('backup:exportSet', setId, format),
  createBackup: () => ipcRenderer.invoke('backup:createBackup'),
  inspectBackup: () => ipcRenderer.invoke('backup:inspectBackup'),
  restoreBackup: (token) => ipcRenderer.invoke('backup:restoreBackup', token),
  cancelRestore: (token) => ipcRenderer.invoke('backup:cancelRestore', token)
}

const media: MediaApi = {
  pickCardImage: (cardId) => ipcRenderer.invoke('media:pickCardImage', cardId),
  removeCardImage: (cardId) => ipcRenderer.invoke('media:removeCardImage', cardId)
}

contextBridge.exposeInMainWorld('fateqviz', {
  platform: 'desktop',
  db,
  backup,
  media,
  copyText: (text: string): Promise<Result<true>> => ipcRenderer.invoke('app:copy-text', text),
  minimize: () => ipcRenderer.send('win:minimize'),
  toggleMaximize: () => ipcRenderer.send('win:toggle-maximize'),
  close: () => ipcRenderer.send('win:close'),
  isMaximized: (): Promise<boolean> => ipcRenderer.invoke('win:is-maximized'),
  onMaximizeChange: (cb: (maximized: boolean) => void) => {
    const h = (_e: unknown, v: boolean) => cb(v)
    ipcRenderer.on('win:maximized', h)
    return () => ipcRenderer.removeListener('win:maximized', h)
  }
})
