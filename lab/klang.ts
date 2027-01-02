// Labor: jeden Klang und jede Stimmung anhören. `window.klang` misst dieselben Klänge ohne Lautsprecher.
import { type Mood, type SoundName, createAudio } from '../src/audio/audio.ts'
import { type F, SR, copy, filter, loudness, peakOf, toDb } from '../src/audio/dsp.ts'
import { idFor, recipeFor } from '../src/audio/keys.ts'
import { type Cue, type Plan, bufferFor, renderCues, renderMusic } from '../src/audio/offline.ts'
import { PARTS } from '../src/audio/moments.ts'
import { NAMES } from '../src/audio/recipes.ts'
import { PLACES, type PlaceId } from '../src/stage/places.ts'

const audio = createAudio()
const $ = (id: string) => document.getElementById(id)!
/** Ort, der gerade zu hören ist und angezeigt wird, auch über die Adresse: ?ort=porto */
let place: PlaceId = PLACES.find((p) => p === new URLSearchParams(location.search).get('ort')) ?? 'caffe'
audio.setPlace(place)
const button = (label: string, tap: () => void) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { void audio.unlock(); tap() }; return b }

const GROUPS: [string, SoundName[]][] = [
  ['Karten', ['cardSlide', 'cardFlick', 'cardLand', 'cardLift', 'shuffle', 'deal']],
  ['Farben', ['coin', 'coinShower', 'blade', 'wood', 'cupRattle']],
  ['Bildkarten', ['royal']],
  ['Nehmen', ['sum', 'whoosh', 'heartbeat']],
  ['Settebello', ['settebelloRisk', 'settebelloMelt', 'settebelloHit']],
  ['Scopa', ['scopaCharge', 'scopaHit', 'cardStorm', 'letterSlam', 'eruption']],
  ['Musik der großen Momente', [...PARTS]],
  ['Auszählen und Schluss', ['countTick', 'countWin', 'scaleTip', 'drumroll', 'stamp', 'loseCadence']],
  ['Oberfläche', ['uiTap', 'uiOpen']],
]
for (const [title, names] of GROUPS) {
  const h = document.createElement('h2'), row = document.createElement('div')
  h.textContent = title; row.className = 'row'
  for (const n of names) row.append(button(n, () => { audio.play(n); void show(n) }))
  $('sounds').append(h, row)
}
for (const p of PLACES) {
  const b = button({ caffe: 'Café', porto: 'Hafen von Palermo' }[p], () => { place = p; audio.setPlace(p); mark() }), mark = () => { for (const c of $('places').children) c.setAttribute('aria-pressed', String(c === b)) }
  $('places').append(b); if (p === place) mark()
}
const MOODS: Mood[] = ['aus', 'menue', 'tisch', 'spannung', 'finale']
for (const m of MOODS) {
  const b = button(m, () => { audio.music(m); for (const c of $('moods').children) c.setAttribute('aria-pressed', String(c === b)) })
  $('moods').append(b)
}
for (const id of ['fx', 'music'] as const) $(id).oninput = (e) => audio.setVolume({ [id]: Number((e.target as HTMLInputElement).value) })
// Abläufe mit den Zeitpunkten, die die Szenen im Spiel wirklich benutzen
$('scenes').append(
  button('Karte ablegen', () => { audio.play('cardFlick'); audio.play('cardLand', { delay: 0.38 }) }),
  button('Nehmen', () => { audio.play('cardLand', { gain: 1.1, rate: 0.85 }); [1, 1.09, 1.18, 1.5].forEach((rate, n) => audio.play('sum', { gain: n === 3 ? 0.8 : 0.45, rate, delay: 0.32 + n * 0.117 })); audio.play('whoosh', { gain: 0.5, delay: 1.05 }); audio.play('cardLand', { gain: 0.95, rate: 0.86, delay: 1.45 }) }),
  button('Settebello ganz', () => { audio.play('cardLand', { gain: 1.2, rate: 0.85 }); audio.play('settebelloMelt'); [0, 2, 4, 7, 9, 11, 12].forEach((n, k) => audio.play('coin', { gain: 0.62 + k * 0.05, rate: 0.84 * 2 ** (n / 12), delay: 0.88 + k * 0.1 })); audio.play('settebelloHit', { delay: 2.27 }); audio.play('coinShower', { gain: 0.7, delay: 2.59 }) }),
  button('Scopa ganz', () => { audio.play('scopaOpen'); audio.play('scopaCharge', { rate: 1.5 / 1.1, delay: 0.05, gain: 0.9 }); audio.play('heartbeat', { gain: 0.9, delay: 0.34 }); audio.play('heartbeat', { gain: 1.1, rate: 1.05, delay: 0.8 }); audio.play('scopaHit', { delay: 1.15 }); audio.play('scopaTheme', { delay: 1.15 }); audio.play('cardStorm', { delay: 1.28 }); audio.play('eruption', { delay: 1.44 }); [0, 1, 2, 3, 4].forEach((i) => audio.play('letterSlam', { gain: i === 4 ? 1.15 : 0.8, rate: i === 4 ? 0.8 : 0.92 + i * 0.05, delay: 2.21 + i * 0.27 })); audio.play('scopaClose', { delay: 3.29 }); audio.play('stamp', { gain: 0.8, delay: 5.37 }) }),
  button('Aufwärts zählen', () => { [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26].forEach((n, k) => audio.play('countTick', { rate: 2 ** (n / 12), delay: k * 0.09 })); audio.play('countWin', { delay: 1.15 }) }),
  button('Geben', () => { audio.play('shuffle'); for (let n = 0; n < 10; n++) audio.play('deal', { delay: 1.7 + n * 0.1, pan: n % 2 ? 0.3 : -0.3 }) }),
)

