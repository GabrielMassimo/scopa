// Zeichenwerkzeug der Druckwerkstatt: Schere, Perforierrad, Farbplatte, Rotstift, Pinsel.
// Reine SVG-Texte ohne DOM. Gleicher Startwert (`seed`) ergibt immer dieselbe Form, auch wenn sich die Größe etwas ändert.
import { makeRandom } from '../../core/util.ts'

/** Druckfarben. Die Werte stehen nur in css/base.css. */
export const INK = { tusche: 'var(--tusche)', rot: 'var(--rot)', papier: 'var(--papier)', petrol: 'var(--petrol)', ocker: 'var(--ocker)' } as const
export type Ink = keyof typeof INK
type Point = readonly [x: number, y: number]
/** Zahl für SVG, kurz geschrieben */
const n = (v: number) => String(Math.round(v * 100) / 100)
/** Würfel mit Startwert: `j(a)` liefert -a bis a */
const dice = (seed: number) => { const r = makeRandom(Math.imul(seed + 1, 2654435761)), j = (a: number) => (r() - 0.5) * 2 * a; return { r, j } }

// ---------- Kanten ----------
/** cut: Schere. perf: gelocht wie eine Briefmarke. torn: gerissen. saw: Sägezahn der Kassenrolle. seam: Abrisslinie, hier hängt ein zweites Stück an. */
export type Edge = 'cut' | 'perf' | 'torn' | 'saw' | 'seam'
/** Eine Kantenart für alle Seiten oder je eine: oben, rechts, unten, links */
export type Edges = Edge | readonly [top: Edge, right: Edge, bottom: Edge, left: Edge]
const HOLE = { perf: [8, 2.4], seam: [6.6, 1.5] } as const

