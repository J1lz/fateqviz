import { describe, expect, it } from 'vitest'
import { cardCountLabel, setCountLabel } from '../src/shared/plural'

const en: [number, string][] = [[0, '0 cards'], [1, '1 card'], [2, '2 cards'], [4, '4 cards'], [5, '5 cards'], [11, '11 cards'], [12, '12 cards'], [14, '14 cards'], [21, '21 cards'], [22, '22 cards'], [25, '25 cards'], [101, '101 cards'], [111, '111 cards'], [120, '120 cards']]
const ru: [number, string][] = [[0, '0 карт'], [1, '1 карта'], [2, '2 карты'], [4, '4 карты'], [5, '5 карт'], [11, '11 карт'], [12, '12 карт'], [14, '14 карт'], [21, '21 карта'], [22, '22 карты'], [25, '25 карт'], [101, '101 карта'], [111, '111 карт'], [120, '120 карт']]

const setsEn: [number, string][] = [[0, '0 sets'], [1, '1 set'], [2, '2 sets'], [5, '5 sets'], [11, '11 sets'], [21, '21 sets']]
const setsRu: [number, string][] = [[0, '0 наборов'], [1, '1 набор'], [2, '2 набора'], [4, '4 набора'], [5, '5 наборов'], [11, '11 наборов'], [12, '12 наборов'], [14, '14 наборов'], [21, '21 набор'], [22, '22 набора'], [25, '25 наборов'], [101, '101 набор'], [111, '111 наборов']]

describe('cardCountLabel', () => {
  it.each(en)('en %i', (n, s) => expect(cardCountLabel(n, 'en')).toBe(s))
  it.each(ru)('ru %i', (n, s) => expect(cardCountLabel(n, 'ru')).toBe(s))
})

describe('setCountLabel', () => {
  it.each(setsEn)('en %i', (n, s) => expect(setCountLabel(n, 'en')).toBe(s))
  it.each(setsRu)('ru %i', (n, s) => expect(setCountLabel(n, 'ru')).toBe(s))
})
