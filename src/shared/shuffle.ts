// Pure Fisher-Yates shuffle. Never mutates the input array and preserves all items.
export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const r = rng()
    const clamped = r <= 0 ? 0 : r >= 1 ? 1 - Number.EPSILON : r
    const j = Math.floor(clamped * (i + 1))
    const tmp = out[i]
    out[i] = out[j]
    out[j] = tmp
  }
  return out
}