/** Umriss eines Stücks Papier. `ink`: nur die Seiten mit Tuschelinie, die Abrisslinie bleibt offen. `again`: zweiter, nicht ganz deckender Strich. `flat`: ohne Löcher der Abrisslinie, für den Schatten. `ring`: wie `ink`, aber ohne Löcher und Zacken, für den Fokus. */
export function outline(w: number, h: number, edges: Edges, seed: number): { shape: string; ink: string; again: string; seams: string; flat: string; ring: string } {
  const e = typeof edges === 'string' ? [edges, edges, edges, edges] as const : edges
  // An der Abrisslinie müssen beide Stücke genau aufeinander passen, sonst liegt jede Ecke ein wenig daneben
  const at = ([[0, 0], [w, 0], [w, h], [0, h]] as const).map(([x, y], i) => { const { j } = dice(seed * 7 + i), k = e[i] === 'seam' || e[(i + 3) % 4] === 'seam' ? 0 : 1.4; return [x + j(k), y + j(k)] as const })
  const sides = e.map((kind, i) => {
    const a = at[i]!, b = at[(i + 1) % 4]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len
    const line = (salt: number) => {
      const { r, j } = dice(seed * 13 + i * 5 + salt), p = (t: number, q: number) => `${n(a[0] + ux * t - uy * q)} ${n(a[1] + uy * t + ux * q)}`
      let d = ''
      if (kind === 'cut') { const m = len > 150 ? 2 : 1; for (let q = 1; q <= m; q++) d += 'L' + p((len * (q + j(0.28))) / (m + 1), j(0.9)) }
      else if (kind === 'torn') { let t = 0, q = 0; while ((t += 1.4 + r() * 4.2) < len - 2) { q = q * 0.55 + j(2.1); d += 'L' + p(t, q) } }
      else if (kind === 'saw') { const c = Math.max(1, Math.round(len / 6.4)), s = len / c; for (let q = 0; q < c; q++) d += `L${p(s * (q + 0.5) + j(0.4), 3.6 + j(0.5))}` + (q < c - 1 ? `L${p(s * (q + 1), j(0.4))}` : '') }
      else { const [pitch, hole] = HOLE[kind], c = Math.max(1, Math.round(len / pitch)), s = len / c, v = kind === 'perf' ? 0.25 : 0; for (let q = 0; q < c; q++) { const m = s * (q + 0.5) + j(v), l = hole + j(v); d += `L${p(m - l, j(v))}A${n(l)} ${n(l + j(v))} 0 0 0 ${p(m + l, j(v))}` } }
      return `${d}L${n(b[0])} ${n(b[1])}`
    }
    return { from: `M${n(a[0])} ${n(a[1])}`, d: line(0), again: kind === 'cut' ? `M${n(a[0])} ${n(a[1])}${line(3)}` : '', seam: kind === 'seam', smooth: kind === 'cut' || kind === 'torn', to: `L${n(b[0])} ${n(b[1])}` }
  })
  const first = sides.findIndex((s) => s.seam), order = first < 0 ? sides : [...sides.slice(first), ...sides.slice(0, first)]
  const around = (d: (s: (typeof sides)[number]) => string) => sides[0]!.from + sides.map(d).join('') + 'Z', shape = around((s) => s.d)
  const open = (d: (s: (typeof sides)[number]) => string) => (first < 0 ? around(d) : order.map((s, i) => (s.seam ? '' : (order[i - 1]?.seam ? s.from : '') + d(s))).join(''))
  return {
    shape, again: sides.map((s) => s.again).join(''), seams: sides.map((s) => (s.seam ? s.from + s.d : '')).join(''),
    flat: around((s) => (s.seam ? s.to : s.d)), ink: open((s) => s.d), ring: open((s) => (s.smooth ? s.d : s.to)),
  }
}
/** Lochreihe einer Abrisslinie als Punkte von a nach b, passend zu den halben Löchern der Kante `seam` */
export function dots([ax, ay]: Point, [bx, by]: Point): string {
  const len = Math.hypot(bx - ax, by - ay), c = Math.max(1, Math.round(len / HOLE.seam[0])); let d = ''
  for (let q = 0; q < c; q++) d += `M${n(ax + ((bx - ax) * (q + 0.5)) / c)} ${n(ay + ((by - ay) * (q + 0.5)) / c)}h0`
  return `<path d="${d}" stroke="${INK.tusche}" stroke-width="${HOLE.seam[1] * 2}" stroke-linecap="round"/>`
}
/** Sprechblase, mit der Schere ausgeschnitten. `tail`: Spitze, gemessen von der linken oberen Ecke. Als `shape` für `thing`. */
export const bubble = (tail: readonly [x: number, y: number]) => (w: number, h: number) => {
  const p: [number, number][] = [[9, 3], [w * 0.52, 0], [w - 11, 4], [w, 17], [w - 2, h * 0.62], [w - 12, h - 2], [w * 0.45, h], [12, h - 4], [1, h - 16], [0, 16]]
  // Die Spitze wächst aus der Seite, die ihr am nächsten liegt
  let at = 0, best = Infinity
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]!, d = Math.hypot((a[0] + b[0]) / 2 - tail[0], (a[1] + b[1]) / 2 - tail[1]); if (d < best) { best = d; at = i } })
  const a = p[at]!, b = p[(at + 1) % p.length]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]), half = Math.min(0.4, 9 / len)
  const on = (t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], m = Math.min(1 - half - 0.05, Math.max(half + 0.05, ((tail[0] - a[0]) * (b[0] - a[0]) + (tail[1] - a[1]) * (b[1] - a[1])) / (len * len)))
  p.splice(at + 1, 0, on(m - half), [tail[0], tail[1]], on(m + half))
  return 'M' + p.map((q) => `${n(q[0])} ${n(q[1])}`).join('L') + 'Z'
}

