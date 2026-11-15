import { describe, expect, it } from 'vitest'
import { cardCountLabel } from '../src/shared/plural'

const en: [number, string][] = [[0, '0 cards'], [1, '1 card'], [2, '2 cards'], [4, '4 cards'], [5, '5 cards'], [11, '11 cards'], [12, '12 cards'], [14, '14 cards'], [21, '21 cards'], [22, '22 cards'], [25, '25 cards'], [101, '101 cards'], [111, '111 cards'], [120, '120 cards']]
const ru: [number, string][] = [[0, '0 карт'], [1, '1 карта'], [2, '2 карты'], [4, '4 карты'], [5, '5 карт'], [11, '11 карт'], [12, '12 карт'], [14, '14 карт'], [21, '21 карта'], [22, '22 карты'], [25, '25 карт'], [101, '101 карта'], [111, '111 карт'], [120, '120 карт']]

describe('cardCountLabel', () => {
  it.each(en)('en %i', (n, s) => expect(cardCountLabel(n, 'en')).toBe(s))
  it.each(ru)('ru %i', (n, s) => expect(cardCountLabel(n, 'ru')).toBe(s))
})
