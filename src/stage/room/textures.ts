import * as THREE from 'three'
import { makeRandom } from '../../core/util.ts'

type Ctx = CanvasRenderingContext2D
export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  return [c, c.getContext('2d', { willReadFrequently: true })!]
}

/** Kachelbares Rauschen, Werte 0..1 */
export function noiseField(size: number, cells: number, octaves: number, seed: number) {
  const r = makeRandom(seed), out = new Float32Array(size * size)
  let amp = 1, sum = 0
  for (let o = 0; o < octaves; o++, cells *= 2, amp *= 0.5) {
    const n = Math.min(cells, size), grid = Float32Array.from({ length: n * n }, () => r())
    const ix = new Int32Array(size), ix1 = new Int32Array(size), fx = new Float32Array(size)
    for (let i = 0; i < size; i++) { const p = (i / size) * n, a = Math.floor(p), f = p - a; ix[i] = a; ix1[i] = (a + 1) % n; fx[i] = f * f * (3 - 2 * f) }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const a = grid[ix[y]! * n + ix[x]!]!, b = grid[ix[y]! * n + ix1[x]!]!, c = grid[ix1[y]! * n + ix[x]!]!, d = grid[ix1[y]! * n + ix1[x]!]!
      const t = a + (b - a) * fx[x]!, u = c + (d - c) * fx[x]!
      out[y * size + x]! += (t + (u - t) * fx[y]!) * amp
    }
    sum += amp
  }
  for (let i = 0; i < out.length; i++) out[i]! /= sum
  return out
}
/** Zwei grobe Felder (256²), einmal gerechnet und überall wiederverwendet */
let fields: [Float32Array, Float32Array] | null = null
export const roughFields = () => (fields ??= [noiseField(256, 6, 5, 11), noiseField(256, 8, 5, 23)])
/** R grob, G grob (anderer Zufall), B mittel, A fein */
export function noiseTexture() {
  const s = 256, list = [...roughFields(), noiseField(s, 24, 3, 37), noiseField(s, 128, 1, 53)], d = new Uint8Array(s * s * 4)
  for (let i = 0; i < s * s; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = Math.max(0, Math.min(255, ((list[k]![i]! - 0.5) * (k < 2 ? 1.7 : 1.25) + 0.5) * 255))
  const t = new THREE.DataTexture(d, s, s)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true
  return t
}
const tex = (c: HTMLCanvasElement, repeat = false) => {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** Alte sizilianische Zementfliesen, 2 × 2 Stück mit umlaufendem Muster */
export function tileTexture() {
  const S = 512, H = S / 2, [c, g] = canvas(S, S), r = makeRandom(5)
  const cream = '#cbbb98', green = '#2f4f45', red = '#7c2d22', ochre = '#b07f38', ink = '#22272b'
  g.fillStyle = cream; g.fillRect(0, 0, S, S)
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    g.save(); g.translate(i * H + H / 2, j * H + H / 2)
    // Achtstern in der Mitte
    g.fillStyle = ink; for (const a of [0, Math.PI / 4]) { g.save(); g.rotate(a); g.fillRect(-60, -60, 120, 120); g.restore() }
    g.fillStyle = cream; for (const a of [0, Math.PI / 4]) { g.save(); g.rotate(a); g.fillRect(-52, -52, 104, 104); g.restore() }
    for (let k = 0; k < 8; k++) { g.save(); g.rotate((k * Math.PI) / 4); g.fillStyle = k % 2 ? red : green; g.beginPath(); g.moveTo(0, -8); g.quadraticCurveTo(19, -34, 0, -66); g.quadraticCurveTo(-19, -34, 0, -8); g.fill(); g.restore() }
    g.fillStyle = ochre; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill()
    // Bögen in den Ecken schließen sich über vier Fliesen zu Kreisen
    for (let k = 0; k < 4; k++) {
      g.save(); g.rotate((k * Math.PI) / 2); g.translate(-H / 2, -H / 2)
      for (const [rad, col] of [[92, ink], [86, green], [66, cream], [60, red], [40, cream], [34, ink], [26, ochre]] as const) { g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, rad, 0, Math.PI / 2); g.fill() }
      g.restore()
    }
    g.restore()
  }
  // Fugen, Abrieb, Flecken
  g.strokeStyle = '#1a1713'; g.lineWidth = 3; for (const v of [0, H, S]) { g.beginPath(); g.moveTo(v, 0); g.lineTo(v, S); g.moveTo(0, v); g.lineTo(S, v); g.stroke() }
  const im = g.getImageData(0, 0, S, S), n = roughFields()[0], tone = [r(), r(), r(), r()]
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, v = 0.62 + 0.62 * n[(y >> 1) * 256 + (x >> 1)]! + (tone[(x < H ? 0 : 1) + (y < H ? 0 : 2)]! - 0.5) * 0.16
    for (let k = 0; k < 3; k++) im.data[i + k] = Math.min(255, im.data[i + k]! * v)
  }
  g.putImageData(im, 0, 0)
  return tex(c, true)
}

