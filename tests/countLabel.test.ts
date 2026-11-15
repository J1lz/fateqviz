import { describe, expect, it } from 'vitest'
import { countLabel } from '../src/shared/countLabel'

describe('countLabel', () => {
  it('uses singular for 1 and plural otherwise', () => {
    expect(countLabel(1)).toBe('1 card')
    expect(countLabel(0)).toBe('0 cards')
    expect(countLabel(5)).toBe('5 cards')
  })
})
