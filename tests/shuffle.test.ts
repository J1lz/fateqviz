import { describe, expect, it } from 'vitest'
import { shuffle } from '../src/shared/shuffle'

describe('shuffle', () => {
  it('returns a new empty array for empty input without mutating', () => {
    const input: readonly number[] = Object.freeze([])
    const out = shuffle(input)
    expect(out).toEqual([])
    expect(out).not.toBe(input)
  })

  it('handles single-element arrays without mutating', () => {
    const input = Object.freeze(['only'])
    const out = shuffle(input)
    expect(out).toEqual(['only'])
    expect(out).not.toBe(input)
  })

  it('never mutates the input array and preserves all elements and duplicates', () => {
    const input = Object.freeze([1, 2, 2, 3, 4, 5, 5, 6])
    const out = shuffle(input)
    expect(out).not.toBe(input)
    expect([...out].sort((a, b) => a - b)).toEqual([1, 2, 2, 3, 4, 5, 5, 6])
  })

  it('produces a deterministic Fisher-Yates permutation for a given rng', () => {
    const seq = [0.0, 0.0, 0.0]
    let k = 0
    // With r = 0 at each step: i=3 swaps with 0 -> [4,2,3,1]; i=2 swaps with 0 -> [3,2,4,1]; i=1 swaps with 0 -> [2,3,4,1]
    const out = shuffle([1, 2, 3, 4], () => seq[k++] ?? 0)
    expect(out).toEqual([2, 3, 4, 1])
  })

  it('clamps out-of-range rng outputs safely', () => {
    expect(shuffle([10, 20, 30], () => 1)).toEqual([10, 20, 30])
    expect(shuffle([10, 20, 30], () => -0.5)).toEqual([20, 30, 10])
  })

  it('reaches every permutation of 3 items across uniform rng values', () => {
    const seen = new Set<string>()
    for (const r2 of [0.05, 0.5, 0.95]) {
      for (const r1 of [0.1, 0.9]) {
        const vals = [r2, r1]
        let idx = 0
        seen.add(shuffle(['a', 'b', 'c'], () => vals[idx++]).join(''))
      }
    }
    expect(seen.size).toBe(6)
  })
})
