// Musik der großen Momente, „Duello": zwölf Uhr mittags auf der Piazza, mit Kirchenglocke, Marranzano, Galopp, twangiger Gitarre, Solotrompete, Chor und einem, der pfeift.
import { clamp } from '../../core/util.ts'
import { type F, type Rand, SR, Tape, between, copy, drive, filter, glide, hz, line, modes, noise, pluck, saw, shape, silence, strike, unit } from '../dsp.ts'
import { bell, drum, gust, jingles, mandolin, marranzano, skin, slap, voice } from '../instruments.ts'
import type { MomentScore } from '../moments.ts'
import { SCOPA, SEVEN, WIN } from './times.ts'

/*
 * Alles kommt aus einem Gedanken: d, hinunter zur Quinte a, mit einem Sprung zur Terz hinauf, e, g, und weiter zum hohen a.
 * Scopa: der Gedanke in Moll über Dm B C. Dann je Buchstabe ein einzelner Schlag der Kadenz Dm C B A, oben a g f e, dazwischen Luft. Mit dem letzten geht alles nach D-Dur auf: drei Trompeten, Pfiff und zum ersten Mal der Chor. Danach pfeift einer den Gedanken in Dur nach Hause.
 * Sieg: der Gedanke in Moll und eine Quarte höher über Gm, mit dem Schlag in Dur. Goldene 7: auf dem Glockenspiel einer Taschenuhr. Nach dem Schlag klettern Gitarre und Uhr mit den Münzen hinauf, und wo es aufblüht, singt eine Frau allein darüber.
 */

// ---------- Zeiten ----------
/** Sekunde zu einer Zählzeit, auch zwischen den Pulsen. So folgt die Musik genau den Zeiten des Bildes */
type When = (pulse: number) => number
const grid = (...p: readonly number[]): When => (b) => { const i = Math.min(p.length - 2, Math.max(0, Math.floor(b))); return p[i]! + (p[i + 1]! - p[i]!) * (b - i) }
const even = (n: number, sec: number) => grid(...Array.from({ length: n + 1 }, (_, i) => (i * sec) / n))

// ---------- Schreibweise ----------
const STEPS: Record<string, number> = { c: 12, cis: 13, d: 14, e: 16, f: 17, fis: 18, g: 19, a: 21, b: 22, h: 23 }
/** 'd5' ist d'', 'b4' das b darunter */
const tone = (s: string) => STEPS[s.slice(0, -1)]! + 12 * Number(s.slice(-1))
const chord = (s: string) => s.split(' ').map(tone)
/** Ein Ton: Beginn in Sekunden, Höhe, Dauer in Sekunden */
type Sung = readonly [at: number, midi: number, sec: number]
/** Liest „Ton Achtel Ton Achtel ...", ein Strich ist eine Pause. Zwei Achtel sind ein Puls */
function tune(text: string, when: When, from = 0, shift = 0): Sung[] {
  const w = text.split(' '), out: Sung[] = []
  for (let i = 0, at = from; i < w.length; i += 2) { const end = at + Number(w[i + 1]) / 2; if (w[i] !== '-') out.push([when(at), tone(w[i]!) + shift, when(end) - when(at)]); at = end }
  return out
}
/** Liest ein Schlagmuster: je Puls vier Zeichen, die Ziffer ist die Stärke */
const beat = (text: string, when: When, hit: (at: number, v: number) => void) => [...text.replace(/ /g, '')].forEach((c, i) => { if (c !== '.') hit(when(i / 4), Number(c) / 9) })

