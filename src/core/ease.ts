export type Ease = (t: number) => number
export const linear: Ease = (t) => t
export const inQuad: Ease = (t) => t * t
export const outQuad: Ease = (t) => 1 - (1 - t) * (1 - t)
export const inOutQuad: Ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
export const inCubic: Ease = (t) => t ** 3
export const outCubic: Ease = (t) => 1 - (1 - t) ** 3
export const inOutCubic: Ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
export const inQuart: Ease = (t) => t ** 4
export const outQuart: Ease = (t) => 1 - (1 - t) ** 4
export const outQuint: Ease = (t) => 1 - (1 - t) ** 5
export const inExpo: Ease = (t) => (t === 0 ? 0 : 2 ** (10 * t - 10))
export const outExpo: Ease = (t) => (t === 1 ? 1 : 1 - 2 ** (-10 * t))
export const inOutSine: Ease = (t) => -(Math.cos(Math.PI * t) - 1) / 2
export const outBack: Ease = (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2
export const inBack: Ease = (t) => 2.70158 * t ** 3 - 1.70158 * t ** 2
export const outElastic: Ease = (t) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin(((t * 10 - 0.75) * 2 * Math.PI) / 3) + 1)
export const outBounce: Ease = (t) => {
  const n = 7.5625, d = 2.75
  if (t < 1 / d) return n * t * t
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375
  return n * (t -= 2.625 / d) * t + 0.984375
}
