import { describe, expect, it } from 'vitest'
import { resolveDataDir } from '../src/main/dataDir'

const REAL = 'REAL_DIR'

describe('resolveDataDir', () => {
  it('override wins', () => {
    expect(resolveDataDir({ FATEQVIZ_DATA_DIR: 'T' }, REAL)).toBe('T')
  })
  it('default when no smoke and no override', () => {
    expect(resolveDataDir({}, REAL)).toBe(REAL)
    expect(resolveDataDir({ FATEQVIZ_DATA_DIR: '' }, REAL)).toBe(REAL)
  })
  it('throws in smoke without override', () => {
    expect(() => resolveDataDir({ FATEQVIZ_SMOKE: '1' }, REAL)).toThrow(/FATEQVIZ_DATA_DIR/)
  })
  it('throws on empty override in smoke', () => {
    expect(() => resolveDataDir({ FATEQVIZ_SMOKE: '1', FATEQVIZ_DATA_DIR: '' }, REAL)).toThrow(/FATEQVIZ_DATA_DIR/)
  })
  it('accepts smoke with override', () => {
    expect(resolveDataDir({ FATEQVIZ_SMOKE: '1', FATEQVIZ_DATA_DIR: 'T' }, REAL)).toBe('T')
  })
})