// ---------- Ansehen und Messen ----------
/** Der Begrenzer braucht am Anfang einen Moment, bis er eingeschwungen ist (im Spiel läuft er längst) */
const SETTLE = 0.6
const channels = (b: AudioBuffer, skip = SETTLE): F[] => [0, 1].map((c) => b.getChannelData(c).slice(Math.round(skip * SR)))
const LENGTH: Partial<Record<SoundName, number>> = { scopaHit: 6, settebelloHit: 6.5, eruption: 6.5, winTheme: 7.2, loseCadence: 5.5 }
const single = (name: SoundName, variant = 0, at: PlaceId = place) => renderCues([{ name, variant, place: at, at: SETTLE + 0.02 }], SETTLE + (LENGTH[name] ?? 4.5))

export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const a = re[i]!, c = im[i]!; re[i] = re[j]!; im[i] = im[j]!; re[j] = a; im[j] = c } }
  for (let l = 2; l <= n; l <<= 1) for (let k = 0; k < l / 2; k++) {
    const c = Math.cos((-2 * Math.PI * k) / l), s = Math.sin((-2 * Math.PI * k) / l)
    for (let i = k; i < n; i += l) { const j = i + l / 2, x = re[j]! * c - im[j]! * s, y = re[j]! * s + im[j]! * c; re[j] = re[i]! - x; im[j] = im[i]! - y; re[i]! += x; im[i]! += y }
  }
}
function spectrum(x: F, at: number, N = 2048): Float64Array {
  const re = new Float64Array(N), im = new Float64Array(N), out = new Float64Array(N / 2)
  for (let i = 0; i < N; i++) re[i] = (x[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))
  fft(re, im)
  for (let i = 0; i < N / 2; i++) out[i] = re[i]! ** 2 + im[i]! ** 2
  return out
}
function figures(ch: F[]) {
  const n = ch[0]!.length, peak = peakOf(...ch), quiet = peak * 0.001
  let first = 0, last = n - 1, sum = 0, bad = 0
  while (first < n && ch.every((c) => Math.abs(c[first]!) < quiet)) first++
  while (last > first && ch.every((c) => Math.abs(c[last]!) < quiet)) last--
  for (const c of ch) for (let i = 0; i < n; i++) { const v = c[i]!; if (!Number.isFinite(v)) bad++; sum += v * v }
  let up = 0, down = 0
  const x = ch[0]!.map((v, i) => v + ch[1]![i]!) as F
  for (let at = first; at < last; at += 1024) spectrum(x, at).forEach((p, i) => { up += p * ((i * SR) / 2048); down += p })
  // Sprung am Rand: größter Schritt in der ersten bzw. letzten Millisekunde, gemessen an der Spitze
  const jump = (from: number) => { let j = 0; for (const c of ch) for (let i = Math.max(1, from); i < Math.min(n, from + 48); i++) j = Math.max(j, Math.abs(c[i]! - c[i - 1]!)); return j / peak }
  return {
    peakDb: +toDb(peak).toFixed(1), rmsDb: +(10 * Math.log10(sum / Math.max(1, last - first) / 2 + 1e-12)).toFixed(1), loud: +loudness(ch).toFixed(1),
    phone: +loudness(ch.map((c) => filter(copy(c), 'hp', 300))).toFixed(1), seconds: +((last - first) / SR).toFixed(2), centroid: Math.round(up / Math.max(down, 1e-12)),
    endJump: +jump(last - 24).toFixed(4), bad,
  }
}
const COLORS = [[8, 6, 20], [60, 16, 90], [160, 40, 80], [235, 110, 40], [252, 210, 90], [255, 255, 235]]
function draw(canvas: HTMLCanvasElement, ch: F[], label = '') {
  const g = canvas.getContext('2d')!, W = canvas.width, wave = 46, H = canvas.height - wave, x = ch[0]!.map((v, i) => (v + ch[1]![i]!) / 2) as F
  const img = g.createImageData(W, H), cols = Array.from({ length: W }, (_, c) => spectrum(x, Math.round((c * x.length) / W) - 512)), top = Math.max(...cols.map((c) => c.reduce((a, b) => Math.max(a, b), 1e-12)))
  for (let c = 0; c < W; c++) for (let y = 0; y < H; y++) {
    const f = 40 * 450 ** (1 - y / H), b = (f / SR) * 2048, i = Math.floor(b), p = cols[c]![i]! * (1 - b + i) + (cols[c]![i + 1] ?? 0) * (b - i)
    const v = Math.min(0.9999, Math.max(0, 1 + (10 * Math.log10(p / top + 1e-12)) / 72)) * 5, k = Math.floor(v)
    for (let q = 0; q < 3; q++) img.data[(y * W + c) * 4 + q] = COLORS[k]![q]! + (COLORS[k + 1]![q]! - COLORS[k]![q]!) * (v - k)
    img.data[(y * W + c) * 4 + 3] = 255
  }
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H + wave); g.putImageData(img, 0, 0)
  g.fillStyle = '#7cf'
  for (let c = 0; c < W; c++) { let m = 0; for (let i = Math.floor((c * x.length) / W); i < ((c + 1) * x.length) / W; i += 2) m = Math.max(m, Math.abs(x[i] ?? 0)); g.fillRect(c, H + wave / 2 - (m * wave) / 2, 1, Math.max(1, m * wave)) }
  g.fillStyle = '#fff'; g.font = '13px sans-serif'; g.fillText(`${label}  ${(x.length / SR).toFixed(1)} s`, 44, 14)
  for (const f of [100, 1000, 10000]) g.fillText(String(f), 2, H * (1 - Math.log(f / 40) / Math.log(450)))
}
async function show(name: SoundName) {
  const ch = channels(await single(name)), k = figures(ch)
  draw($('view') as HTMLCanvasElement, ch, name)
  $('info').textContent = `${idFor(name, place)}: Lautheit ${k.loud} dB, Spitze ${k.peakDb} dB, ${k.seconds} s, Schwerpunkt ${k.centroid} Hz`
}

