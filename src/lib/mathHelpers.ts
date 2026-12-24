export { formatNumber, pickOne, randInt, shuffle, uid } from './utils'

export function gcdNumber(a: number, b: number): number {
  let x = Math.abs(Math.round(a))
  let y = Math.abs(Math.round(b))
  while (y !== 0) {
    ;[x, y] = [y, x % y]
  }
  return x || 1
}

export function lcmNumber(a: number, b: number): number {
  return Math.abs(Math.round(a) * Math.round(b)) / gcdNumber(a, b)
}
