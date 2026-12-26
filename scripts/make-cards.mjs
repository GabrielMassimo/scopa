// Baut die Kartenbilder src/assets/cards/<farbe>-<wert>.webp aus freien Scans (Quellen: src/assets/cards/QUELLEN.md).
// node scripts/make-cards.mjs <Quellordner> [--nur ori-10,coppe-1] [--nach Ordner]
// Weg der Einzelscans: geraderücken, zuschneiden, in Druckfarben trennen (Papier, Rot, Grün, Blau, Gelb, Haut + Schwarz),
// auf eine gemeinsame Palette bringen, in doppelter Größe zeichnen und sauber verkleinern.
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, workerData } from 'node:worker_threads'
import sharp from 'sharp'

const here = dirname(fileURLToPath(import.meta.url))
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1] }
const SRC = resolve(process.argv[2] ?? '.'), OUT = resolve(arg('nach', join(here, '../src/assets/cards')))
const only = arg('nur')?.split(',')
export const W = 640, H = 1037, S = 2 // Zielgröße und Arbeitsmaßstab
const WW = W * S, HH = H * S

/** Gemeinsame Druckfarben. Münzgold ist wärmer als das Stoffgelb, daran erkennt das Kartenmaterial Blattgold. */
export const INK = {
  paper: [251, 248, 241], red: [214, 38, 28], green: [44, 104, 56], blue: [36, 66, 150], yellow: [246, 214, 78], flesh: [236, 170, 138],
  gold: [240, 176, 34], black: [18, 15, 16],
}

// ---------- Bildwerkzeug ----------
/** Gauß-Weichzeichner für eine Ebene */
export function blur(a, w, h, sigma) {
  if (sigma >= 3) return softBlur(a, w, h, sigma)
  const r = Math.max(1, Math.ceil(sigma * 2.6)), k = Float32Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)))
  const sum = k.reduce((x, y) => x + y, 0); for (let i = 0; i < k.length; i++) k[i] /= sum
  const t = new Float32Array(a.length), o = new Float32Array(a.length)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -r; i <= r; i++) v += a[y * w + Math.min(w - 1, Math.max(0, x + i))] * k[i + r]; t[y * w + x] = v }
  for (let y = 0; y < h; y++) for (let i = -r; i <= r; i++) { const q = Math.min(h - 1, Math.max(0, y + i)) * w, f = k[i + r]; for (let x = 0; x < w; x++) o[y * w + x] += t[q + x] * f }
  return o
}
/** Große Weichzeichner: dreimal gleitender Mittelwert, Dauer unabhängig vom Radius */
function softBlur(a, w, h, sigma) {
  const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2)), f = 1 / (2 * r + 1)
  let s = Float32Array.from(a), o = new Float32Array(a.length)
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) { const q = y * w; let v = s[q] * (r + 1); for (let i = 1; i <= r; i++) v += s[q + Math.min(w - 1, i)]; for (let x = 0; x < w; x++) { o[q + x] = v * f; v += s[q + Math.min(w - 1, x + r + 1)] - s[q + Math.max(0, x - r)] } }
    ;[s, o] = [o, s]
    const v = new Float64Array(w); for (let x = 0; x < w; x++) v[x] = s[x] * (r + 1)
    for (let i = 1; i <= r; i++) { const q = Math.min(h - 1, i) * w; for (let x = 0; x < w; x++) v[x] += s[q + x] }
    for (let y = 0; y < h; y++) { const q = y * w, add = Math.min(h - 1, y + r + 1) * w, sub = Math.max(0, y - r) * w; for (let x = 0; x < w; x++) { o[q + x] = v[x] * f; v[x] += s[add + x] - s[sub + x] } }
    ;[s, o] = [o, s]
  }
  return s
}
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Zusammenhängende Flächen einer Maske: { id je Bildpunkt, Flächen } */
export function regions(mask, w, h) {
  const id = new Int32Array(w * h).fill(-1), list = [], stack = new Int32Array(w * h)
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || id[s] >= 0) continue
    const n = list.length; let top = 0, area = 0, x0 = w, x1 = 0, y0 = h, y1 = 0
    stack[top++] = s; id[s] = n
    while (top) {
      const p = stack[--top], x = p % w, y = (p / w) | 0; area++
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue
        const q = Y * w + X; if (mask[q] && id[q] < 0) { id[q] = n; stack[top++] = q }
      }
    }
    list.push({ area, x0, x1, y0, y1 })
  }
  return { id, list }
}
const load = async (file) => { const { data, info } = await sharp(file).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }); return { d: data, w: info.width, h: info.height } }
const cubic = (t) => { t = Math.abs(t); return t < 1 ? 1.5 * t ** 3 - 2.5 * t * t + 1 : t < 2 ? -0.5 * t ** 3 + 2.5 * t * t - 4 * t + 2 : 0 }
/** Ein Punkt des Scans, kubisch. Außerhalb: Papier. */
function sample(img, x, y, out) {
  const sx = x - 0.5, sy = y - 0.5, ix = Math.floor(sx), iy = Math.floor(sy)
  if (ix < 1 || iy < 1 || ix >= img.w - 2 || iy >= img.h - 2) { out[0] = out[1] = out[2] = 252; return }
  let r = 0, g = 0, b = 0
  for (let j = -1; j <= 2; j++) { const wy = cubic(sy - iy - j); for (let i = -1; i <= 2; i++) { const f = wy * cubic(sx - ix - i), q = ((iy + j) * img.w + ix + i) * 3; r += img.d[q] * f; g += img.d[q + 1] * f; b += img.d[q + 2] * f } }
  out[0] = r; out[1] = g; out[2] = b
}
/** Dreht, verschiebt und vergrößert in einem Zug */
export function resample(img, w, h, map) {
  const o = [0, 1, 2].map(() => new Float32Array(w * h)), at = [0, 0], v = [0, 0, 0]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { map(x + 0.5, y + 0.5, at); sample(img, at[0], at[1], v); for (let c = 0; c < 3; c++) o[c][y * w + x] = v[c] }
  return o
}

/**
 * Glättet entlang der Linien (Strukturtensor), nie quer dazu: Treppenstufen verschwinden, Schraffuren bleiben offen.
 * grain = Größe eines Scan-Punkts im Arbeitsbild, reach = Weg entlang der Linie in Bildpunkten
 */
