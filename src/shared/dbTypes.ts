// Types shared by main, preload and renderer. Timestamps are unix milliseconds.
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

export interface NewSetInput {
  title: string
  description?: string
  folderId?: number | null
  cards?: { term: string; definition: string }[]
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
}
