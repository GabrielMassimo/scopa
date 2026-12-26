/** Rauschen für alle Scopa-Shader */
export const NOISE = `
float sHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float sNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2(1, 0)), f.x), mix(sHash(i + vec2(0, 1)), sHash(i + vec2(1, 1)), f.x), f.y); }
float sFbm(vec2 p){ return sNoise(p) * 0.55 + sNoise(p * 2.1 + 3.7) * 0.3 + sNoise(p * 4.3 + 9.1) * 0.15; }`