export function alongLines(rgb, w, h, grain, reach) {
  const n = w * h, lum = new Float32Array(n), xx = new Float32Array(n), xy = new Float32Array(n), yy = new Float32Array(n)
  for (let p = 0; p < n; p++) lum[p] = 0.35 * rgb[0][p] + 0.5 * rgb[1][p] + 0.15 * rgb[2][p]
  const l = blur(lum, w, h, grain * 0.45)
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const p = y * w + x, gx = l[p + 1] - l[p - 1], gy = l[p + w] - l[p - w]; xx[p] = gx * gx; xy[p] = gx * gy; yy[p] = gy * gy }
  const a = blur(xx, w, h, grain * 0.8), b = blur(xy, w, h, grain * 0.8), c = blur(yy, w, h, grain * 0.8), tx = new Float32Array(n), ty = new Float32Array(n), k = new Float32Array(n)
  for (let p = 0; p < n; p++) {
    const t = 0.5 * Math.atan2(2 * b[p], a[p] - c[p]) + Math.PI / 2, d = Math.hypot(a[p] - c[p], 2 * b[p])
    tx[p] = Math.cos(t); ty[p] = Math.sin(t); k[p] = a[p] + c[p] > 6 ? (d / (a[p] + c[p])) ** 2 : 0 // Eindeutigkeit der Richtung
  }
  const o = rgb.map((ch) => Float32Array.from(ch)), steps = Math.ceil(reach)
  const at = (ch, x, y) => { const ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy, q = iy * w + ix; return (ch[q] * (1 - fx) + ch[q + 1] * fx) * (1 - fy) + (ch[q + w] * (1 - fx) + ch[q + w + 1] * fx) * fy }
  for (let y = 2; y < h - 3; y++) for (let x = 2; x < w - 3; x++) {
    const p = y * w + x, len = Math.round(steps * k[p]); if (len < 1) continue
    let r = rgb[0][p], g = rgb[1][p], u = rgb[2][p], m = 1
    for (const dir of [1, -1]) {
      let X = x, Y = y, dx = tx[p] * dir, dy = ty[p] * dir
      for (let i = 1; i <= len; i++) {
        X += dx; Y += dy; if (X < 2 || Y < 2 || X > w - 4 || Y > h - 4) break
        const f = Math.exp(-2 * (i / (len + 1)) ** 2), q = (Y | 0) * w + (X | 0)
        r += at(rgb[0], X, Y) * f; g += at(rgb[1], X, Y) * f; u += at(rgb[2], X, Y) * f; m += f
        const s = tx[q] * dx + ty[q] * dy < 0 ? -1 : 1; if (Math.abs(tx[q] * dx + ty[q] * dy) < 0.7) break
        dx = tx[q] * s; dy = ty[q] * s
      }
    }
    o[0][p] = r / m; o[1][p] = g / m; o[2][p] = u / m
  }
  return o
}

// ---------- Druckfarben trennen ----------
/** So stehen die Farben im Scan, je Farbe [r,g,b] und Schwellen für die schwarze Platte */
const SCAN = {
  paper: { c: [250, 249, 253], min: 0.34, max: 0.52 }, red: { c: [250, 32, 40], min: 0.3, max: 0.5 }, green: { c: [50, 94, 54], min: 0.2, max: 0.46, soft: 1.1 },
  blue: { c: [38, 58, 142], min: 0.2, max: 0.46, soft: 0.8 }, yellow: { c: [250, 226, 62], min: 0.34, max: 0.52 }, flesh: { c: [244, 164, 134], min: 0.34, max: 0.52 },
}
const NAMES = Object.keys(SCAN), YELLOW = NAMES.indexOf('yellow'), DARK = [8, 14, 24]
/**
 * Jeder Bildpunkt liegt auf der Strecke Schwarz -> Druckfarbe. Die Farbe mit dem kleinsten Abstand (über die Nachbarn gemittelt)
 * gewinnt, die Stelle auf der Strecke ergibt die schwarze Platte mit weicher Kante.
 */
export function separate(rgb, w, h, { sigma = 2.0, gold = [], scan = SCAN, dark = DARK, crisp = 0, skip = [], fix = [] } = {}) {
  const n = w * h, cost = [], tone = []
  for (const name of NAMES) {
    const { c } = scan[name], v = c.map((x, i) => x - dark[i]), len = v[0] ** 2 + v[1] ** 2 + v[2] ** 2, e = new Float32Array(n), t = new Float32Array(n)
    for (let p = 0; p < n; p++) {
      const a = rgb[0][p] - dark[0], b = rgb[1][p] - dark[1], d = rgb[2][p] - dark[2], k = (a * v[0] + b * v[1] + d * v[2]) / len, q = Math.min(1.04, Math.max(0, k))
      t[p] = k; e[p] = Math.min(9000, (a - q * v[0]) ** 2 + (b - q * v[1]) ** 2 + (d - q * v[2]) ** 2)
    }
    // Nahe Nachbarn entscheiden, die weitere Umgebung gibt bei Zweifeln den Ausschlag
    const near = blur(e, w, h, sigma), far = blur(near, w, h, 6); for (let p = 0; p < n; p++) near[p] += 0.6 * far[p]
    if (skip.includes(name)) near.fill(1e9)
    cost.push(near)
    tone.push(t)
  }
  const cls = new Uint8Array(n)
  for (let p = 0; p < n; p++) { let best = 0; for (let c = 1; c < cost.length; c++) if (cost[c][p] < cost[best][p]) best = c; cls[p] = best }
  // In den Münzen gibt es nur Gelb und Schwarz
  const inGold = (p) => { const x = ((p % w) + 0.5) / w, y = (((p / w) | 0) + 0.5) / w; return gold.some(([u, v, r]) => (x - u) ** 2 + (y - v) ** 2 < r * r) }
  if (gold[0]?.[3]) for (let p = 0; p < n; p++) if (inGold(p)) cls[p] = YELLOW
  mergeSlivers(cls, w, h)
  // Dunkle Farben liegen im Scan nah am Schwarz und rauschen stärker: Tonwert dort leicht glätten
  const soft = tone.map((t, c) => (scan[NAMES[c]].soft ? blur(t, w, h, scan[NAMES[c]].soft) : t)), ink = new Float32Array(n)
  // Schwelle folgt dem örtlichen Mittel, damit enge Schraffuren offen bleiben
  for (let c = 0; c < NAMES.length; c++) {
    const { min, max, soft: grain } = scan[NAMES[c]], here = new Float32Array(n), val = new Float32Array(n)
    for (let p = 0; p < n; p++) if (cls[p] === c) { here[p] = 1; val[p] = Math.min(1, Math.max(0, soft[c][p])) }
    const a = blur(here, w, h, 8), b = blur(val, w, h, 8), k = grain ? 0.17 : 0.24
    for (let p = 0; p < n; p++) if (cls[p] === c) { const th = Math.min(max, Math.max(min, (b[p] / a[p]) * 0.94)); ink[p] = step(th - k * 0.9, th + k, soft[c][p]) }
  }
  if (crisp) hairlines(ink, Float32Array.from({ length: n }, (_, p) => Math.min(1.05, Math.max(0, soft[cls[p]][p]))), w, h, crisp)
  islands(cls, ink, w, h)
  specks(cls, ink, w, h)
  for (const f of fix) scratch(cls, ink, w, h, f)
  holes(cls, ink, w, h, crisp ? 260 : 44)
  dust(cls, ink, w, h, crisp ? 170 : 0)
  const pal = NAMES.map((k) => INK[k]), o = Buffer.alloc(n * 3)
  for (let p = 0; p < n; p++) {
    const c = cls[p] === YELLOW && gold.length && inGold(p) ? INK.gold : pal[cls[p]]
    for (let i = 0; i < 3; i++) o[p * 3 + i] = Math.round(INK.black[i] + (c[i] - INK.black[i]) * ink[p])
  }
  return { rgb: o, cls, ink }
}
/**
 * Kratzer im Scan von Hand: [x0, y0, x1, y1, von, nach, Art] in Zielpunkten, von '*' = jede Farbe.
 * Art 1 löscht auch das Schwarz, Art 2 färbt nur Flecken, die ganz im Fenster liegen (weiße Stellen in Klingenspitzen).
 */
