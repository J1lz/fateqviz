export function countLabel(n: number): string {
  return `${n} ${n === 1 ? 'card' : 'cards'}`
}
