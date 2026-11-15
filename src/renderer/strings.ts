import { APP_NAME } from '../shared/appName'

export type Strings = Record<
  'appTitle' | 'minimize' | 'maximize' | 'restore' | 'close' | 'devDbTitle' | 'createTestSet' | 'noSets' | 'cardsWord' | 'dbError' | 'testSetName',
  string
> & { sampleCards: [string, string][] }

export const STRINGS: Record<'en' | 'ru', Strings> = {
  en: {
    appTitle: APP_NAME,
    minimize: 'Minimize',
    maximize: 'Maximize',
    restore: 'Restore',
    close: 'Close',
    devDbTitle: 'Database check (temporary)',
    createTestSet: 'Create test set',
    noSets: 'No sets yet',
    cardsWord: 'cards',
    dbError: 'Database error',
    testSetName: 'Test set',
    sampleCards: [
      ['Cat', 'A small domestic feline'],
      ['Dog', 'A loyal domestic canine'],
      ['Bird', 'A feathered animal that can fly']
    ]
  },
  ru: {
    appTitle: APP_NAME,
    minimize: 'Свернуть',
    maximize: 'Развернуть',
    restore: 'Восстановить',
    close: 'Закрыть',
    devDbTitle: 'Проверка базы (временно)',
    createTestSet: 'Создать тестовый набор',
    noSets: 'Наборов пока нет',
    cardsWord: 'карточек',
    dbError: 'Ошибка базы данных',
    testSetName: 'Тестовый набор',
    sampleCards: [
      ['Кошка', 'Маленькое домашнее животное семейства кошачьих'],
      ['Собака', 'Верное домашнее животное'],
      ['Птица', 'Пернатое животное, умеющее летать']
    ]
  }
}

export function pickStrings(lang: string): Strings {
  return /^ru/i.test(lang) ? STRINGS.ru : STRINGS.en
}

export const t: Strings = pickStrings(typeof navigator === 'undefined' ? 'en' : navigator.language)