function scratch(cls, ink, w, h, [x0, y0, x1, y1, from, to, kind]) {
  const a = NAMES.indexOf(from), b = NAMES.indexOf(to), X = x0 * S, Y = y0 * S, W2 = (x1 - x0) * S, H2 = (y1 - y0) * S, at = (x, y) => (y + Y) * w + x + X
  let hit = () => true
  if (kind === 2) {
    const mask = new Uint8Array(W2 * H2)
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) mask[y * W2 + x] = cls[at(x, y)] === a && ink[at(x, y)] > 0.12 ? 1 : 0
    const { id, list } = regions(mask, W2, H2), inside = list.map((r) => r.x0 > 0 && r.y0 > 0 && r.x1 < W2 - 1 && r.y1 < H2 - 1)
    hit = (x, y) => mask[y * W2 + x] && inside[id[y * W2 + x]]
  }
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    const p = at(x, y); if ((a >= 0 && cls[p] !== a) || !hit(x, y)) continue
    cls[p] = b; if (kind === 1) ink[p] = 1; else if (kind === 2) ink[p] = Math.min(1, ink[p] * 1.6)
  }
}
/**
 * Schwarze Platte der hochgerechneten Bögen: satte Flächen nach dem Tonwert, Haarlinien nach ihrem Kamm im Verhältnis zum Nachbarn.
 * So bleiben kräftige Umrisse schmal und blasse Schraffuren sichtbar.
 */
function hairlines(ink, tone, w, h, grain, solid = 0.34, ridge = 0.5) {
  const n = w * h, b = blur(tone, w, h, grain * 1.15), l = new Float32Array(n); for (let p = 0; p < n; p++) l[p] = Math.max(0, b[p] - tone[p])
  const m = blur(grow(l, w, h, Math.round(grain)), w, h, grain * 1.2), e = 0.65
  for (let p = 0; p < n; p++) {
    const line = step(0.03, 0.065, m[p]) * step(ridge - 0.14, ridge + 0.14, l[p] / (Math.max(0.03, m[p]) ** e * 0.15 ** (1 - e)))
    ink[p] = Math.min(step(solid - 0.13, solid + 0.13, tone[p]), 1 - line)
  }
}
/** Größter Wert im Umkreis (Quadrat) */
function grow(a, w, h, r) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) { const q = a[y * w + i]; if (q > v) v = q } t[y * w + x] = v }
  for (let y = 0; y < h; y++) for (let i = Math.max(0, y - r); i <= Math.min(h - 1, y + r); i++) for (let x = 0, q = y * w, u = i * w; x < w; x++) if (t[u + x] > o[q + x]) o[q + x] = t[u + x]
  return o
}
/** Winzige Farbinseln (Mischfarben an Kanten) gehen an den größten Nachbarn */
function mergeSlivers(cls, w, h, min = 80) {
  for (let round = 0; round < 2; round++) {
    const id = new Int32Array(w * h).fill(-1), stack = new Int32Array(w * h)
    for (let s = 0; s < cls.length; s++) {
      if (id[s] >= 0) continue
      const c = cls[s], pts = [], near = new Uint32Array(8); let top = 0
      stack[top++] = s; id[s] = s; let area = 0
      while (top) {
        const p = stack[--top], x = p % w; area++; if (pts.length < min) pts.push(p)
        for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) { if (q < 0 || q >= cls.length) continue; if (cls[q] !== c) near[cls[q]]++; else if (id[q] < 0) { id[q] = s; stack[top++] = q } }
      }
      if (area < min) { let b = c, m = 0; near.forEach((v, i) => { if (v > m) { m = v; b = i } }); for (const p of pts) cls[p] = b }
    }
  }
}
/** Gelbe, rote und hautfarbene Fleckchen mitten in Grün oder Blau sind Kratzer im Scan */
function islands(cls, ink, w, h, max = 700) {
  const mask = new Uint8Array(w * h); for (let p = 0; p < mask.length; p++) mask[p] = cls[p] === 1 || cls[p] === 4 || cls[p] === 5 ? 1 : 0
  const { id, list } = regions(mask, w, h), near = list.map(() => [0, 0, 0, 0, 0, 0])
  for (let p = w; p < mask.length - w; p++) if (id[p] >= 0 && list[id[p]].area < max) for (const q of [p - 1, p + 1, p - w, p + w]) if (id[q] !== id[p]) near[id[p]][cls[q]]++
  const to = near.map((v) => { const all = v.reduce((a, b) => a + b, 0), c = v[2] > v[3] ? 2 : 3; return all && v[2] + v[3] > all * 0.9 ? c : -1 })
  for (let p = 0; p < mask.length; p++) if (id[p] >= 0 && list[id[p]].area < max && to[id[p]] >= 0) { cls[p] = to[id[p]]; ink[p] = 1 }
}
/** Rauschkörner in Grün und Blau: winzige halbdunkle Punkte füllen */
function specks(cls, ink, w, h) {
  const mask = new Uint8Array(w * h); for (let p = 0; p < mask.length; p++) mask[p] = (cls[p] === 2 || cls[p] === 3) && ink[p] < 0.8 ? 1 : 0
  const { id, list } = regions(mask, w, h)
  for (let p = 0; p < mask.length; p++) if (id[p] >= 0 && list[id[p]].area < 34) ink[p] = 1
}
/** Weiße Splitter in dunklen Schraffuren gehören zur Farbe daneben */
function holes(cls, ink, w, h, max) {
  const mask = new Uint8Array(w * h); for (let p = 0; p < mask.length; p++) mask[p] = cls[p] === 0 && ink[p] > 0.12 ? 1 : 0
  const { id, list } = regions(mask, w, h), best = list.map(() => [0, 0, 0, 0, 0, 0])
  for (let y = 12; y < h - 12; y += 1) for (let x = 12; x < w - 12; x += 1) { const p = y * w + x, i = id[p]; if (i < 0 || list[i].area >= max) continue; for (const [dx, dy] of [[9, 0], [-9, 0], [0, 9], [0, -9], [6, 6], [-6, -6], [6, -6], [-6, 6]]) { const c = cls[p + dy * w + dx]; if (c) best[i][c]++ } }
  for (let p = 0; p < mask.length; p++) if (id[p] >= 0 && list[id[p]].area < max) { const v = best[id[p]], c = v.indexOf(Math.max(...v)); if (v[c]) cls[p] = c }
}
/** Staub: kleine Punkte frei auf dem Papier, abseits der Zeichnung. Unter der Fläche tiny auch nah daran. */
function dust(cls, ink, w, h, tiny) {
  const mask = new Uint8Array(w * h); for (let p = 0; p < mask.length; p++) mask[p] = cls[p] !== 0 || ink[p] < 0.93 ? 1 : 0
  const { id, list } = regions(mask, w, h), big = new Float32Array(w * h)
  for (let p = 0; p < mask.length; p++) if (id[p] >= 0 && list[id[p]].area > 1400) big[p] = 1
  // Nur das äußere Papier: Kleines im Inneren einer Zeichnung (Schrift, Knöpfe) bleibt
  const free = new Uint8Array(w * h); for (let p = 0; p < free.length; p++) free[p] = id[p] >= 0 && list[id[p]].area > 1400 ? 0 : 1
  const air = regions(free, w, h), outer = air.id[0], near = blur(big, w, h, 14)
  const drop = list.map((r) => r.area <= 1400), touch = new Uint8Array(list.length)
  for (let p = 0; p < mask.length; p++) if (id[p] >= 0 && (near[p] > (list[id[p]].area < tiny ? 0.3 : 0.012) || air.id[p] !== outer)) touch[id[p]] = 1
  for (let p = 0; p < mask.length; p++) if ((id[p] >= 0 && drop[id[p]] && !touch[id[p]]) || (air.id[p] === outer && near[p] < 0.006)) { cls[p] = 0; ink[p] = 1 }
}