// ---------- Farbauftrag ----------
/** Farbfläche einer Platte, mit eigenem Schnitt. Sitzt nie ganz genau. */
export const plate = (x: number, y: number, w: number, h: number, ink: Ink, seed: number) => `<path class="platte" d="${outline(w, h, 'cut', seed).shape}" transform="translate(${n(x)} ${n(y)})" fill="${INK[ink]}"/>`
/** Raster: Muster für `fill="url(#id)"`. `id` muss auf der Seite einmalig sein, `thing` gibt eine mit. */
export const halftone = (id: string, ink: Ink, pitch = 4.8, r = 1.45) => `<pattern id="${id}" width="${pitch}" height="${pitch}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="${pitch / 2}" cy="${pitch / 2}" r="${r}" fill="${INK[ink]}"/></pattern>`
/** Abgegriffener Rand einer Farbfläche: An Kanten und Ecken kommt das Papier durch */
export function wear(x: number, y: number, w: number, h: number, seed: number, amount = 0.1): string {
  const { r } = dice(seed); let d = ''
  const spot = (px: number, py: number, g: number) => { const turn = r() * 6.28; for (let q = 0; q < 5; q++) { const a = turn + q * 1.257, l = g * (0.5 + r()); d += (q ? 'L' : 'M') + n(px + Math.cos(a) * l * 1.3) + ' ' + n(py + Math.sin(a) * l) } d += 'Z' }
  for (let i = Math.round((w + h) * 2 * amount); i > 0; i--) { const t = r() * 2 * (w + h), q = r() ** 2 * 3, g = 0.25 + r() ** 5 * 1.1; if (t < w) spot(x + t, y + q, g); else if (t < w + h) spot(x + w - q, y + t - w, g); else if (t < 2 * w + h) spot(x + t - w - h, y + h - q, g); else spot(x + q, y + t - 2 * w - h, g) }
  for (const [cx, cy] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) for (let i = 0; i < 5; i++) spot(x + cx * w + (cx ? -1 : 1) * r() ** 2 * 6, y + cy * h + (cy ? -1 : 1) * r() ** 2 * 6, 0.3 + r() * 0.8)
  return `<path d="${d}" fill="${INK.papier}"/>`
}
/** Haarlinie auf einem Vordruck, mit der Feder gezogen */
export function rule(x1: number, x2: number, y: number, seed: number, ink: Ink = 'petrol', width = 1.3): string {
  const { j } = dice(seed); return `<path d="M${n(x1)} ${n(y + j(0.5))}Q${n(x1 + (x2 - x1) * 0.4)} ${n(y + j(0.8))} ${n(x2)} ${n(y + j(0.5))}" stroke="${INK[ink]}" stroke-width="${width}" fill="none"/>`
}
/** Zeichnung mit eigener viewBox an eine Stelle setzen */
export const place = (code: string, x: number, y: number, w: number, h: number) => code.replace('<svg ', `<svg x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" `)

// ---------- Stift und Pinsel ----------
/**
 * Ein Strich aus mehreren Haaren. Wo der Druck stark ist, liegen sie breit nebeneinander, gegen Ende laufen sie auseinander und
 * verschieden weit aus: Der Strich wird trocken. Jedes Haar ist ein eigener Pfad, so lässt sich der Strich ohne Maske zeichnen (css: .zug).
 */