const klang = {
  NAMES: [...NAMES, ...PARTS], audio,
  variants: (n: SoundName, p: PlaceId = place) => recipeFor(n, p).variants ?? 1,
  level: (n: SoundName, p: PlaceId = place) => recipeFor(n, p).level,
  measure: async (n: SoundName, v = 0, p: PlaceId = place) => figures(channels(await single(n, v, p))),
  measureCues: async (cues: Cue[], sec: number, mood: Mood = 'aus') => figures(channels(await renderCues(cues.map((c) => ({ ...c, at: (c.at ?? 0) + SETTLE })), sec + SETTLE, mood))),
  /** Ränder des Rohklangs: erster und letzter Wert, größter Schritt in den ersten 0,2 ms gegen den größten überhaupt */
  edges(n: SoundName, v = 0, p: PlaceId = place) {
    const b = bufferFor(`${idFor(n, p)}#${v}`), out = { first: 0, last: 0, open: 0, whole: 0 }
    for (let c = 0; c < b.numberOfChannels; c++) {
      const x = b.getChannelData(c), p = Math.max(0.001, peakOf(x))
      out.first = Math.max(out.first, Math.abs(x[0]!) / p); out.last = Math.max(out.last, Math.abs(x[x.length - 1]!) / p)
      for (let i = 1; i < x.length; i++) { const d = Math.abs(x[i]! - x[i - 1]!) / p; if (i < 10) out.open = Math.max(out.open, d); out.whole = Math.max(out.whole, d) }
    }
    return out
  },
  raw: (plan: Plan, sec: number) => renderMusic(plan, sec),
  /** Musik messen: Gesamtwerte und Lautheit je Sekunde. Ein Schritt im Plan ist [Zeit, Stimmung, Ort] */
  async measureMusic(plan: Plan, sec: number) {
    const ch = channels(await renderMusic(plan, sec), 0), line: number[] = []
    for (let s = 0; s + 1 <= sec; s++) line.push(Math.round(loudness(ch.map((c) => c.slice(s * SR, (s + 1) * SR)) as F[], 0.99)))
    return { ...figures(ch), line }
  },
  /** Spektrogramm in die Seite zeichnen (für Bildschirmfotos) */
  async picture(what: SoundName | { cues: Cue[]; sec: number } | { plan: Plan; sec: number }, w = 800, h = 280) {
    const buffer = typeof what === 'string' ? await single(what) : 'cues' in what ? await renderCues(what.cues.map((c) => ({ ...c, at: (c.at ?? 0) + SETTLE })), what.sec + SETTLE) : await renderMusic(what.plan, what.sec)
    const c = document.createElement('canvas')
    c.width = w; c.height = h; draw(c, channels(buffer), typeof what === 'string' ? what : 'cues' in what ? 'Ablauf' : what.plan.map((p) => p.join(' ')).join(', '))
    return c.toDataURL('image/png')
  },
}
export type Klang = typeof klang
Object.assign(window, { klang })