// ---------- Einzelscans: Asse und Bildkarten ----------
/** Karte im Scan: 601 x 992 Punkte. a = Drehung (rad, im Uhrzeigersinn), x/y = Kartenmitte im Scan. gold: Münzen [u, v, r, frei] in Kartenbreiten, frei = nichts verdeckt die Münze */
const SCANS = {
  'ori-1': { f: 'ASSO_d_oro', a: -0.008, x: 307, y: 526 },
  'coppe-1': { f: 'ASSO_COPPE', a: -0.008, x: 289, y: 499 },
  'spade-1': { f: 'ASSO_SPADA', a: 0.006, x: 295, y: 529 },
  'bastoni-1': { f: 'ASSO_BASTONI', a: -0.004, x: 300, y: 499 },
  'ori-8': { f: 'DONNA_AREMI', a: 0.052, x: 316, y: 528, blue: [74, 108, 176], gold: [[0.234, 0.248, 0.097, 1]] },
  'coppe-8': { f: 'DONNA_COPPE', a: -0.027, x: 287, y: 557, blue: [72, 108, 176], green: [82, 122, 60] },
  'spade-8': { f: 'DONNA_SPADA', a: 0.046, x: 308, y: 556, green: [82, 122, 58], fix: [[344, 292, 356, 406, 'yellow', 'green'], [275, 286, 284, 296, 'yellow', 'green'], [278, 330, 286, 345, 'yellow', 'green'], [277, 345, 286, 377, 'yellow', 'green']] },
  'bastoni-8': { f: 'DONNA_BASTONI', a: -0.008, x: 299, y: 539, blue: [60, 96, 168], green: [92, 135, 60], fix: [[124, 108, 168, 152, 'yellow', 'green'], [112, 278, 126, 296, 'paper', 'paper', 1]] },
  'ori-9': { f: 'CAVALLO_AREMI', a: 0.004, x: 290, y: 501, blue: [54, 90, 168], green: [74, 116, 50], gold: [[0.236, 0.25, 0.095]], fix: [[324, 368, 346, 396, 'paper', 'blue', 1]] },
  'coppe-9': { f: 'CAVALLO_CAPPE', a: -0.004, x: 292, y: 531, green: [58, 98, 52] },
  'spade-9': { f: 'CAVALLO_SPADE', a: 0.022, x: 288, y: 490, green: [68, 108, 50], fix: [[90, 180, 96, 222, 'paper', 'blue', 1], [91, 154, 96, 181, 'paper', 'blue']] },
  'bastoni-9': { f: 'CAVALLO_BASTONI', a: 0, x: 291, y: 511, green: [60, 104, 52], fix: [[347, 298, 354, 306, '*', 'blue', 1]] },
  'ori-10': { f: 'RE_AREMI', a: 0.053, x: 317, y: 526, gold: [[0.739, 0.284, 0.109, 1]] },
  'coppe-10': { f: 'RE_COPPE', a: 0.022, x: 291, y: 491, fix: [[266, 374, 303, 398, 'yellow', 'green'], [378, 116, 404, 152, 'yellow', 'green'], [378, 138, 390, 148, 'paper', 'green'], [214, 655, 226, 668, 'paper', 'blue', 1], [415, 770, 431, 782, '*', 'blue', 1]] },
  'spade-10': { f: 'RE_SPADE', a: -0.03, x: 291, y: 574 },
  'bastoni-10': { f: 'RE_BASTONI', a: 0, x: 296, y: 549, fix: [[396, 557, 410, 568, 'paper', 'blue', 1], [504, 874, 518, 887, '*', 'green', 1]] },
}
async function fromScan(name) {
  const s = SCANS[name], img = await load(join(SRC, `${s.f}.jpg`)), k = 601 / WW, c = Math.cos(s.a), n = Math.sin(s.a)
  const rgb = resample(img, WW, HH, (x, y, o) => { const u = (x - WW / 2) * k, v = (y - HH / 2) * k; o[0] = s.x + u * c - v * n; o[1] = s.y + u * n + v * c })
  const scan = { ...SCAN }; for (const c of ['green', 'blue']) if (s[c]) scan[c] = { ...SCAN[c], c: s[c] }
  return separate(alongLines(rgb, WW, HH, 1 / k, 2.8 / k), WW, HH, { ...s, scan }).rgb
}