// ---------- Instrumente ----------
/** Ränder glätten: kurzer Ansatz, langes Ausblenden */
function ease(x: F, attack: number): F {
  const n = Math.floor(x.length * 0.4), a = Math.round(attack * SR)
  for (let i = 0; i < a; i++) x[i]! *= i / a
  for (let i = 0; i < n; i++) x[x.length - 1 - i]! *= 0.5 - 0.5 * Math.cos((Math.PI * i) / n)
  return x
}
/** Kirchenglocke: Unterton, Prime, Terz, Quinte und die Oktave, die man als Ton hört. Eine echte hat die kleine Terz; über Durakkorden nimmt man eine Durglocke. `ring`: Die große hängt lange in der Luft, die kleinen zu den Buchstaben machen dem nächsten Akkord Platz */
function church(midi: number, sec: number, r: Rand, major = false, ring = 1): F {
  const f = hz(midi), x = silence(sec)
  for (const [q, a, t] of [[0.5, 0.42, 1], [1, 0.62, 0.66], [major ? 1.26 : 1.189, 0.55, 0.55], [1.498, 0.26, 0.4], [2, 1, 0.55], [3, 0.5, 0.36], [4.02, 0.34, 0.25], [5.35, 0.22, 0.15], [6.8, 0.15, 0.1]] as const) modes(x, [[f * q, a * 0.62, 4.2 * t * ring], [f * q + between(r, 0.5, 1.1), a * 0.38, 3.6 * t * ring]])
  // Der Klöppel
  modes(x, [[2310, 0.2, 0.06], [3170, 0.16, 0.045], [4480, 0.1, 0.03]])
  return unit(ease(x, 0.0012))
}
/** Twangige E-Gitarre: dicht am Steg angerissene Saite, Tonabnehmer, kleiner Röhrenverstärker. `ring` kurz = mit dem Handballen gedämpft */
function twang(midi: number, sec: number, r: Rand, ring = 1): F {
  const f = hz(midi), x = pluck(f, sec, r, { t60: 3.2 * ring * (147 / f) ** 0.35, high: 0.55 * ring, pick: 0.00022, pos: between(r, 0.075, 0.095), grit: 0.16 })
  filter(x, 'hp', 75); filter(x, 'bell', clamp(f, 150, 600), 0.6, 7); filter(x, 'bell', 2000, 0.9, 4); filter(x, 'lp', 5200, 0.8)
  return unit(ease(drive(unit(x), 1.7), 0.0006))
}
/** Gitarrenspur mit Tremolo, Vibratohebel (sieben Cent) und Federhall in den Klang legen. Jeder Umlauf durch die Feder zieht die Höhen weiter auseinander, daher das „Plitsch"; gerechnet wird mit halber Abtastrate */
function amp(t: Tape, g: Tape, tremolo = 0.3, wet = 0.5) {
  const L = copy(g.l), R = copy(g.r)
  for (let i = 14; i < L.length; i++) { const s = i / SR, p = i - 7 + 6 * Math.cos(31 * s), k = Math.floor(p), q = p - k, v = 1 - tremolo * (0.5 - 0.5 * Math.cos(45.9 * s)); g.l[i] = (L[k]! + (L[k + 1]! - L[k]!) * q) * v; g.r[i] = (R[k]! + (R[k + 1]! - R[k]!) * q) * v }
  const n = g.l.length >> 1, y = new Float32Array(n), A = 0.58
  for (let i = 0; i < n; i++) y[i] = (g.l[2 * i]! + g.r[2 * i]! + g.l[2 * i + 1]! + g.r[2 * i + 1]!) / 4
  filter(y, 'hp', 420); filter(y, 'lp', 8200)
  for (let turn = 1; turn <= 3; turn++) {
    // Achtzehn Allpässe über je drei Werte: Gegen 4 kHz kommt der Ton am spätesten an
    for (let k = 0; k < 18; k++) for (let i = 0, a0 = 0, a1 = 0, a2 = 0, b0 = 0, b1 = 0, b2 = 0; i < n; i++) { const v = y[i]!, w = A * v + a2 - A * b2; a2 = a1; a1 = a0; a0 = v; b2 = b1; b1 = b0; b0 = w; y[i] = w }
    for (const [out, late, side] of [[t.l, 0.031, 1], [t.r, 0.0355, turn % 2 ? 1 : -1]] as const) {
      const from = Math.round(late * turn * SR), v = wet * 0.62 ** turn * side
      for (let i = 0, at = from; i < n - 1 && at + 1 < out.length; i++, at += 2) { out[at]! += y[i]! * v; out[at + 1]! += (y[i]! + y[i + 1]!) * 0.5 * v }
    }
  }
  t.add(g.l, 0, Math.SQRT2, -1).add(g.r, 0, Math.SQRT2, 1)
}
/** Wanderklampfe: ein Schlag über die Saiten */
function strum(midis: readonly number[], sec: number, r: Rand, o: { up?: boolean; ring?: number; gap?: number } = {}): F {
  const { up = false, ring = 1, gap = 0.006 } = o, x = new Tape(sec), list = up ? [...midis].reverse().slice(0, 4) : midis
  list.forEach((m, i) => x.add(pluck(hz(m), sec - i * gap, r, { t60: 1.5 * ring, high: 0.34 * ring, pick: 0.0005, pos: 0.19, grit: 0.3 }), i * gap * between(r, 0.8, 1.2), up ? 0.8 : 1, -1))
  filter(x.l, 'hp', 110); filter(x.l, 'bell', 240, 1.2, 2); filter(x.l, 'bell', 2600, 0.8, 4)
  return unit(ease(x.l, 0.0005))
}
/** Bewegte Verläufe stehen alle 32 Werte in einer Liste */
const CTL = 32, steps = (c: Float32Array) => (s: number) => c[Math.min(c.length - 1, Math.round(s * SR) >> 5)]!
/** Vorlauf der gesungenen Stimmen: So früh holt der Spieler Luft */
const BREATH = 0.06
/** Kein Mensch hält einen Ton ganz still: wandert langsam zwischen -1 und 1 */
function waver(r: Rand) { let v = 0, aim = 0; return (i: number) => { if (i % 60 === 0) aim = between(r, -1, 1); return (v += (aim - v) * 0.03) } }
/** Solotrompete: eine durchgehende Stimme. Jeder Ton wird mit der Zunge angestoßen und rutscht von unten hinein, die Obertöne kommen mit dem Druck nach, das Beben erst, wenn der Ton steht. Der Trichter hebt die Lage um 1,4 kHz, darüber fällt der Klang schnell ab. Ganz kurze Töne sind Verzierung und leiser. Die Zeiten zählen ab dem Vorlauf */
function trumpet(notes: readonly Sung[], r: Rand, o: { swell?: number; off?: number } = {}): F {
  const { swell = 0.25, off = 0 } = o, last = notes.at(-1)!, sec = last[0] + last[2] + 0.16, n = Math.ceil((sec * SR) / CTL) + 1, pitch = new Float32Array(n), env = new Float32Array(n), cut = new Float32Array(n), lip = waver(r), speed = between(r, 5.3, 5.7)
  for (let i = 0, k = -1, v = 0, ph = r() * 6; i < n; i++) {
    const s = (i * CTL) / SR, loose = lip(i)
    while (k + 1 < notes.length && s >= notes[k + 1]![0] - 0.002) k++
    if (k < 0) { pitch[i] = hz(notes[0]![1]); cut[i] = 900; continue }
    const [at, m, dur] = notes[k]!, next = notes[k + 1], u = Math.max(0, s - at), left = at + dur - s, tied = !!next && next[0] < at + dur + 0.01
    ph += (6.283 * speed * (1 + 0.14 * loose) * CTL) / SR
    const vib = Math.sin(ph) * clamp((u - 0.16) / 0.35)
    pitch[i] = hz(m + off - 0.5 * Math.exp(-u / 0.016) + 0.07 * Math.exp(-(((u - 0.05) / 0.02) ** 2)) + 0.24 * vib + 0.07 * loose)
    const body = (0.78 + 0.3 * Math.exp(-u / 0.06) + swell * clamp((u - 0.12) / 0.7) + 0.08 * vib + 0.09 * loose) * (dur < 0.09 ? 0.72 : 1), want = left > (tied ? 0.016 : 0.05) ? body : tied ? 0.3 * body : 0
    // Ansatz in wenigen Millisekunden, Absatz weicher
    v += (want - v) * (want > v ? 0.07 : tied ? 0.1 : 0.022)
    env[i] = v
    cut[i] = Math.min(6500, 450 + hz(m) * 1.8 + 2300 * v ** 1.7 * (1 - 0.55 * Math.exp(-u / 0.022)))
  }
  const x = saw(sec, steps(pitch), r()), air = unit(filter(noise(sec, r), 'bp', 2700, 0.6))
  for (let i = 0; i < x.length; i++) x[i]! += air[i]! * 0.07
  filter(x, 'lp', steps(cut), 0.8); filter(x, 'hp', 470); filter(x, 'bell', 1450, 0.75, 7)
  for (const [at] of notes) { const spit = shape(filter(noise(0.03, r), 'bp', 1900, 0.8), strike(0.004, 0.022)), from = Math.round((at - 0.004) * SR); for (let i = Math.max(0, -from); i < spit.length; i++) x[from + i]! += spit[i]! * 0.35 }
  return unit(shape(x, steps(env)))
}
/** Gepfiffen: ein Ton aus Atem. Der erste wird von unten angeschliffen, die übrigen sind kurz gebunden, das Beben kommt spät und nie ganz regelmäßig, und man hört immer etwas Luft. `lazy`: So weit sackt der letzte am Ende durch */
function whistle(notes: readonly Sung[], r: Rand, o: { lazy?: number } = {}): F {
  const { lazy = 0 } = o, last = notes.at(-1)!, sec = last[0] + last[2] + 0.14, n = Math.ceil((sec * SR) / CTL) + 1, pitch = new Float32Array(n), env = new Float32Array(n), air = new Float32Array(n), lip = waver(r)
  for (let i = 0, k = -1, v = 0, a = 0, ph = r() * 6; i < n; i++) {
    const s = (i * CTL) / SR, drift = lip(i)
    while (k + 1 < notes.length && s >= notes[k + 1]![0] - 0.012) k++
    if (k < 0) { a += ((notes[0]![0] - s < 0.045 ? 0.7 : 0) - a) * 0.05; air[i] = a; pitch[i] = hz(notes[0]![1] - 2.5); continue }
    const [at, m, dur] = notes[k]!, was = notes[k - 1], next = notes[k + 1], u = Math.max(0, s - at), left = at + dur - s, tied = !!was && was[0] + was[2] > at - 0.02
    const grown = clamp((u - 0.11) / 0.22), from = tied ? clamp(was[1] - m, -3.5, 3.5) * Math.exp(-u / 0.011) : -2.4 * Math.exp(-u / 0.026)
    const sag = next ? 0 : lazy * clamp(1 - left / 0.16) ** 2
    ph += (6.283 * (5.7 + 0.9 * drift) * CTL) / SR
    pitch[i] = hz(m + from - sag + 0.06 * drift + 0.26 * grown * Math.sin(ph))
    const body = (0.84 + 0.16 * Math.min(1, u / 0.15) + 0.09 * grown * Math.sin(ph + 0.8) + 0.07 * drift) * (tied && u < 0.02 ? 0.55 : 1), want = left > 0.03 ? body : next && next[0] < at + dur + 0.02 ? 0.3 * body : 0
    v += (want - v) * (want > v ? 0.05 : 0.035); env[i] = v
    a += ((left < -0.02 ? 0 : 0.55 + 0.45 * Math.exp(-u / 0.04)) - a) * 0.05; air[i] = a
  }
  const x = silence(sec), f = steps(pitch), lips = unit(filter(filter(noise(sec, r), 'bp', f, 7), 'bp', f, 3)), hiss = unit(filter(filter(noise(sec, r), 'bp', 2600, 0.6), 'hp', 1300))
  for (let i = 0, p = 0; i < x.length; i++) { const c = Math.min(n - 1, i >> 5); x[i] = env[c]! * (Math.sin(p) + 0.035 * Math.sin(2 * p)) + air[c]! * (0.2 * lips[i]! + 0.05 * hiss[i]!); p += (6.2832 * pitch[c]!) / SR }
  return unit(x)
}
/** Setzt eine Stimme mit ihrem Vorlauf auf die Spur */
function sing(t: Tape, voice: (notes: Sung[]) => F, notes: readonly Sung[], peak: number, pan: number) {
  const from = notes[0]![0] - BREATH
  t.lay(voice(notes.map(([at, m, d]) => [at - from, m, d])), from, peak, pan)
}
/** Die Solisten stehen draußen auf der Piazza: Erst antwortet die eine Hauswand, dann die andere, dunkler und im Takt. `late` ist ein Achtel */
function piazza(t: Tape, s: Tape, late: number, v = 0.2) {
  const wall = silence(s.l.length / SR)
  for (let i = 0; i < wall.length; i++) wall[i] = s.l[i]! + s.r[i]!
  filter(filter(wall, 'lp', 2400, 0.6), 'hp', 420)
  t.add(s.l, 0, 1, -1).add(s.r, 0, 1, 1).add(wall, late, v, 0.75).add(wall, 2 * late, v * 0.6, -0.75)
}
/** Chor auf „a": je Ton zwei Sänger, die ein wenig von unten hineinrutschen. Der zweite ist der erste noch einmal, sieben Cent höher und etwas später, das spart die halbe Rechenzeit */
function choir(t: Tape, r: Rand, notes: string, at: number, sec: number, peak: number) {
  const env = line([0, 0], [0.028, 1], [0.16, 0.74], [Math.max(0.17, sec * 0.7), 0.7], [sec, 0])
  chord(notes).forEach((m, i) => {
    const f = hz(m - 0.035), a = voice(sec, r, (s) => f * (1 - 0.035 * Math.exp(-s / 0.03)), [Math.max(760, f), Math.max(1180, f * 2), 2700], env), b = silence(sec), pan = (i % 2 ? 1 : -1) * (0.25 + i * 0.14)
    for (let n = 0; n * 1.004 < a.length - 1; n++) { const p = n * 1.004, k = Math.floor(p); b[n] = a[k]! + (a[k + 1]! - a[k]!) * (p - k) }
    t.lay(a, at, peak, pan).lay(b, at + between(r, 0.006, 0.014), peak * 0.9, -pan)
  })
}
/** Eine Frauenstimme allein, auf „a": zieht jeden Ton in den nächsten hinüber */
function soprano(notes: readonly Sung[], r: Rand): F {
  const last = notes.at(-1)!, sec = last[0] + last[2], way = glide([0, hz(notes[0]![1] - 2)], ...notes.flatMap(([at, m], i): [number, number][] => [[at + (i ? 0.05 : 0.07), hz(m)], [notes[i + 1]?.[0] ?? sec, hz(m)]]))
  return voice(sec, r, way, [way, (s) => way(s) * 2, 3100], line([0, 0], [0.05, 0.9], [last[0] + 0.1, 1], [sec * 0.6, 0.8], [sec, 0]))
}
/** Peitsche: ein Überschallknall und gleich der zweite, dann antworten die Hauswände der Piazza */
function whip(r: Rand): F {
  const x = silence(0.55), crack = shape(filter(noise(0.16, r), 'hp', 900), strike(0.0002, 0.05)), body = shape(filter(noise(0.16, r), 'bp', 620, 0.7), strike(0.0004, 0.06)), wall = shape(filter(copy(crack), 'lp', 2300), strike(0.002, 0.09))
  for (const [y, at, v] of [[crack, 0, 1], [crack, 0.0085, 0.7], [body, 0, 0.9], [wall, 0.094, 0.4], [wall, 0.171, 0.26], [wall, 0.262, 0.12]] as const) { const from = Math.round(at * SR); for (let i = 0; i < y.length; i++) x[from + i]! += y[i]! * v }
  return unit(x)
}
/** Holzblock: hohl und trocken */
function block(r: Rand, f: number): F {
  const k = between(r, 0.985, 1.015), x = silence(0.13), click = shape(filter(noise(0.01, r), 'bp', f * 3, 0.7), strike(0.0002, 0.006))
  modes(x, [[f * k, 1, 0.075], [f * 1.52 * k, 0.45, 0.05], [f * 2.71 * k, 0.5, 0.032], [f * 4.3 * k, 0.22, 0.016]])
  for (let i = 0; i < click.length; i++) x[i]! += click[i]! * 0.5
  return unit(ease(x, 0.0004))
}
/** Der Huf: starke Schläge auf dem tiefen Block, leichte auf dem hohen */
function hooves(t: Tape, r: Rand, peak: number, pan = 0.25) {
  const lo = [block(r, 610), block(r, 590)], hi = [block(r, 870), block(r, 905)]
  let i = 0
  return (at: number, v: number) => { const big = v > 0.7; t.lay((big ? lo : hi)[i++ % 2]!, at, peak * v * between(r, 0.88, 1), big ? pan - 0.12 : pan + 0.12) }
}
/** Marranzano im Ostinato: ein offener Schlag mit federndem Mund, dazwischen zwei leichte. Er kann nur d, deshalb schweigt er über C und A; nur im Auftakt der Scopa bleibt er darunter liegen */
function jaws(t: Tape, r: Rand, peak: number | ((at: number) => number)) {
  const open = marranzano(0.6, r, glide([0, 820], [0.07, 1900], [0.22, 760]), { t60: 0.9, body: 0.5 }), shut = [glide([0, 1500], [0.12, 800]), glide([0, 700], [0.1, 1300])].map((m) => marranzano(0.36, r, m, { t60: 0.5, body: 0.35 }))
  let i = 0
  return (at: number, v: number) => { const big = v > 0.7; t.lay(big ? open : shut[i++ % 2]!, at, v * (typeof peak === 'number' ? peak : peak(at)), big ? -0.08 : 0.1) }
}
/** Taschenuhr: Anker und Rad */
function tick(r: Rand, f: number): F {
  const x = silence(0.06)
  modes(x, [[f, 0.7, 0.018], [f * 1.63, 1, 0.012], [f * 2.3, 0.6, 0.008]]); modes(x, [[f * 0.5, 0.5, 0.03], [f * 1.2, 0.5, 0.012]], between(r, 0.006, 0.008), 0.6)
  return unit(ease(x, 0.0002))
}