/** Felder im Bilderbogen (Anteile): x, y, Breite, Höhe von oben links */
export const CELL = { ship: [0, 0, 0.5, 0.375], temple: [0.5, 0, 0.5, 0.375], lemons: [0, 0.375, 0.375, 0.375], coast: [0.375, 0.375, 0.375, 0.375], oranges: [0.75, 0.375, 0.25, 0.375], clock: [0, 0.75, 0.25, 0.25], band: [0.25, 0.75, 0.5, 0.0625], label: [0.25, 0.8125, 0.125, 0.125] } as const
export type Cell = keyof typeof CELL
/** Gerahmte Bilder, Zifferblatt und Karrenmuster in einer Textur */
export function atlasTexture() {
  const S = 1024, [c, g] = canvas(S, S), r = makeRandom(77)
  const cell = (k: Cell, draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = CELL[k]; g.save(); g.translate(x * S, y * S); g.beginPath(); g.rect(0, 0, w * S, h * S); g.clip(); draw(w * S, h * S); g.restore()
  }
  const grad = (h: number, stops: [number, string][]) => { const q = g.createLinearGradient(0, 0, 0, h); for (const [a, b] of stops) q.addColorStop(a, b); return q }
  const strokes = (w: number, h: number, n: number, cols: string[], len: number, y0 = 0, y1 = 1, thick = 3) => {
    for (let i = 0; i < n; i++) { g.strokeStyle = cols[Math.floor(r() * cols.length)]!; g.globalAlpha = 0.18 + r() * 0.3; g.lineWidth = 1 + r() * thick; const x = r() * w, y = (y0 + r() * (y1 - y0)) * h; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + len / 2, y - 3 + r() * 6, x + len, y + r() * 4 - 2); g.stroke() }
    g.globalAlpha = 1
  }
  cell('ship', (w, h) => {
    g.fillStyle = grad(h, [[0, '#3b4a52'], [0.45, '#a98d5f'], [0.62, '#d0a864'], [0.63, '#2c4a4d'], [1, '#132327']]); g.fillRect(0, 0, w, h)
    strokes(w, h, 160, ['#c9b48a', '#6b7672', '#8d7a5a'], 90, 0, 0.55, 8); strokes(w, h, 260, ['#12282c', '#3f6a6b', '#c4a46a'], 60, 0.63, 1, 5)
    g.fillStyle = '#1a120d'; g.beginPath(); g.moveTo(190, 250); g.lineTo(350, 246); g.lineTo(322, 284); g.lineTo(214, 284); g.fill()
    g.strokeStyle = '#1a120d'; g.lineWidth = 4; for (const x of [232, 282, 322]) { g.beginPath(); g.moveTo(x, 250); g.lineTo(x, 70 + Math.abs(x - 282) * 0.6); g.stroke() }
    g.fillStyle = '#d9c497'; for (const [x, y, a, b] of [[232, 110, 44, 58], [232, 175, 52, 62], [282, 84, 50, 66], [282, 158, 58, 80], [322, 116, 38, 54], [322, 176, 44, 60]] as const) { g.beginPath(); g.moveTo(x - a / 2, y); g.quadraticCurveTo(x + a * 0.2, y + b / 2, x - a / 2 - 4, y + b); g.lineTo(x + a / 2 - 4, y + b - 4); g.quadraticCurveTo(x + a * 0.85, y + b / 2, x + a / 2, y); g.fill() }
  })
  cell('temple', (w, h) => {
    g.fillStyle = grad(h, [[0, '#566573'], [0.4, '#c99a5a'], [0.6, '#e3b970'], [0.61, '#6b5a34'], [1, '#2d2a18']]); g.fillRect(0, 0, w, h)
    strokes(w, h, 140, ['#e6c88f', '#7b7f80', '#b98a55'], 110, 0, 0.55, 9)
    g.fillStyle = '#4b4a35'; g.beginPath(); g.moveTo(0, 250); g.quadraticCurveTo(140, 180, 280, 215); g.quadraticCurveTo(420, 240, 512, 200); g.lineTo(512, 400); g.lineTo(0, 400); g.fill()
    strokes(w, h, 240, ['#8a7a3f', '#3a3a20', '#b59a52'], 50, 0.62, 1, 5)
    g.fillStyle = '#c79a5c'; g.beginPath(); g.moveTo(180, 132); g.lineTo(290, 96); g.lineTo(400, 132); g.fill(); g.fillRect(184, 132, 212, 14)
    for (let i = 0; i < 7; i++) { g.fillStyle = '#c79a5c'; g.fillRect(188 + i * 33, 146, 13, 78); g.fillStyle = '#7a5530'; g.fillRect(197 + i * 33, 146, 5, 78) }
    g.fillStyle = '#8c6a3f'; g.fillRect(176, 222, 228, 10)
  })
  cell('lemons', (w, h) => {
    g.fillStyle = '#17130e'; g.fillRect(0, 0, w, h); strokes(w, h, 160, ['#2b2116', '#3a2c1a', '#0d0b08'], 80, 0, 1, 10)
    g.fillStyle = '#3a2416'; g.fillRect(0, h * 0.7, w, h); g.fillStyle = '#b9c3c4'; g.beginPath(); g.ellipse(w / 2, h * 0.7, 140, 46, 0, 0, Math.PI); g.fill(); g.fillStyle = '#274d80'; g.beginPath(); g.ellipse(w / 2, h * 0.725, 128, 34, 0, 0.2, Math.PI - 0.2); g.fill()
    for (const [x, y, a] of [[130, 230, -0.3], [205, 205, 0.2], [262, 236, 0.5], [186, 250, 0], [90, 300, 0.4]] as const) {
      g.save(); g.translate(x, y); g.rotate(a); const q = g.createRadialGradient(-14, -14, 4, 0, 0, 58); q.addColorStop(0, '#ffe98a'); q.addColorStop(0.45, '#e5b52a'); q.addColorStop(1, '#6f4a0c'); g.fillStyle = q
      g.beginPath(); g.ellipse(0, 0, 50, 36, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(50, 0, 10, 7, 0, 0, 7); g.fill(); g.restore()
    }
    g.fillStyle = '#365a2c'; for (const [x, y, a] of [[230, 160, -0.6], [160, 168, 0.5], [285, 185, 0.2]] as const) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, 40, 13, 0, 0, 7); g.fill(); g.restore() }
  })
  cell('coast', (w, h) => {
    g.fillStyle = grad(h, [[0, '#7d97a0'], [0.4, '#d5c08e'], [0.5, '#2f6470'], [1, '#173a45']]); g.fillRect(0, 0, w, h); strokes(w, h, 200, ['#e2d2a4', '#5d8790', '#1d4b57'], 70, 0, 1, 6)
    g.fillStyle = '#6a5636'; g.beginPath(); g.moveTo(0, 150); g.quadraticCurveTo(120, 150, 190, 230); g.quadraticCurveTo(200, 330, 90, 384); g.lineTo(0, 384); g.fill()
    g.fillStyle = '#d7c39a'; for (let i = 0; i < 9; i++) g.fillRect(20 + i * 17, 176 + ((i * 37) % 40) + i * 4, 16, 22)
    g.strokeStyle = '#23190f'; g.lineWidth = 7; g.beginPath(); g.moveTo(300, 384); g.quadraticCurveTo(292, 240, 306, 120); g.stroke(); g.fillStyle = '#23381f'; for (const [x, y, a] of [[300, 108, 76], [260, 126, 50], [344, 124, 48]] as const) { g.beginPath(); g.ellipse(x, y, a, 24, 0, 0, 7); g.fill() }
  })
  cell('oranges', (w, h) => {
    g.fillStyle = '#e2cf9e'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f3d2e'; g.fillRect(12, 12, w - 24, h - 24)
    for (let k = 0; k < 24; k++) { g.save(); g.translate(w / 2, 190); g.rotate((k * Math.PI) / 12); g.fillStyle = '#c8952f'; g.beginPath(); g.moveTo(-7, -70); g.lineTo(0, -170); g.lineTo(7, -70); g.fill(); g.restore() }
    for (const [x, y] of [[92, 210], [164, 210], [128, 150]] as const) { const q = g.createRadialGradient(x - 14, y - 14, 4, x, y, 46); q.addColorStop(0, '#ffc05a'); q.addColorStop(1, '#b8430f'); g.fillStyle = q; g.beginPath(); g.arc(x, y, 44, 0, 7); g.fill() }
    g.fillStyle = '#ecd9ab'; g.font = '700 44px Georgia, serif'; g.textAlign = 'center'; g.fillText('SICILIA', w / 2, 335, w - 48)
  })
  cell('clock', (w) => {
    const m = w / 2; g.fillStyle = '#d8c69a'; g.fillRect(0, 0, w, w); g.translate(m, m); g.fillStyle = '#1b1510'
    for (let k = 0; k < 12; k++) { g.save(); g.rotate((k * Math.PI) / 6); g.fillRect(-4, -108, 8, k % 3 ? 18 : 30); g.restore() }
    for (const [a, l, b] of [[-0.55, 62, 9], [0.62, 92, 6]] as const) { g.save(); g.rotate(a); g.fillRect(-b / 2, -l, b, l + 14); g.restore() }
  })
  cell('band', (w, h) => {
    // Karrenmuster: Rauten und Dreiecke, gedämpft
    g.fillStyle = '#cdb98c'; g.fillRect(0, 0, w, h); const k = 32
    for (let x = 0, i = 0; x < w; x += k, i++) { g.fillStyle = ['#97301f', '#24427a', '#2c5b3c'][i % 3]!; g.beginPath(); g.moveTo(x, h / 2); g.lineTo(x + k / 2, 6); g.lineTo(x + k, h / 2); g.lineTo(x + k / 2, h - 6); g.fill(); g.fillStyle = '#c8932f'; g.beginPath(); g.moveTo(x - 9, 0); g.lineTo(x + 9, 0); g.lineTo(x, 18); g.fill(); g.beginPath(); g.moveTo(x - 9, h); g.lineTo(x + 9, h); g.lineTo(x, h - 18); g.fill() }
  })
  // Firnis und Alter
  const im = g.getImageData(0, 0, S, S), n = roughFields()[1]
  for (let i = 0; i < S * S; i++) { const v = 0.6 + 0.6 * n[(i >> 12) * 256 + ((i & 1023) >> 2)]!; im.data[i * 4] = Math.min(255, im.data[i * 4]! * v * 1.02); im.data[i * 4 + 1] = Math.min(255, im.data[i * 4 + 1]! * v * 0.96); im.data[i * 4 + 2] = Math.min(255, im.data[i * 4 + 2]! * v * 0.8) }
  g.putImageData(im, 0, 0)
  return tex(c)
}
