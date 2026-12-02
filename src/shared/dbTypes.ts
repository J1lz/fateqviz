// Types shared by main, preload and renderer. Timestamps are unix milliseconds.
import type { MatchSessionResult } from './match'
import type { AppSettings, SettingsPatch, ThemeMode } from './settings'
import type { CardState, SrsRating } from './srs'
import type {
  CardHistoryRow,
  CardStateCounts,
  CardStateKey,
  HistoryDayBucket,
  LogStudyAnswersResult,
  SetStatsRow,
  StatsOverview,
  StatsTotals,
  StudyAnswerEntry,
  StudyLogMode
} from './stats'
import type { TtsApi, TtsLang, TtsSpeakInput, TtsVoiceInfo } from './tts'

export type {
  AppSettings,
  CardHistoryRow,
  CardState,
  CardStateCounts,
  CardStateKey,
  HistoryDayBucket,
  LogStudyAnswersResult,
  MatchSessionResult,
  SetStatsRow,
  SettingsPatch,
  SrsRating,
  StatsOverview,
  StatsTotals,
  StudyAnswerEntry,
  StudyLogMode,
  ThemeMode,
  TtsApi,
  TtsLang,
  TtsSpeakInput,
  TtsVoiceInfo
}

export interface Folder {
  id: number
  name: string
  created_at: number
}
export interface SetRow {
  id: number
  folder_id: number | null
  title: string
  description: string
  created_at: number
  updated_at: number
}
export interface SetWithCount extends SetRow {
  card_count: number
}
export interface Card {
  id: number
  set_id: number
  position: number
  term: string
  definition: string
  image_path: string | null
  starred: 0 | 1
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: string }

export const LIMITS = { title: 200, description: 2000, text: 5000, folderName: 100 } as const

export interface NewCardInput {
  term: string
  definition: string
  starred?: 0 | 1
}

export interface NewSetInput {
  title: string
  description?: string
  folderId?: number | null
  cards?: NewCardInput[]
}

export type ExportSetFormat = 'csv' | 'json'

export interface ExportSetResult {
  canceled: boolean
  fileName?: string
  cardCount?: number
}

export interface BackupSummary {
  folders: number
  sets: number
  cards: number
  mediaFiles: number
  exportedAt: string
  schemaVersion: number
}

export interface CreateBackupResult {
  canceled: boolean
  fileName?: string
  folders?: number
  sets?: number
  cards?: number
  mediaFiles?: number
}

export interface InspectBackupResult {
  canceled: boolean
  fileName?: string
  token?: string
  summary?: BackupSummary
}

export interface BackupRestoreSummary {
  folders: number
  sets: number
  cards: number
  mediaFiles: number
}

export interface BackupApi {
  exportSet(setId: number, format: ExportSetFormat): Promise<Result<ExportSetResult>>
  createBackup(): Promise<Result<CreateBackupResult>>
  inspectBackup(): Promise<Result<InspectBackupResult>>
  restoreBackup(token: string): Promise<Result<BackupRestoreSummary>>
  cancelRestore(token: string): Promise<Result<null>>
}

export type PickCardImageResult = { canceled: true } | { canceled: false; card: Card }

export interface MediaApi {
  pickCardImage(cardId: number): Promise<Result<PickCardImageResult>>
  removeCardImage(cardId: number): Promise<Result<Card>>
}

export interface DueSummary {
  totalDue: number
  totalCards: number
  bySet: Record<number, number>
}

export interface DueCard extends Card {
  set_title: string
  card_state: CardState | null
}

export interface ReviewCardResult {
  state: CardState
  reviewLogId: number
}

// Named methods only: this is the whole database surface the renderer gets.
export interface DbApi {
  createFolder(name: string): Promise<Result<Folder>>
  renameFolder(id: number, name: string): Promise<Result<Folder>>
  deleteFolder(id: number): Promise<Result<null>>
  listFolders(): Promise<Result<Folder[]>>
  createSet(input: NewSetInput): Promise<Result<SetWithCount>>
  updateSet(id: number, patch: { title: string; description: string }): Promise<Result<SetWithCount>>
  deleteSet(id: number): Promise<Result<null>>
  getSet(id: number): Promise<Result<SetWithCount>>
  listSets(): Promise<Result<SetWithCount[]>>
  moveSet(id: number, folderId: number | null): Promise<Result<SetWithCount>>
  addCard(setId: number, card: { term: string; definition: string }): Promise<Result<Card>>
  updateCard(id: number, card: { term: string; definition: string }): Promise<Result<Card>>
  deleteCard(id: number): Promise<Result<null>>
  listCards(setId: number): Promise<Result<Card[]>>
  reorderCards(setId: number, orderedIds: number[]): Promise<Result<Card[]>>
  moveCard(id: number, direction: 'up' | 'down'): Promise<Result<Card[]>>
  toggleStar(id: number): Promise<Result<Card>>
  getDueSummary(now?: number): Promise<Result<DueSummary>>
  listDueCards(setId?: number | null, now?: number, includeNotDue?: boolean): Promise<Result<DueCard[]>>
  reviewCard(cardId: number, rating: SrsRating, now?: number): Promise<Result<ReviewCardResult>>
  getMatchBest(setId: number): Promise<Result<number | null>>
  recordMatchSession(setId: number, elapsedMs: number, startedAt: number, finishedAt: number): Promise<Result<MatchSessionResult>>
  logStudyAnswers(entries: StudyAnswerEntry[]): Promise<Result<LogStudyAnswersResult>>
  getStatsOverview(days?: number, now?: number, tzOffsetMinutes?: number): Promise<Result<StatsOverview>>
  getSetCardHistory(setId: number): Promise<Result<CardHistoryRow[]>>
  getSettings(): Promise<Result<Record<string, string>>>
  updateSettings(patch: SettingsPatch): Promise<Result<Record<string, string>>>
}