/** Glockenspiel der Taschenuhr */
const box = (t: Tape, r: Rand, at: number, m: number, ring: number, v: number, pan: number) => t.lay(bell(m, ring, r, 0.7), at, v, pan).lay(pluck(hz(m), 0.5, r, { t60: 0.5, high: 0.3, pick: 0.0002, pos: 0.3, grit: 0.1 }), at, v * 0.35, pan)

// ---------- Begleitung ----------
/** Griffe der Klampfe */
const GRIPS: Record<string, readonly number[]> = { Dm: chord('d3 a3 d4 f4'), D: chord('d3 a3 d4 fis4'), C: chord('c3 e3 g3 c4 e4'), B: chord('b2 f3 b3 d4 f4'), A: chord('a2 e3 a3 cis4 e4'), Gm: chord('g2 d3 g3 b3 d4 g4'), G: chord('g2 d3 g3 h3 d4 g4') }
/** Der Galopp: Klampfe auf jedem Puls lang, dann kurz, kurz, darunter der Bass der E-Gitarre in zwei Oktaven. `bars`: Griff, Bass, Pulse. `short`: wie stark die kurzen Schläge bei diesem Puls sind. `tail`: so lange klingt der Bass in den nächsten Griff hinein */
function ride(t: Tape, g: Tape, r: Rand, when: When, bars: string, o: { vel?: (at: number) => number; tail?: number; short: (pulse: number) => readonly [number, number] }) {
  const { vel = () => 1, tail = 0.25, short } = o, w = bars.split(' '), made = new Map<string, readonly [F, F]>(), bass = new Map<string, F>()
  for (let i = 0, p = 0; i < w.length; i += 3) {
    const grip = GRIPS[w[i]!]!, low = tone(w[i + 1]!), to = p + Number(w[i + 2])
    if (!made.has(w[i]!)) made.set(w[i]!, [strum(grip, 0.6, r), strum(grip, 0.3, r, { up: true, ring: 0.5 })])
    const [down, up] = made.get(w[i]!)!, at = when(p)
    for (const m of [low, low + 12]) { const key = `${m} ${w[i + 2]}`; if (!bass.has(key)) bass.set(key, twang(m, Math.min(0.9, when(to) - at + tail), r)); g.lay(bass.get(key)!, at, 0.4 * vel(at) * between(r, 0.92, 1), -0.2) }
    for (let q = p; q < to; q++) { const s = when(q), [a, b] = short(q); t.lay(down, s, (q === p ? 0.66 : 0.5) * vel(s) * between(r, 0.92, 1), 0.45); if (a) t.lay(up, when(q + 0.5), a * vel(s), 0.45); if (b) t.lay(up, when(q + 0.75), b * vel(s), 0.45) }
    p = to
  }
}
/** Voller Griff auf der E-Gitarre, Saite für Saite */
const rake = (g: Tape, r: Rand, notes: string, at: number, sec: number, peak: number, o: { gap?: number; ring?: number } = {}) => chord(notes).forEach((m, i) => g.lay(twang(m, sec, r, o.ring), at + i * (o.gap ?? 0.008), m < 51 ? peak * 1.4 : peak, -0.3 + i * 0.07))

