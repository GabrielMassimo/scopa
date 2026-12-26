import * as THREE from 'three'
import { makeRandom } from '../../core/util.ts'

/** Kachelbares Rauschen für Marmor, Crema, Dampf und Rauch: r grob, g mittel, b fein, a wolkig-faserig */
export function makeNoise(size = 256): THREE.DataTexture {
  const rand = makeRandom(41), data = new Uint8Array(size * size * 4)
  const layer = (cells: number) => {
    const g = Float32Array.from({ length: cells * cells }, rand), k = cells / size
    return (x: number, y: number) => {
      const u = x * k, v = y * k, i = Math.floor(u), j = Math.floor(v), f = u - i, h = v - j, s = f * f * (3 - 2 * f), t = h * h * (3 - 2 * h)
      const i1 = (i + 1) % cells, a = g[j * cells + i]!, b = g[j * cells + i1]!, j1 = ((j + 1) % cells) * cells, c = g[j1 + i]!, d = g[j1 + i1]!
      return a + (b - a) * s + (c + (d - c) * s - a - (b - a) * s) * t
    }
  }
  const sets = [[4, 8, 16, 32], [16, 32, 64], [64, 128], [6, 13, 27, 54, 108]].map((s) => s.map(layer))
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) sets.forEach((set, c) => {
    let sum = 0, amp = 1, all = 0
    for (const f of set) { const n = f(x, y); sum += amp * (c === 3 ? 1 - Math.abs(n * 2 - 1) : n); all += amp; amp *= 0.52 }
    data[(y * size + x) * 4 + c] = Math.max(0, Math.min(255, ((sum / all - 0.5) * 1.5 + 0.5) * 255))
  })
  const t = new THREE.DataTexture(data, size, size)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  return t
}
