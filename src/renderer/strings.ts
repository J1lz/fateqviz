import { APP_NAME } from '../shared/appName'
import type { Lang } from '../shared/plural'

const KEYS = [
  'appTitle', 'minimize', 'maximize', 'restore', 'close', 'dbError',
  'mySets', 'newSet', 'noSets', 'noSetsHint', 'fieldTitle', 'fieldDescription', 'create', 'cancel',
  'back', 'deleteSet', 'delete', 'confirmDeleteTitle', 'confirmDeleteBody',
  'cardsHeading', 'noCards', 'term', 'definition', 'card', 'addCard', 'add', 'moveUp', 'moveDown', 'deleteCard',
  'errTitleEmpty', 'errTermEmpty', 'errDefEmpty', 'errBothRequired', 'errTooLong', 'errNotFound', 'errorIcon'
] as const
export type Strings = Record<(typeof KEYS)[number], string>

export const STRINGS: Record<Lang, Strings> = {
  en: {
    appTitle: APP_NAME,
    minimize: 'Minimize',
    maximize: 'Maximize',
    restore: 'Restore',
    close: 'Close',
    dbError: 'Database error',
    mySets: 'My sets',
    newSet: 'New set',
    noSets: 'No sets yet',
    noSetsHint: 'Create your first set and fill it with cards.',
    fieldTitle: 'Title',
    fieldDescription: 'Description (optional)',
    create: 'Create',
    cancel: 'Cancel',
    back: 'Back to sets',
    deleteSet: 'Delete set',
    delete: 'Delete',
    confirmDeleteTitle: 'Delete this set?',
    confirmDeleteBody: 'The set "{title}" and its cards ({count}) will be deleted for good.',
    cardsHeading: 'Cards',
    noCards: 'No cards yet. Add the first one below.',
    term: 'Term',
    definition: 'Definition',
    card: 'Card',
    addCard: 'Add card',
    add: 'Add',
    moveUp: 'Move up',
    moveDown: 'Move down',
    deleteCard: 'Delete card',
    errTitleEmpty: 'The title must not be empty.',
    errTermEmpty: 'The term must not be empty.',
    errDefEmpty: 'The definition must not be empty.',
    errBothRequired: 'Fill in both the term and the definition.',
    errTooLong: 'The text is too long (limits: title 200, description 2000, card text 5000 characters).',
    errNotFound: 'This item no longer exists.',
    errorIcon: 'Error'
  },
  ru: {
    appTitle: APP_NAME,
    minimize: 'Свернуть',
    maximize: 'Развернуть',
    restore: 'Восстановить',
    close: 'Закрыть',
    dbError: 'Ошибка базы данных',
    mySets: 'Мои наборы',
    newSet: 'Новый набор',
    noSets: 'Наборов пока нет',
    noSetsHint: 'Создайте первый набор и наполните его карточками.',
    fieldTitle: 'Название',
    fieldDescription: 'Описание (необязательно)',
    create: 'Создать',
    cancel: 'Отмена',
    back: 'Назад к наборам',
    deleteSet: 'Удалить набор',
    delete: 'Удалить',
    confirmDeleteTitle: 'Удалить набор?',
    confirmDeleteBody: 'Набор «{title}» и его карточки ({count}) будут удалены безвозвратно.',
    cardsHeading: 'Карточки',
    noCards: 'Карточек пока нет. Добавьте первую ниже.',
    term: 'Термин',
    definition: 'Определение',
    card: 'Карточка',
    addCard: 'Добавить карточку',
    add: 'Добавить',
    moveUp: 'Вверх',
    moveDown: 'Вниз',
    deleteCard: 'Удалить карточку',
    errTitleEmpty: 'Название не может быть пустым.',
    errTermEmpty: 'Термин не может быть пустым.',
    errDefEmpty: 'Определение не может быть пустым.',
    errBothRequired: 'Заполните термин и определение.',
    errTooLong: 'Текст слишком длинный (лимиты: название 200, описание 2000, текст карточки 5000 символов).',
    errNotFound: 'Этого элемента больше нет.',
    errorIcon: 'Ошибка'
  }
}

export const langOf = (l: string): Lang => (/^ru/i.test(l) ? 'ru' : 'en')
export function pickStrings(lang: string): Strings {
  return STRINGS[langOf(lang)]
}

const navLang = typeof navigator === 'undefined' ? 'en' : navigator.language
export const lang: Lang = langOf(navLang)
export const t: Strings = pickStrings(navLang)