export const duello: MomentScore = {
  beside: { scopaCharge: 0, heartbeat: 0.4, eruption: 0.32, cardStorm: 0.5, scopaHit: 0.7, letterSlam: 0.65, stamp: 0.75, cardLand: 0.8, settebelloMelt: 0.2, settebelloHit: 0.75 },
  parts: {
    scopaOpen: {
      level: -12, room: 0.12, poly: 1, keep: true,
      make: (r) => {
        // Vier Pulse, die anziehen. Die Gitarre steigt d f g a cis e und löst sich im Schlag
        const SEC = 1.5, t = new Tape(SEC), g = new Tape(SEC), when = grid(0, 0.3, 0.59, 0.875, SCOPA.hit), grow = line([0, 1], [0.6, 1], [1.1, 1.1]), toll = church(62, SEC, r, false, 1.8)
        // Es schlägt zwölf: Zwei Schläge hört man davon
        t.lay(toll, 0, 0.8, -0.3).lay(toll, when(2), 0.5, -0.3).lay(strum(GRIPS.Dm!, 0.7, r, { gap: 0.011 }), 0, 0.5, 0.45)
        beat('9.56 8.56 9.56 9567', when, jaws(t, r, (at) => 1.25 * grow(at)))
        beat('9.5. 6.66 9.66 9667', when, hooves(t, r, 0.95))
        // Dazu die Klampfe: Dm, Gm, A
        const grips = [strum(GRIPS.Dm!, 0.3, r, { up: true, ring: 0.5 }), strum(GRIPS.Gm!, 0.35, r, { ring: 0.7 }), strum(GRIPS.A!, 0.35, r, { ring: 0.7 })]
        beat('..6. ..56 8.56 8.89', when, (at, v) => t.lay(grips[at < when(2) ? 0 : at < when(3) ? 1 : 2]!, at, 0.45 * v * grow(at), 0.45))
        for (const [at, m, s] of tune('d3 1.5 d3 .5 f3 1.5 f3 .5 g3 1 a3 1 cis4 1 e4 1', when)) for (const [o, v] of [[0, 0.62], [12, 0.62], [-12, 0.24]] as const) g.lay(twang(m + o, s + 0.14, r), at, v * grow(at) * (s < 0.1 ? 0.7 : 1), -0.1)
        beat('9... .... 7... 7.89', when, (at, v) => t.lay(drum(r, 62, 0.35, 2.4), at, 0.36 * v * grow(at)))
        amp(t, g)
        // Die Peitsche holt aus
        t.lay(gust(0.3, r, glide([0, 500], [0.27, 4200]), 1.6, line([0, 0], [0.26, 1], [0.3, 0])), SCOPA.hit - 0.28, 0.3, 0.3)
        return t.hall(0.12, 1.6, 4200)
      },
    },
    scopaTheme: {
      level: -10.1, room: 0.14, poly: 1, keep: true, cuts: ['scopaOpen', 'scopaCharge'],
      make: (r) => {
        // Vier Pulse Galopp, dann vier Buchstaben. Trompete und Pfiff in Oktaven, zu den Buchstaben eine zweite Trompete in Terzen.
        // Mit dem S hört der Galopp auf: Jeder Buchstabe ist ein einziger Schlag, und vor dem nächsten holen alle Luft. Sie bleiben unter dem Einschlag, denn über allen steht das A
        const SEC = 2.7, t = new Tape(SEC), g = new Tape(SEC), s = new Tape(SEC), when = grid(0, 0.265, 0.53, 0.795, ...SCOPA.letters, SCOPA.last), head = 'd5 3 a4 1 f5 2 e5 1 g5 .7', word = 'a5 1.7 - .3 g5 1.7 - .3 f5 1.7 - .3 e5 1.6'
        sing(s, (n) => trumpet(n, r), tune(head, when), 1.3, -0.12)
        sing(s, (n) => whistle(n, r), tune(head, when, 0, 12), 0.46, 0.4)
        sing(s, (n) => trumpet(n, r), tune(word, when, 4), 1.25, -0.12)
        sing(s, (n) => whistle(n, r), tune(word, when, 4, 12), 0.4, 0.4)
        sing(s, (n) => trumpet(n, r, { off: -0.03 }), tune('f5 1.7 - .3 e5 1.7 - .3 d5 1.7 - .3 cis5 1.6', when, 4), 0.75, 0.35)
        piazza(t, s, 0.1325, 0.1)
        ride(t, g, r, when, 'Dm d2 2 B b1 1 C c2 1', { vel: () => 1.4, tail: 0.12, short: (p) => [0.34, p < 3 ? 0.42 : 0] })
        // Schlag: Peitsche, Glocke, voller Griff
        t.lay(whip(r), 0, 1.6, 0.3).lay(church(62, 1.5, r, false, 0.6), 0, 0.7, -0.3).lay(drum(r, 52, 0.6, 2.8), 0, 0.5).lay(slap(r), 0, 0.4)
        rake(g, r, 'd2 d3 a3 d4 f4 a4 d5', 0, 0.9, 0.46, { gap: 0.004 })
        t.lay(strum(GRIPS.Dm!, 0.8, r, { gap: 0.004 }), 0, 0.7, 0.45);
        // Buchstaben: Gitarre, Klampfe, Glocke und Trommel auf einmal, alle kurz
        ([['Dm', 'd2 d3 d4 f4 a4 d5', 'd6'], ['C', 'c2 c3 c4 e4 g4 c5', 'c6'], ['B', 'b1 b2 b3 d4 f4 b4', 'b5'], ['A', 'a1 a2 a3 cis4 e4 a4', 'a5']] as const).forEach(([grip, notes, toll], i) => {
          const at = SCOPA.letters[i]!, v = [0.78, 0.92, 1, 1.12][i]!
          rake(g, r, notes, at, 0.4, 0.38 * v, { gap: 0.002, ring: 0.6 })
          t.lay(strum(GRIPS[grip]!, 0.34, r, { ring: 0.5, gap: 0.003 }), at, 0.7 * v, 0.45).lay(church(tone(toll) - 12, 0.55, r, i > 0, 0.35), at, 0.55 * v, -0.35).lay(drum(r, 55, 0.3, 2.8), at, 0.4 * v).lay(slap(r), at, 0.55 * v, 0.1)
        })
        beat('9.66 8.66 9.66 8.6. 9... 9... 9... 9...', when, hooves(t, r, 0.55))
        beat('9.55 7.55 9.55', when, jaws(t, r, 0.75))
        const zing = jingles(r, 5, 0.8), dum = skin(r, 104)
        beat('..44 6.44 7.44 6.4. 9... 9... 9... 9...', when, (at, v) => t.lay(zing, at, 0.42 * v, -0.35))
        beat('.... 7... 9... 7...', when, (at, v) => t.lay(dum, at, 0.45 * v))
        amp(t, g, 0.25, 0.45)
        return t.hall(0.13, 1.7, 4400)
      },
    },
    scopaClose: {
      level: -8.7, room: 0.16, poly: 1, keep: true, cuts: ['scopaTheme'],
      make: (r) => {
        // Acht Pulse bis zur letzten Karte. Das A ist der Gipfel: große und kleine Glocke, voller Griff, drei Trompeten im Dreiklang, der Pfiff darüber und der Chor
        const SEC = 3.25, t = new Tape(SEC), g = new Tape(SEC), s = new Tape(SEC), when = even(8, SCOPA.slap)
        t.lay(church(62, 2.4, r, true, 1.5), 0, 0.8, -0.3).lay(church(74, 1.6, r, true), 0, 0.6, 0.3).lay(strum(chord('d3 a3 d4 fis4 a4'), 1.8, r, { ring: 1.6, gap: 0.005 }), 0, 0.9, 0.45)
        // Die Trommel bleibt schlank: Zu viel Bass, und der Begrenzer drückt die Trompeten weg
        t.lay(drum(r, 62, 0.5, 2.8), 0, 0.4).lay(slap(r), 0, 0.5).lay(whip(r), 0, 0.8, 0.3)
        rake(g, r, 'd2 d3 a3 d4 fis4 a4 d5 fis5', 0, 1.6, 0.42, { gap: 0.003 })
        choir(t, r, 'd4 a4 d5 fis5', 0, when(4.5), 0.42)
        sing(s, (n) => trumpet(n, r, { swell: 0.35 }), [[0, tone('fis5'), when(3.75)]], 1.2, -0.12)
        sing(s, (n) => trumpet(n, r, { off: -0.03 }), [[0, tone('a5'), when(3.6)]], 0.9, 0.35)
        sing(s, (n) => trumpet(n, r, { off: 0.02 }), [[0, tone('d5'), when(3.6)]], 0.7, -0.4)
        sing(s, (n) => whistle(n, r), [[0, tone('d6'), when(2.7)]], 0.5, 0.15)
        // Solange sie steht, glitzert eine Mandoline auf a und d
        const glint = ['a5', 'd6', 'a5', 'd6'].map((n) => mandolin(tone(n), 0.3, r, { soft: 0.2 })), shine = line([0, 0.2], [0.45, 0.4], [when(3.8), 0.08])
        for (let i = 0, at = 0.02; at < when(3.8); i++, at += between(r, 0.058, 0.066)) t.add(glint[i % 4]!, at, shine(at) * between(r, 0.8, 1), i % 2 ? -0.55 : -0.35)
        t.lay(jingles(r, 9, 2), 0, 0.4, 0.2)
        // Dann reitet er gelöst davon: Pfiff über D G D A, und auf der letzten Karte sitzt das D
        sing(s, (n) => whistle(n, r), tune('a5 1 d6 3 a5 1 fis6 2 e6 1.7 - .3 d6 .9', when, 3.5), 0.8, 0.15)
        beat('7... .... 5.44 5.44 6.44 6.44 7.55 7.5.', when, hooves(t, r, 0.6))
        ride(t, g, r, (p) => when(4 + p), 'D d2 1 G g2 1 D a2 1 A a2 1', { vel: (at) => 0.72 + 0.14 * at, tail: 0.1, short: () => [0.3, 0] })
        // Die letzte Karte: noch einmal alle, kurz und in Dur
        sing(s, (n) => trumpet(n, r), [[when(8), tone('d6'), 0.17]], 0.9, -0.12)
        sing(s, (n) => trumpet(n, r, { off: -0.03 }), [[when(8), tone('fis5'), 0.17]], 0.8, 0.35)
        piazza(t, s, 0.13, 0.14)
        rake(g, r, 'd2 d3 a3 d4 fis4 a4 d5', when(8), 0.5, 0.34, { gap: 0.003, ring: 0.4 })
        t.lay(strum(chord('d3 a3 d4 fis4 a4'), 0.5, r, { ring: 0.7, gap: 0.003 }), when(8), 0.6, 0.45).lay(church(74, 1, r, true, 0.5), when(8), 0.5, -0.3)
        amp(t, g, 0.3, 0.45)
        t.hall(0.13, 1.7, 4400)
        // Pointe: Boing, ganz trocken
        return t.lay(marranzano(1.1, r, (s) => 950 + 720 * Math.exp(-s * 2.2) * Math.sin(s * 24 - 1.1), { t60: 1.3, body: 0.5 }), when(8), 1.7).lay(block(r, 600), when(8), 0.8, 0.2).lay(drum(r, 55, 0.3, 2.8), when(8), 0.4)
      },
    },
    sevenOpen: {
      level: -15.2, room: 0.2, poly: 1, keep: true,
      make: (r) => {
        // Zehn Ticks zu einem Fünftel. Der Gedanke im Glockenspiel der Uhr, dann zu jeder Münze ein Ton eine Sexte darunter
        const SEC = 2.5, t = new Tape(SEC), g = new Tape(SEC), when = even(10, SEVEN.hit), watch = [tick(r, 2350), tick(r, 1980)]
        for (const [at, m] of tune('d6 2 a5 2 f6 2 e6 2 g6 2', when)) box(t, r, at, m, 1, 0.58, 0.25)
        for (const [at, m] of tune('f5 2 d5 2 a5 2 cis5 2', when, 0.5)) box(t, r, at, m, 0.7, 0.32, 0.05)
        chord('cis6 d6 e6 fis6 g6 a6 h6').forEach((m, i) => box(t, r, SEVEN.leave[i]!, m, 0.9 - i * 0.05, 0.4 + i * 0.015, i % 2 ? 0.35 : -0.1))
        beat('9... 7... 9... 7... 9... 7.5. 9.5. 7.5. 9.6. 8.7.', when, (at, v) => t.lay(watch[v > 0.8 ? 0 : 1]!, at, (at ? 0.7 : 0.9) * v, -0.3))
        // Gitarre: Daumen auf d und a, darüber ein leises Tremolo, das mit den Münzen steigt: a cis e g, die Dominante
        for (const [at, m, s] of tune('d3 3 a2 3 a2 4 a2 4 a2 3 a2 3', when)) g.lay(twang(m, Math.min(SEC - at, s + 0.5), r), at, 0.38 + at * 0.06, -0.25)
        const rise = [['a4', 0], ['cis5', SEVEN.leave[2]!], ['e5', SEVEN.leave[4]!], ['g5', SEVEN.leave[6]! + 0.05]] as const, soft = rise.map(([n]) => [0, 1].map(() => twang(tone(n), 0.25, r, 0.6)))
        for (let i = 0, s = 0; s < SEVEN.hit + 0.1; i++, s += SEVEN.hit / 40) g.lay(soft[rise.filter(([, at]) => s >= at).length - 1]![i % 2]!, s, (0.24 + 0.24 * (s / SEVEN.hit) ** 2) * (i % 4 ? 0.8 : 1), -0.35)
        amp(t, g, 0.1, 0.5)
        return t.hall(0.2, 2, 5600)
      },
    },
    sevenTheme: {
      level: -10.6, room: 0.2, poly: 1, keep: true, cuts: ['sevenOpen', 'scopaClose'],
      make: (r) => {
        const SEC = 3.1, t = new Tape(SEC), g = new Tape(SEC), { coins, bloom } = SEVEN
        // Der Schlag: Glocke, voller Griff in D und ein kurzer Ruf des Chors
        t.lay(church(62, 2.6, r, true), 0, 0.8, -0.3).lay(church(74, 1, r, true, 0.5), 0, 0.5, 0.3).lay(strum(chord('d3 a3 d4 fis4 a4'), 0.8, r, { gap: 0.004 }), 0, 0.8, 0.45)
        rake(g, r, 'd2 d3 a3 d4 fis4 a4 d5', 0, 0.9, 0.5, { gap: 0.003, ring: 0.6 })
        choir(t, r, 'd4 a4 d5 fis5', 0, 0.4, 0.4)
        // Mit den Münzen klettern Gitarre und Taschenuhr in Oktaven hinauf, jeder Ton etwas stärker. Darunter d und zweimal a
        chord('d4 e4 fis4 a4 d5 e5 fis5').forEach((m, i) => { const v = 0.72 + 0.06 * i; g.lay(twang(m, 0.45, r, 0.4), coins[i]!, 1.35 * v, -0.25); box(t, r, coins[i]!, m + 12, 0.7, 0.78 * v, -0.3 + i * 0.1) })
        for (const [i, n] of [[0, 'd3'], [3, 'a2'], [5, 'a2']] as const) g.lay(twang(tone(n), 0.5, r, 0.6), coins[i]!, 0.5, -0.1)
        // Das Aufblühen: Alle fächern auf, die Uhr läuft bis ganz oben, und die Frau singt a d
        rake(g, r, 'd2 d3 a3 d4 fis4 a4 d5 fis5', bloom, 1.8, 0.5, { gap: 0.006 })
        t.lay(church(74, 1.8, r, true), bloom, 0.55, 0.3).lay(strum(chord('d3 a3 d4 fis4 a4'), 1.5, r, { ring: 1.4, gap: 0.007 }), bloom, 0.5, 0.45)
        chord('a6 d7 fis7 a7').forEach((m, i) => box(t, r, bloom + i * 0.064, m, 1.1, 0.5 - i * 0.07, 0.3 - i * 0.2))
        choir(t, r, 'd4 a4 d5', bloom, 1.1, 0.32)
        t.lay(soprano([[0, tone('a5'), 0.256], [0.256, tone('d6'), 1]], r), bloom, 0.7, 0.05)
        // Darunter zittert die Gitarre des Auftakts aus
        const soft = ['d5', 'fis5'].map((n) => twang(tone(n), 0.25, r, 0.6))
        for (let i = 0, s = 0.05; s < 1.2; i++, s += 0.049) g.lay(soft[i % 2]!, bloom + s, 0.24 * (1 - s / 1.25) * (i % 4 ? 0.8 : 1), -0.35)
        amp(t, g, 0.3, 0.5)
        return t.hall(0.2, 2.2, 5600)
      },
    },
    winOpen: {
      level: -12.8, room: 0.12, poly: 1, keep: true,
      make: (r) => {
        // Ein Puls Auftakt, dann zwei Takte: Erst reitet einer allein, dann kommen die anderen dazu
        const SEC = 2.75, t = new Tape(SEC), g = new Tape(SEC), s = new Tape(SEC), when = even(9, WIN.hit), grow = line([0, 0.9], [1.2, 0.85], [2.45, 1.2])
        t.lay(church(62, 2.2, r, false, 1.5), 0, 0.7, -0.3)
        sing(s, (n) => trumpet(n, r), tune('a4 1 a4 1 d5 3 a4 1 f5 2 e5 1 f5 1 g5 3 d5 1 b5 2 a5 1 cis6 1', when), 1.05, -0.12)
        sing(s, (n) => trumpet(n, r, { off: -0.03 }), tune('d5 3 b4 1 g5 2 e5 1 a5 1', when, 5), 0.78, 0.35)
        piazza(t, s, 0.138)
        ride(t, g, r, when, 'Dm d2 2 Dm a2 1 B b1 1 C c2 1 Gm g2 1 Gm d2 1 Gm g2 1 A a1 1', { vel: grow, short: (p) => [0.3, p > 4 ? 0.38 : 0] })
        beat('9.55 9... 6.6. 9... 6.66 9.66 9.66 9.66 9777', when, hooves(t, r, 0.65))
        beat('9.55 9.55 7.55 9.55 .... 7.5. 9.5. 7.5. ....', when, jaws(t, r, 1))
        const tak = [slap(r), slap(r)], zing = jingles(r, 5, 0.7), low = drum(r, 58, 0.4, 2.6)
        beat('.... .... .... .... .... 5.55 6.56 7.67 8899', when, (at, v) => { t.lay(tak[r() < 0.5 ? 0 : 1]!, at, 0.36 * v, 0.15).lay(zing, at, 0.24 * v, -0.3) })
        beat('8... .... .... .... .... 7... 7... 8... 8.9.', when, (at, v) => t.lay(low, at, 0.36 * v))
        amp(t, g, 0.2, 0.4)
        return t.hall(0.12, 1.6, 4200)
      },
    },
    winTheme: {
      level: -10.6, room: 0.14, poly: 1, keep: true, cuts: ['winOpen', 'scopaCharge'],
      make: (r) => {
        // Drei Takte in Dur. Die letzten sechs Achtel zählen schon im Sechsachtel der Festmusik, und das a der Trompete ist ihr Auftakt
        const SEC = 3.9, t = new Tape(SEC), g = new Tape(SEC), s = new Tape(SEC), when = even(12, WIN.band)
        sing(s, (n) => trumpet(n, r, { swell: 0.3 }), tune('d5 3 a4 1 fis5 2 e5 1 g5 1 a5 3 fis5 1 h5 2 a5 1 cis6 1 d6 5.6 - .4 a4 1 a4 1', when), 1.4, -0.12)
        sing(s, (n) => trumpet(n, r, { off: -0.03 }), tune('a4 3 fis4 1 d5 2 c5 1 e5 1 fis5 3 d5 1 g5 2 e5 1 a5 1 fis5 5.6 - .4 a4 1 a4 1', when), 0.95, 0.35)
        choir(t, r, 'd4 a4 d5 fis5', 0, when(2.2), 0.36); choir(t, r, 'd4 a4 d5 fis5', when(8), when(3), 0.34)
        // Eine dritte löst das hohe cis des Auftakts nach d auf, und in den letzten langen Ton pfeift einer frech hinein
        sing(s, (n) => trumpet(n, r, { off: 0.02 }), [[0, tone('d6'), when(0.8)]], 0.7, 0.1)
        sing(s, (n) => whistle(n, r), tune('d6 3 a5 1 fis6 2 e6 1 g6 1 a6 3', when), 0.5, 0.4)
        sing(s, (n) => whistle(n, r), tune('a5 1 d6 1 fis6 1 a6 2.4', when, 9), 0.5, 0.4)
        piazza(t, s, 0.1375)
        ride(t, g, r, when, 'D d2 1 D a2 1 D d2 1 C c2 1 D d2 1 D a2 1 G g2 1 A a2 1 D d2 1 D a2 1 D d2 0.5 D d2 1 D a2 0.5', { vel: () => 1.25, short: (p) => (p < 8 ? [0.42, 0.5] : [0, 0]) })
        t.lay(whip(r), 0, 1.5, 0.3).lay(church(62, 2, r, true), 0, 0.7, -0.3).lay(church(74, 1.8, r, true), when(8), 0.42, -0.3)
        rake(g, r, 'd3 a3 d4 fis4 a4 d5 fis5', 0, 0.9, 0.44, { gap: 0.004 }); rake(g, r, 'd3 a3 d4 fis4 a4 d5', when(8), 1.4, 0.26)
        beat('9.66 8.66 9.66 8.66 9.66 8.66 9.66 9666 9.66 9... 7.9. ..7.', when, hooves(t, r, 0.55))
        beat('9.55 7.55 9.55 .... 9.55 7.55 9.55 .... 9.55 9...', when, jaws(t, r, 0.7))
        const tak = [slap(r), slap(r)], zing = jingles(r, 6, 0.8), dum = skin(r, 98)
        beat('8... 5.55 8... 5.55 8... 5.55 8... 8.89 9... 8... 7.8. ..8.', when, (at, v) => t.lay(zing, at, 0.42 * v, -0.3).lay(tak[r() < 0.5 ? 0 : 1]!, at, 0.26 * v, 0.15))
        beat('9... .... 8... .... 8... .... 8... 8... 9... 9... ..8. ....', when, (at, v) => t.lay(dum, at, 0.42 * v))
        t.lay(drum(r, 49, 0.9, 2.6), 0, 0.6).lay(drum(r, 49, 0.9, 2.6), when(8), 0.36)
        amp(t, g, 0.2, 0.4)
        return t.hall(0.14, 1.7, 4600)
      },
    },
  },
}