// ---------- Zahlenkarten: Bögen mit 10 Karten, dazu die Farbzeichen als Vektor ----------
const SHEET_INK = {
  paper: { c: [253, 251, 244], min: 0.36, max: 0.55 }, red: { c: [228, 60, 28], min: 0.3, max: 0.52 }, green: { c: [62, 138, 58], min: 0.26, max: 0.52, soft: 1.2 },
  blue: { c: [92, 156, 220], min: 0.3, max: 0.52 }, yellow: { c: [240, 186, 34], min: 0.32, max: 0.52 }, flesh: SCAN.flesh, // Hautfarbe kommt auf den Karten 2 bis 7 nicht vor
}
/** w = Kartenbreite im Bogen, je Wert die Kartenmitte im Bogen */
const SHEETS = {
  ori: { f: 'denari', w: 209, 2: [306.45, 168], 3: [518, 167.7], 4: [728.5, 163.5], 5: [97, 508.5], 6: [309, 505], 7: [517, 506] },
  coppe: { f: 'coppe', w: 211, 2: [308.9, 168.5], 3: [520, 168], 4: [731, 167.5], 5: [98.5, 510], 6: [310.5, 510], 7: [521.5, 509] },
  spade: { f: 'spade', w: 176, 2: [258, 140], 3: [435, 140], 4: [611, 140], 5: [83.5, 426], 6: [258.5, 422], 7: [433.5, 427] },
  bastoni: { f: 'bastoni', w: 249, 2: [365, 199], 3: [614, 199], 4: [863, 198], 5: [117, 598], 6: [364.5, 594], 7: [613.5, 603] },
}
/** Farbzeichen je Karte: [x, y, Drehung in Grad, gespiegelt, Farben getauscht], in Kartenbreiten von links oben. Gemessen an den Bögen, Scanfehler ausgeglichen. */
const PIPS = {
  'ori-4': [[0.298, 0.3225], [0.702, 0.3225], [0.298, 1.2975], [0.702, 1.2975]],
  'ori-5': [[0.298, 0.3225], [0.702, 0.3225], [0.298, 1.2975], [0.702, 1.2975]],
  'ori-6': [[0.299, 0.322], [0.701, 0.322], [0.299, 0.81], [0.701, 0.81], [0.299, 1.298], [0.701, 1.298]],
  'ori-7': [[0.299, 0.321], [0.701, 0.321], [0.5, 0.614], [0.299, 0.908], [0.701, 0.908], [0.299, 1.299], [0.701, 1.299]],
  'coppe-4': [[0.254, 0.412], [0.746, 0.412], [0.254, 1.208, 180], [0.746, 1.208, 180]],
  'coppe-5': [[0.254, 0.404], [0.746, 0.404], [0.5, 0.81], [0.254, 1.216], [0.746, 1.216]],
  'coppe-6': [[0.255, 0.404], [0.5, 0.404], [0.745, 0.404], [0.255, 1.216], [0.5, 1.216], [0.745, 1.216]],
  'coppe-7': [[0.255, 0.404], [0.745, 0.404], [0.497, 0.609], [0.255, 0.81], [0.745, 0.81], [0.255, 1.216], [0.745, 1.216]],
  'spade-4': [[0.297, 0.414, 153, 1], [0.703, 0.414, -153, 1], [0.297, 1.206, 27], [0.703, 1.206, -27, 1]],
  'spade-5': [[0.258, 0.4417, 180, 1], [0.742, 0.4417, 180, 1], [0.495, 0.81, -90, 1], [0.258, 1.1783, 0, 1], [0.742, 1.1783, 0, 1]],
  'spade-6': [[0.256, 0.4425, 0, 1], [0.498, 0.439, 180], [0.744, 0.4425, 0, 1], [0.256, 1.1775, 180, 1], [0.498, 1.181], [0.744, 1.1775, 180, 1]],
  'spade-7': [[0.256, 0.4417, 180, 1], [0.498, 0.4417, 180, 1], [0.743, 0.4417, 180, 1], [0.495, 0.81, -90, 1], [0.256, 1.1785, 0, 1], [0.498, 1.1785, 0, 1], [0.743, 1.1785, 0, 1]],
  'bastoni-4': [[0.311, 0.4555, -23.5, 1], [0.689, 0.4555, 23.5, 0, 1], [0.311, 1.1645, -156, 0, 1], [0.689, 1.1645, 156, 1]],
  'bastoni-5': [[0.308, 0.451, 153.4], [0.692, 0.451, -153.4, 1, 1], [0.5, 0.81, 90, 0, 1], [0.308, 1.169, 26.6, 1, 1], [0.692, 1.169, -26.6]],
  'bastoni-6': [[0.296, 0.488, -15.4, 1], [0.5, 0.464, 0, 1], [0.704, 0.488, 15.4, 1], [0.296, 1.132, -164.6, 1], [0.5, 1.156, 180, 1], [0.704, 1.132, 164.6, 1]],
  'bastoni-7': [[0.243, 0.469, 0, 1], [0.502, 0.469, 180, 1, 1], [0.757, 0.469], [0.5, 0.805, -90, 0, 1], [0.243, 1.151, 180, 0, 1], [0.5, 1.151, 0, 1], [0.757, 1.151, 180, 1, 1]],
}
/** Höhe des Zeichens in Kartenbreiten */
const PIP_H = { ori: 0.308, coppe: 0.3075, spade: 0.614, bastoni: 0.5145 }
const hex = (c) => '#' + c.map((x) => x.toString(16).padStart(2, '0')).join('')
/** Münze der Karten 4 bis 7, Maße aus dem Mittel aller 21 Münzen des Bogens: 33 Striche, acht Kugeln, Mond in der Mitte */
export const coinSvg = (size, gold = hex(INK.gold), black = hex(INK.black)) => {
  const dots = Array.from({ length: 8 }, (_, i) => { const a = ((i * 45 + 3.3) * Math.PI) / 180; return `<circle cx="${(Math.sin(a) * 0.366).toFixed(4)}" cy="${(-Math.cos(a) * 0.366).toFixed(4)}" r=".08"/>` }).join('')
  const u = (2 * Math.PI * 0.686) / 33
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-1 -1 2 2"><circle r=".998" fill="${black}"/><circle r=".952" fill="${gold}"/>
<g fill="none" stroke="${black}"><circle r=".785" stroke-width=".04"/><circle r=".585" stroke-width=".04"/><circle r=".686" stroke-width=".036" stroke-linecap="butt" stroke-dasharray="${(u * 0.6).toFixed(5)} ${(u * 0.4).toFixed(5)}"/></g>
<circle r=".492" fill="${black}"/><g fill="${gold}">${dots}<circle r=".176"/></g><circle cx=".012" cy="-.012" r=".137" fill="${black}"/><circle cx="-.034" cy=".034" r=".112" fill="${gold}"/></svg>`
}
/** Farbzeichen als Bild mit Deckkraft, in der gemeinsamen Palette */
async function sprite(suit, swapped, height) {
  if (suit === 'ori') { const { data, info } = await sharp(Buffer.from(coinSvg(height))).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { d: data, w: info.width, h: info.height } }
  const inkOf = (c) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return r > 200 && g > 200 ? 'yellow' : r > 150 && g < 100 ? 'red' : g > 90 ? 'green' : 'black' }
  const svg = readFileSync(join(SRC, `Seme_${suit}_carte_siciliane.svg`), 'utf8').replace(/#[0-9a-f]{6}/gi, (c) => { let k = inkOf(c); if (swapped) k = k === 'red' ? 'green' : k === 'green' ? 'red' : k; return hex(INK[k]) })
  const { data, info } = await sharp(Buffer.from(svg), { density: 72 * Math.max(1, height / 370) }).resize({ height }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  // Farbsäume außerhalb der Umrisslinie gehören nicht zum Zeichen: Rand wird schwarz
  const a = new Float32Array(info.width * info.height); for (let p = 0; p < a.length; p++) a[p] = data[p * 4 + 3] / 255
  const pad = 12, W2 = info.width + 2 * pad, H2 = info.height + 2 * pad, big = new Float32Array(W2 * H2), out = Buffer.alloc(W2 * H2 * 4)
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) big[(y + pad) * W2 + x + pad] = a[y * info.width + x]
  const near = blur(big, W2, H2, height * 0.0022)
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    const q = (y + pad) * W2 + x + pad, p = (y * info.width + x) * 4, k = step(0.86, 0.97, near[q])
    for (let c = 0; c < 3; c++) out[q * 4 + c] = Math.round(INK.black[c] + (data[p + c] - INK.black[c]) * k)
    out[q * 4 + 3] = data[p + 3]
  }
  return { d: out, w: W2, h: H2, pad }
}
/** Stempelt ein Zeichen: Mitte x/y und Höhe in Bildpunkten, 3 x 3 Teilpunkte */
function stamp(rgb, sp, x, y, height, deg = 0, mirror = 0) {
  const inner = sp.h - 2 * (sp.pad ?? 0), k = inner / height, c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180), R = Math.hypot(sp.w, sp.h) / 2 / k + 2
  for (let Y = Math.max(0, Math.floor(y - R)); Y < Math.min(HH, y + R); Y++) for (let X = Math.max(0, Math.floor(x - R)); X < Math.min(WW, x + R); X++) {
    let r = 0, g = 0, b = 0, a = 0
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const dx = X + (i + 0.5) / 3 - x, dy = Y + (j + 0.5) / 3 - y, u = (dx * c + dy * s) * k * (mirror ? -1 : 1) + sp.w / 2 - 0.5, v = (-dx * s + dy * c) * k + sp.h / 2 - 0.5, iu = Math.floor(u), iv = Math.floor(v)
      if (iu < 0 || iv < 0 || iu >= sp.w - 1 || iv >= sp.h - 1) continue
      const fu = u - iu, fv = v - iv
      for (let m = 0; m < 4; m++) { const f = (m & 1 ? fu : 1 - fu) * (m & 2 ? fv : 1 - fv), q = ((iv + (m >> 1)) * sp.w + iu + (m & 1)) * 4, A = sp.d[q + 3] * f; r += sp.d[q] * A; g += sp.d[q + 1] * A; b += sp.d[q + 2] * A; a += A }
    }
    if (!a) continue
    const p = (Y * WW + X) * 3, A = a / (9 * 255), q = 1 / (9 * 255)
    rgb[p] = Math.round(rgb[p] * (1 - A) + r * q); rgb[p + 1] = Math.round(rgb[p + 1] * (1 - A) + g * q); rgb[p + 2] = Math.round(rgb[p + 2] * (1 - A) + b * q)
  }
}
/**
 * Gleiche Motive des Bogens werden übereinandergelegt und gemittelt, das bringt Einzelheiten zurück. Mitte, Drehung und Maßstab je Abdruck
 * (vermessen). rings: Zonen [von, bis] im Radius 1, die rundum gleich sind, dort zählt das Mittel über den ganzen Kreis.
 */
const COPIES = {
  'ori-2': { r: 56.85, at: [[306.58, 96.33], [306.33, 239.7]], rings: [[0.6, 0.775], [0.9, 1.07]] },
  'ori-3': { r: 32.8, at: [[552.33, 75.82], [478.3, 167.89], [551.58, 259.55]], rings: [[0.515, 0.69], [0.9, 1.1]] },
  'ori-5': { r: 61.33, at: [[97.46, 508.37]], rings: [[0.885, 1.06]] },
  'coppe-2': { box: [33.5, 48.5], at: [[309, 104.5, 0], [308.73, 232.5, 180]], more: [[483.69, 88.47, 0], [557.83, 167.47, 0], [482.51, 247.88, 0]] },
  'coppe-3': { box: [33.5, 48.5], at: [[483.69, 88.47, 0], [557.83, 167.47, 0], [482.51, 247.88, 0]], more: [[309, 104.5, 0], [308.73, 232.5, 180]] },
}
function overlay(rgb, img, name, [cx, cy], k) {
  const t = COPIES[name]; if (!t) return
  const all = [...t.at, ...(t.more ?? [])], v = [0, 0, 0], [bx, by] = t.box ?? [t.r * 1.1, t.r * 1.1]
  const mean = (u, w, out) => { out.fill(0); for (const [X, Y, d = 0] of all) { const s = d === 180 ? -1 : 1; sample(img, X + u * s, Y + w * s, v); for (let c = 0; c < 3; c++) out[c] += v[c] / all.length } }
  const bins = 800, ring = t.rings ? Array.from({ length: bins }, (_, i) => { const r = (i / bins) * 1.12 * t.r, o = [0, 0, 0], m = [0, 0, 0]; for (let a = 0; a < 240; a++) { mean(r * Math.cos((a * Math.PI) / 120), r * Math.sin((a * Math.PI) / 120), m); for (let c = 0; c < 3; c++) o[c] += m[c] / 240 } return o }) : null
  const out = [0, 0, 0]
  for (const [X, Y, d = 0] of t.at) {
    const s = d === 180 ? -1 : 1, x0 = (X - cx) / k + WW / 2, y0 = (Y - cy) / k + HH / 2
    for (let y = Math.max(0, Math.floor(y0 - by / k)); y < Math.min(HH, y0 + by / k); y++) for (let x = Math.max(0, Math.floor(x0 - bx / k)); x < Math.min(WW, x0 + bx / k); x++) {
      const u = (x + 0.5 - x0) * k * s, w = (y + 0.5 - y0) * k * s, r = t.r ? Math.hypot(u, w) / t.r : 0
      if (r > 1.09) continue
      mean(u, w, out)
      if (ring) for (const [a, b] of t.rings) { const f = step(a - 0.012, a + 0.012, r) * (1 - step(b - 0.012, b + 0.012, r)); if (f > 0) { const q = ring[Math.min(bins - 1, Math.round((r / 1.12) * bins))]; for (let c = 0; c < 3; c++) out[c] += (q[c] - out[c]) * f } }
      for (let c = 0; c < 3; c++) rgb[c][y * WW + x] = out[c]
    }
  }
}
/** Karte aus dem Bogen hochrechnen */
async function fromSheet(name, o = {}) {
  const [suit, rank] = name.split('-'), t = SHEETS[suit], [cx, cy] = t[rank], img = await load(join(SRC, `Carte_da_gioco_siciliane_-_${t.f}.jpg`)), k = t.w / WW
  let rgb = resample(img, WW, HH, (x, y, a) => { a[0] = cx + (x - WW / 2) * k; a[1] = cy + (y - HH / 2) * k })
  overlay(rgb, img, name, [cx, cy], k)
  const m = Math.round(0.035 * WW), edge = (x, y) => x < m || y < m || x >= WW - m || y >= HH - m // Scanrand
  for (let y = 0; y < HH; y++) for (let x = 0; x < WW; x++) if (edge(x, y)) for (let c = 0; c < 3; c++) rgb[c][y * WW + x] = SHEET_INK.paper.c[c]
  rgb = alongLines(rgb, WW, HH, 0.9 / k, 2.4 / k)
  return separate(rgb, WW, HH, { fix: FIX[name], sigma: 0.55 / k, scan: SHEET_INK, dark: [38, 30, 24], crisp: 1 / k, skip: ['flesh'], ...o })
}
/** Der Kopf der Wasserträgerin ist im Bogen nur sieben Punkte groß: nachgezeichnet */
const HEAD = `<svg xmlns="http://www.w3.org/2000/svg" width="${WW}" height="${HH}" viewBox="0 0 ${W} ${H}"><g transform="translate(320 619)" fill="${hex(INK.paper)}" stroke="${hex(INK.black)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
<path d="M-9 -14C-19 -13 -21 -3 -17 3C-14 8 -10 9 -8 12L9 12C11 8 15 7 17 2C20 -5 17 -13 9 -14C4 -17 -4 -17 -9 -14Z"/><path d="M-8 -4C-9 5 -5 14 1 15C7 13 10 5 9 -4C4 -9 -3 -9 -8 -4Z"/>
<path d="M-5 -1.5L-2 -1.8M3.5 -1.8L6.5 -1.5M1 0L.2 5L2 5.2M-1.5 9.2L3.5 9.2M-13 -8C-15 -4 -14 0 -12 3M12 -9C15 -5 14 -1 12 3" fill="none" stroke-width="1.5"/></g></svg>`
async function retouch(rgb, svg) {
  const d = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer()
  for (let p = 0; p < WW * HH; p++) { const a = d[p * 4 + 3] / 255; if (a) for (let c = 0; c < 3; c++) rgb[p * 3 + c] = Math.round(rgb[p * 3 + c] * (1 - a) + d[p * 4 + c] * a) }
}
async function numberCard(name) {
  const suit = name.split('-')[0], pips = PIPS[name], out = Buffer.alloc(WW * HH * 3)
  for (let p = 0; p < WW * HH; p++) for (let c = 0; c < 3; c++) out[p * 3 + c] = INK.paper[c]
  const height = PIP_H[suit] * WW
  if (EXTRA[name]) { // Beiwerk aus dem Bogen
    const [x0, y0, x1, y1] = EXTRA[name].map((v) => Math.round(v * WW)), { rgb } = await fromSheet(name, name === 'ori-5' ? { gold: [[0.502, 0.81, 0.268, 1]] } : {})
    // Was über den Fensterrand ragt, ist ein Farbzeichen des Bogens und wird weiter unten sauber gestempelt
    const w = x1 - x0, h = y1 - y0, mask = new Uint8Array(w * h), at = (x, y) => ((y + y0) * WW + x + x0) * 3
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = at(x, y); mask[y * w + x] = rgb[p] < 238 || rgb[p + 2] < 228 ? 1 : 0 }
    const { id, list } = regions(mask, w, h), cut = list.map((r) => r.x0 === 0 || r.y0 === 0 || r.x1 === w - 1 || r.y1 === h - 1 || r.area < 60)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!mask[y * w + x] || !cut[id[y * w + x]]) rgb.copy(out, at(x, y), at(x, y), at(x, y) + 3)
    if (name === 'coppe-7') await retouch(out, HEAD)
  }
  const sp = [await sprite(suit, false, 1100), suit === 'bastoni' ? await sprite(suit, true, 1100) : null]
  for (const [x, y, deg, mirror, swap] of pips) stamp(out, sp[swap ? 1 : 0], x * WW, y * WW, height, deg, mirror)
  return out
}
/** Fenster mit dem Beiwerk, in Kartenbreiten [x0, y0, x1, y1] */
const EXTRA = {
  'ori-5': [0.2, 0.5, 0.8, 1.12], 'coppe-4': [0.2, 0.62, 0.82, 1.0], 'coppe-5': [0.12, 0.6, 0.4, 1.0], 'coppe-6': [0.1, 0.59, 0.9, 1.04], 'coppe-7': [0.37, 0.8, 0.65, 1.32],
  'spade-4': [0.46, 0.5, 0.97, 1.1], 'spade-5': [0.28, 0.36, 0.72, 0.73], 'spade-6': [0.5, 0.68, 0.74, 0.9], 'spade-7': [0.3, 0.45, 0.45, 0.7], 'bastoni-7': [0.32, 0.4, 0.44, 0.72],
}

// ---------- Rückseite: eigener Entwurf nach dem Muster des Carretto siciliano, um 180 Grad drehbar ----------
export function backSvg() {
  const c = { wine: '#6b1120', deep: '#4c0a16', dark: '#350710', gold: '#dba746', light: '#f3d48a', cream: '#f4e7cc', blue: '#2a4f98', green: '#2f7048', red: '#c33323' }
  const p = [], line = (x, y, w, h, s, col, r = 0, o = 1) => p.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="none" stroke="${col}" stroke-width="${s}" opacity="${o}"/>`)
  p.push(`<rect width="640" height="1037" fill="${c.deep}"/>`)
  // Feld aus Rauten
  const X = 92, Y = 92, FW = 640 - 2 * X, FH = 1037 - 2 * Y, nx = 8, ny = 12, w = FW / nx, h = FH / ny
  p.push(`<rect x="${X}" y="${Y}" width="${FW}" height="${FH}" fill="${c.wine}"/>`)
  const rh = (x, y, k, a) => `<path d="M${x} ${y - (h / 2) * k}L${x + (w / 2) * k} ${y}L${x} ${y + (h / 2) * k}L${x - (w / 2) * k} ${y}Z" ${a}/>`
  const petal = (x, y, r, n, col, fat = 0.34) => Array.from({ length: n }, (_, i) => `<path d="M0 0C${r * fat} ${-r * 0.35} ${r * fat} ${-r * 0.8} 0 ${-r}C${-r * fat} ${-r * 0.8} ${-r * fat} ${-r * 0.35} 0 0Z" transform="translate(${x} ${y}) rotate(${(360 / n) * i})" fill="${col}"/>`).join('')
  for (let j = 0; j <= ny * 2; j++) for (let i = j % 2; i <= nx * 2; i += 2) {
    const x = X + (i * w) / 2, y = Y + (j * h) / 2, edge = i === 0 || j === 0 || i === nx * 2 || j === ny * 2
    p.push(rh(x, y, 1, `fill="none" stroke="${c.gold}" stroke-width="1.6" opacity=".45"`))
    p.push(rh(x, y, 0.74, `fill="${j % 2 ? c.deep : c.dark}" opacity=".8"`))
    if (!edge) p.push(j % 2 ? petal(x, y, 12.5, 4, '#b98338') + `<circle cx="${x}" cy="${y}" r="2.6" fill="${c.deep}"/>` : rh(x, y, 0.36, `fill="none" stroke="${c.gold}" stroke-width="1.5"`) + `<circle cx="${x}" cy="${y}" r="2.6" fill="${c.light}"/>`)
  }
  // Rahmen: alles außerhalb des Feldes abdecken, dann Zähne und Rauten wie am Karren
  p.push(`<path d="M0 0H640V1037H0ZM${X} ${Y}V${1037 - Y}H${640 - X}V${Y}Z" fill="${c.deep}" fill-rule="evenodd"/>`)
  const A = 40, B = 84, D = B - A
  p.push(`<path d="M${A} ${A}H${640 - A}V${1037 - A}H${A}ZM${B} ${B}V${1037 - B}H${640 - B}V${B}Z" fill="${c.wine}" fill-rule="evenodd"/>`)
  const side = (len, n, tf) => { let o = ''; const m = len / n; for (let i = 0; i < n; i++) { const a = i * m, col = [c.red, c.blue, c.green][Math.min(i, n - 1 - i) % 3]
    o += `<path d="M${a + 1.5} 0H${a + m - 1.5}L${a + m / 2} ${D * 0.72}Z" fill="${c.gold}"/><path d="M${a + 9} 4H${a + m - 9}L${a + m / 2} ${D * 0.5}Z" fill="${col}"/>`
    if (i) o += `<path d="M${a} ${D * 0.36}L${a + 7.5} ${D * 0.66}L${a} ${D * 0.95}L${a - 7.5} ${D * 0.66}Z" fill="${c.cream}"/><path d="M${a} ${D * 0.53}L${a + 3.4} ${D * 0.66}L${a} ${D * 0.8}L${a - 3.4} ${D * 0.66}Z" fill="${c.wine}"/>` } return `<g transform="${tf}">${o}</g>` }
  const LW = 640 - 2 * B, LH = 1037 - 2 * B
  const half = side(LW, 11, `translate(${B} ${A})`) + side(LH, 20, `translate(${A} ${1037 - B}) rotate(-90)`)
  p.push(half, `<g transform="rotate(180 320 518.5)">${half}</g>`)
  for (const [x, y] of [[A, A], [640 - B, A], [A, 1037 - B], [640 - B, 1037 - B]]) p.push(`<rect x="${x}" y="${y}" width="${D}" height="${D}" fill="${c.gold}"/><rect x="${x + 4}" y="${y + 4}" width="${D - 8}" height="${D - 8}" fill="${c.deep}"/>${petal(x + D / 2, y + D / 2, 17, 8, c.cream, 0.24)}<circle cx="${x + D / 2}" cy="${y + D / 2}" r="4.6" fill="${c.gold}"/>`)
  line(27, 27, 586, 983, 5, c.gold, 13); line(A - 1, A - 1, 642 - 2 * A, 1039 - 2 * A, 2.4, c.light); line(B, B, 640 - 2 * B, 1037 - 2 * B, 2.4, c.gold); line(B + 6, B + 6, 628 - 2 * B, 1025 - 2 * B, 1.4, c.light, 0, 0.75)
  // Mitte: Sonne mit Zitronenblüte, darüber und darunter ein Zitronenzweig
  const cy = 518.5, ray = (r0, r1, half, n, off, col) => Array.from({ length: n }, (_, i) => `<path d="M${-half} ${-r0}L0 ${-r1}L${half} ${-r0}Z" transform="translate(320 ${cy}) rotate(${(360 / n) * (i + off)})" fill="${col}"/>`).join('')
  const lemon = `<g transform="translate(320 ${cy - 178})"><g stroke="${c.dark}" stroke-width="2.2" stroke-linejoin="round"><path d="M0 34C-34 30 -62 6 -74 -26C-42 -28 -10 -6 0 34Z" fill="${c.green}"/><path d="M0 34C34 30 62 6 74 -26C42 -28 10 -6 0 34Z" fill="${c.green}"/><path d="M0 -44C5 -39 9 -36 14 -31C30 -20 32 8 15 22C9 28 5 30 0 35C-5 30 -9 28 -15 22C-32 8 -30 -20 -14 -31C-9 -36 -5 -39 0 -44Z" fill="#edbd3c"/></g><path d="M-8 -22C-18 -12 -18 4 -10 14" fill="none" stroke="${c.light}" stroke-width="4" stroke-linecap="round"/><path d="M-8 28C-30 18 -50 2 -64 -18M8 28C30 18 50 2 64 -18" fill="none" stroke="${c.light}" stroke-width="1.6" opacity=".8"/></g>`
  p.push(`<path d="M320 ${cy - 246}L${320 + 152} ${cy}L320 ${cy + 246}L${320 - 152} ${cy}Z" fill="${c.deep}" stroke="${c.gold}" stroke-width="5"/><path d="M320 ${cy - 230}L${320 + 142} ${cy}L320 ${cy + 230}L${320 - 142} ${cy}Z" fill="none" stroke="${c.light}" stroke-width="1.5" opacity=".8"/>`)
  p.push(`<circle cx="320" cy="${cy}" r="114" fill="${c.deep}" stroke="${c.gold}" stroke-width="5"/>`, ray(60, 104, 9, 16, 0, c.gold), ray(60, 88, 6, 16, 0.5, c.cream), `<circle cx="320" cy="${cy}" r="64" fill="${c.gold}"/><circle cx="320" cy="${cy}" r="58" fill="${c.wine}"/>`)
  p.push(petal(320, cy, 50, 6, c.cream, 0.4), Array.from({ length: 6 }, (_, i) => `<path d="M0 -12V-34" transform="translate(320 ${cy}) rotate(${60 * i})" stroke="${c.gold}" stroke-width="2" stroke-linecap="round"/>`).join(''), `<circle cx="320" cy="${cy}" r="12" fill="${c.gold}"/><circle cx="320" cy="${cy}" r="5.5" fill="${c.red}"/>`)
  p.push(lemon, `<g transform="rotate(180 320 ${cy})">${lemon}</g>`)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WW}" height="${HH}" viewBox="0 0 640 1037">${p.join('')}</svg>`
}
const save = async (rgb, name) => {
  const file = join(OUT, `${name}.webp`)
  const info = await sharp(rgb, { raw: { width: WW, height: HH, channels: 3 } }).resize(W, H, { kernel: 'lanczos3' }).webp({ quality: name === 'back' ? 74 : 90, smartSubsample: true, effort: 6 }).toFile(file)
  console.log(`${name.padEnd(11)} ${Math.round(info.size / 1024)} KB`)
}
const ORI_GOLD = { 2: [[0.5, 0.467, 0.268, 1], [0.5, 1.153, 0.268, 1]], 3: [[0.664, 0.37, 0.153, 1], [0.31, 0.811, 0.153, 1], [0.661, 1.249, 0.153, 1]] }
/** Jede Karte: Name -> Zeichner */
/** Handretusche der Bögen: Knickfalte neben der Laterne, Pfoten und Rute des Hundes, weiße Klingenspitzen */
const FIX = {
  'coppe-5': [[221, 450, 262, 470, '*', 'paper', 1]],
  'spade-5': [[248, 362, 254, 390], [254, 385, 258, 391], [334, 358, 340, 380], [335, 380, 343, 385], [353, 356, 359, 362], [357, 362, 362, 368], [359, 368, 364, 376], [248, 331, 252, 334], [243, 334, 250, 338], [236, 338, 245, 342]].map((r) => [...r, 'paper', 'yellow']),
  'spade-2': [[150, 870, 190, 930, 'paper', 'green', 2], [440, 870, 485, 930, 'paper', 'green', 2]],
  'spade-3': [[115, 825, 160, 866, 'paper', 'green', 2], [290, 880, 330, 930, 'paper', 'green', 2], [415, 860, 445, 896, 'paper', 'green', 2]],
}
const JOBS = Object.fromEntries([
  ['back', async () => sharp(Buffer.from(backSvg())).flatten().toColourspace('srgb').raw().toBuffer()],
  ...Object.keys(SCANS).map((n) => [n, () => fromScan(n)]),
  ...Object.keys(PIPS).map((n) => [n, () => numberCard(n)]),
  ...Object.keys(SHEETS).flatMap((s) => [2, 3].map((r) => [`${s}-${r}`, async () => (await fromSheet(`${s}-${r}`, s === 'ori' ? { gold: ORI_GOLD[r] } : {})).rgb])),
])
const work = async (names) => { for (const name of names) try { await save(await JOBS[name](), name) } catch (e) { console.log(name, 'fehlt:', e.message) } }
if (!isMainThread) await work(workerData)
else if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  mkdirSync(OUT, { recursive: true })
  const names = Object.keys(JOBS).filter((n) => !only || only.some((o) => n === o || (!o.includes('-') && n.startsWith(`${o}-`)))), k = Math.min(6, names.length)
  await Promise.all(Array.from({ length: k }, (_, i) => new Promise((done, fail) => new Worker(fileURLToPath(import.meta.url), { argv: process.argv.slice(2), workerData: names.filter((_, j) => j % k === i) }).on('exit', done).on('error', fail))))
}