function hairs(line: (t: number) => Point, half: (t: number) => number, o: { seed: number; count: number; dry: number; steps: number }): string {
  const { r, j } = dice(o.seed); let out = ''
  for (let i = 0; i < o.count; i++) {
    const u = o.count > 1 ? -1 + (2 * i) / (o.count - 1) : 0, a = r() * 0.012 * (1 + Math.abs(u)), b = 1 - o.dry * (0.15 + r() * 0.85) * (i === o.count >> 1 ? 0.1 : 1), pts: Point[] = []
    for (let q = 0; q <= o.steps; q++) {
      const t = a + ((b - a) * q) / o.steps, p = line(t), v = line(t + 0.004), len = Math.hypot(v[0] - p[0], v[1] - p[1]) || 1, off = half(t) * u + j(0.16)
      pts.push([p[0] - ((v[1] - p[1]) / len) * off, p[1] + ((v[0] - p[0]) / len) * off])
    }
    let d = `M${n(pts[0]![0])} ${n(pts[0]![1])}`
    for (let q = 0; q < pts.length - 1; q++) { const p1 = pts[q]!, p2 = pts[q + 1]!, p0 = pts[q - 1] ?? p1, p3 = pts[q + 2] ?? p2; d += `C${n(p1[0] + (p2[0] - p0[0]) / 6)} ${n(p1[1] + (p2[1] - p0[1]) / 6)} ${n(p2[0] - (p3[0] - p1[0]) / 6)} ${n(p2[1] - (p3[1] - p1[1]) / 6)} ${n(p2[0])} ${n(p2[1])}` }
    out += `<path pathLength="1" d="${d}"/>`
  }
  return out
}
/** Rotstiftkringel um eine Fläche w x h: überschießt den Anfang, drückt in den Bögen auf und läuft trocken aus */
export function loop(w: number, h: number, seed: number): string {
  const { r, j } = dice(seed), start = -2.3 + j(0.55), turn = Math.PI * 2 + 0.5 + r() * 0.35, wob = [j(0.022), j(0.022), r() * 6], lean = j(0.05), q = 0.88
  const line = (t: number): Point => {
    const a = start + turn * t, c = Math.cos(a), s = Math.sin(a), k = 0.94 + 0.075 * t + wob[0]! * Math.sin(a * 2 + wob[2]!) + wob[1]! * Math.sin(a * 3) + Math.max(0, t - 0.9) * 0.7
    const x = Math.sign(c) * Math.abs(c) ** q * (w / 2) * k, y = Math.sign(s) * Math.abs(s) ** q * (h / 2) * k
    return [w / 2 + x - y * lean, h / 2 + y + x * lean * (h / w)]
  }
  // Abwärts drückt die Hand, aufwärts wird der Strich dünn
  const half = (t: number) => { const down = Math.cos(start + turn * t); return Math.min(1, 0.35 + t * 9) * (0.72 - down * 0.42) + Math.max(0, t - 0.84) * 5.5 }
  return hairs(line, half, { seed: seed + 40, count: 4, dry: 0.11, steps: 26 })
}
/** Pinselstrich von links nach rechts, Breite w, Strichstärke etwa `thick` */
export function stroke(w: number, seed: number, thick = 5): string {
  const { r, j } = dice(seed), bow = 1 + r() * 1.6, tilt = j(1.2)
  const line = (t: number): Point => [1 + (w - 2) * t, thick / 2 + Math.sin(t * 3.6 + 0.4) * bow * 0.6 - tilt * t]
  const half = (t: number) => (thick / 2) * (Math.min(1, 0.55 + t * 5) - 0.25 * t) + Math.max(0, t - 0.72) * 2.4
  return hairs(line, half, { seed: seed + 40, count: 6, dry: 0.24, steps: 12 })
}
/** Zählstriche: vier aufrecht, der fünfte quer. Höhe 20, Breite siehe `tallyWidth`. */
export function tallyMarks(count: number, seed: number): string {
  let out = ''
  for (let i = 0; i < count; i++) {
    const { j } = dice(seed * 9 + i), x = Math.floor(i / 5) * 36 + (i % 5) * 6.6 + 4, cross = i % 5 === 4, a: Point = cross ? [x - 30, 15.5 + j(1)] : [x + 1.4 + j(0.6), 1.5 + j(1)], b: Point = cross ? [x + 0.5, 4.5 + j(1)] : [x - 0.8 + j(0.6), 18.5 + j(1)], bow = j(0.8)
    out += hairs((t) => [a[0] + (b[0] - a[0]) * t + Math.sin(t * 3.14) * bow, a[1] + (b[1] - a[1]) * t], (t) => 1 - t * 0.62, { seed: seed + i, count: 3, dry: 0.07, steps: 4 })
  }
  return out
}
export const tallyWidth = (count: number) => Math.floor(count / 5) * 36 + (count % 5) * 6.6 + 3
