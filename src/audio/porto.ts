// Rezepte für den Hafen von Palermo. Wo hier eines steht, ersetzt es am Hafen den Klang aus recipes.ts: dieselbe Lautheit, dieselbe Länge und
// genau dieselben Treffpunkte (siehe audio.ts), aber Planken, Wasser und Feuerwerk statt Marmor und Vulkan.
import type { Effect } from './audio.ts'
import { type F, type Rand, Tape, between, copy, drive, drop, filter, glide, line, noise, shape, sine, strike, unit } from './dsp.ts'
import { boom, bubbles, crack, crackle, foghorn, plank, rocket, shipBell, splash, spray } from './harbour.ts'
import { accordion, bell, brass, cup, drum, gust, jingles, mandolin, roll, rub, rumble, slap, snap, woodHit } from './instruments.ts'
import { RECIPES, type Recipe, riffle } from './recipes.ts'

/** Karte klatscht flach auf die alten Bootsplanken: dasselbe Luftpolster wie im Café, darunter trockenes Holz und etwas hohler Rumpf */
function deck(r: Rand, weight = 1): F {
  const k = between(r, 0.96, 1.05), t = new Tape(0.36)
  t.lay(shape(filter(filter(noise(0.09, r), 'bp', glide([0, 1150 * k], [0.03, 2000 * k]), 0.55), 'lp', 6400), strike(0.0006, 0.034 * weight)), 0, 1)
  t.lay(plank(r, 262 * k, weight, 0.35), 0.0008, 0.78)
  t.lay(drive(sine(0.26, drop(300 * k, 138 * k, 0.012), strike(0.0012, 0.1 * weight)), 1.6), 0, 0.42 * weight)
  return unit(t.l)
}
/** Wie im Café, nur mit eigenem Rezept */
const like = (name: Effect, make: Recipe['make'], more: Partial<Recipe> = {}): Recipe => ({ ...RECIPES[name], ...more, make })
const base = (name: Effect, r: Rand) => RECIPES[name].make(r, 0) as Tape
/** Goldener Schlag mit Gischt, Schiffsglocke und Blasen */
const shower = (name: 'settebelloHit' | 'settebelloBlow', r: Rand) => {
  const t = base(name, r), top = 0.34 + 7 * 0.128
  splash(t, r, 0.004, 1, 0.42)
  t.lay(shipBell(86, 2.4, r), top, 0.3, -0.4).lay(shipBell(86, 2, r), top + 0.26, 0.17, -0.4)
  for (const p of [-0.7, 0.7]) t.lay(shape(bubbles(2, r, line([0, 90], [2, 12]), 900, 4200), line([0, 0], [0.1, 1], [2, 0.1])), top + 0.05, 0.16, p)
  return t
}
/** Weit draußen: dunkel und mit viel Luft */
function far(sec: number, x: F, at: number, tone: number): Tape { return new Tape(sec).lay(filter(copy(x), 'lp', tone, 0.6), at, 1).hall(0.55, 2.6, tone, 0.05) }
const pour = (t: Tape, s: Tape, gain: number, pan = 0) => t.add(s.l, 0, gain * Math.SQRT2, Math.max(-1, pan - 0.6)).add(s.r, 0, gain * Math.SQRT2, Math.min(1, pan + 0.6))

export const PORTO: Partial<Record<Effect, Recipe>> = {
  // ---------- Karten ----------
  // Die Karte rutscht über gestrichenes Holz und zweimal ganz leise über eine Fuge
  cardSlide: like('cardSlide', (r) => { const t = new Tape(0.32).lay(rub(0.3, r, 1250, 2700, line([0, 0], [0.05, 0.8], [0.12, 1], [0.3, 0])), 0, 1); for (const s of [0.07, 0.165]) t.lay(plank(r, between(r, 420, 520), 0.35, 0), s + between(r, -0.015, 0.015), between(r, 0.1, 0.18)); return unit(copy(t.l)) }),
  cardLand: like('cardLand', (r) => new Tape(0.42).lay(snap(r, 0.9), 0, 0.3).lay(deck(r), between(r, 0.003, 0.006), 0.95).lay(rub(0.13, r, 2500, 1500, line([0, 0], [0.03, 1], [0.13, 0])), 0.03, 0.055)),
  shuffle: like('shuffle', (r) => riffle(r, deck)),
  deal: like('deal', (r) => new Tape(0.42).lay(snap(r, 1.05), 0, 0.55).lay(rub(0.16, r, 1900, 3300, line([0, 0], [0.05, 1], [0.16, 0])), 0.012, 0.22).lay(deck(r, 0.6), 0.13, 0.7)),
  stamp: like('stamp', (r) => new Tape(0.95).lay(drum(r, 72, 0.2, 3.2), 0, 0.42).lay(plank(r, 215, 1.4, 0.7), 0, 0.7).lay(woodHit(r, 610, 0.9, 1.2), 0, 1).lay(plank(r, 480, 1, 0), 0.001, 0.9).lay(deck(r, 1.2), 0.002, 0.6).lay(rub(0.09, r, 1900, 900, line([0, 0], [0.02, 1], [0.09, 0])), 0.006, 0.18).lay(cup(r, 3), 0.1, 0.05, 0.5)),

  // ---------- Settebello ----------
  // Dieselben Töne. Bei der offenen Frage ruft weit draußen das Nebelhorn, beim Schmelzen schlägt eine Schiffsglocke an, beim Schlag steigt Wasser auf
  settebelloRisk: like('settebelloRisk', (r) => { const t = base('settebelloRisk', r); return pour(t, far(3, foghorn(38, 1.5, r), 0.5, 620), 0.13, -0.35) }),
  settebelloMelt: like('settebelloMelt', (r) => { const t = base('settebelloMelt', r), s = shipBell(81, 1.6, r); return pour(t, far(3.3, s, 0.62, 2600), 0.13, 0.4).add(far(3.3, s, 0.86, 2600).l, 0, 0.1, 0.5) }),
  settebelloHit: like('settebelloHit', (r) => shower('settebelloHit', r)),
  settebelloBlow: like('settebelloBlow', (r) => shower('settebelloBlow', r)),

  // ---------- Scopa ----------
  // Eine Wasserhose dreht sich um den Tisch: Brausen, Gurgeln und Gischt laufen im Kreis, die Karten schlagen nass darin mit
  cardStorm: like('cardStorm', (r) => {
    const t = new Tape(3.2), swell = line([0, 0.25], [0.3, 1], [0.8, 0.9], [1.1, 0.42], [2.2, 0.26], [3.15, 0]), turn = (s: number) => 6.28 * (1.5 * s - 0.16 * s * s)
    const circle = (x: F, v: number, ph: number) => {
      const L = copy(x), R = copy(x)
      for (let i = 0; i < x.length; i++) { const p = Math.sin(turn(i / 48000) + ph) * 0.8; L[i]! *= Math.sqrt((1 - p) / 2); R[i]! *= Math.sqrt((1 + p) / 2) }
      t.add(L, 0, v * 1.4, -1).add(R, 0, v * 1.4, 1)
    }
    // Das Wasser im Trichter gluckst im Takt der Drehung
    const gulp = (s: number) => 0.62 + 0.38 * Math.sin(turn(s) * 3.2)
    circle(gust(3.15, r, (s) => 175 * (0.85 + 0.6 * swell(s) + 0.22 * Math.sin(turn(s))), 0.8, (s) => swell(s) * gulp(s)), 0.62, 0)
    circle(gust(3.15, r, (s) => 560 * (0.85 + 0.6 * swell(s) + 0.3 * Math.sin(turn(s) + 2.1)), 1.1, swell), 0.62, 2.1)
    circle(spray(3.15, r, (s) => 2300 * (0.8 + 0.6 * swell(s) + 0.2 * Math.sin(turn(s) + 4.2)), swell), 0.3, 4.2)
    circle(unit(shape(bubbles(3.15, r, (s) => 30 + 190 * swell(s), 240, 1500), (s) => swell(s) * gulp(s))), 0.46, 1)
    for (let c = 0; c < 9; c++) {
      const from = 0.03 + c * 0.24 + 0.1 * r(), beat = between(r, 0.034, 0.055), n = 3 + Math.floor(r() * 4)
      for (let i = 0; i < n; i++) { const s = from + i * beat * (1 + i * 0.05); if (s < 2.9) t.lay(snap(r, between(r, 0.42, 0.7)), s, 0.2 * swell(s) * Math.sin((Math.PI * (i + 1)) / (n + 1)), Math.sin(turn(s) + c) * 0.85) }
    }
    return t
  }),
  // Ein Buchstabe aus schwerem Holz kracht auf die Planken, Wasser spritzt hoch und tropft zurück
  letterSlam: like('letterSlam', (r) => {
    const t = new Tape(1.25)
    t.lay(drive(unit(sine(0.8, drop(124, 43, 0.05), strike(0.0015, 0.44))), 2.2), 0, 0.36).lay(drum(r, 56, 0.42, 3), 0, 0.26).lay(plank(r, 208, 1.7, 0.7), 0, 1.15).lay(woodHit(r, 505, 1.1, 1.2), 0.001, 1.05).lay(plank(r, 412, 1.3, 0), 0.001, 0.85).lay(slap(r), 0, 0.75)
    splash(t, r, 0.006, 0.45, 0.46)
    for (let i = 0; i < 7; i++) t.lay(plank(r, between(r, 620, 1150), 0.4, 0), 0.16 + 0.6 * r(), between(r, 0.02, 0.06), between(r, -0.6, 0.6))
    return t
  }),
  // Die Planke birst, eine Wassersäule schießt hoch, und bei 1,06 bricht der Brecher herunter
  scopaHit: like('scopaHit', (r) => {
    const t = new Tape(5), end = 1.06
    t.lay(drive(unit(sine(2, drop(146, 36, 0.07), strike(0.0015, 1.1))), 2.8), 0, 0.66).lay(drum(r, 53, 0.9, 3), 0, 0.55).lay(plank(r, 172, 2, 0.9), 0, 0.95).lay(crack(r), 0, 0.85, -0.1).lay(slap(r), 0, 0.7).lay(crack(r, 0.14), 0.03, 0.4, 0.35)
    splash(t, r, 0.004, 1.15, 0.85)
    t.lay(cup(r, 6), 0.07, 0.24, 0.6).lay(cup(r, 5), 0.16, 0.12, -0.7)
    const stab = line([0, 0], [0.02, 1], [0.16, 0.6], [0.42, 0])
    brass(t, [38, 50, 57, 62, 66, 69, 74], 0.004, 0.45, r, 1.3, stab, 9);
    [50, 57, 62, 66, 69, 74, 78].forEach((m, i) => t.lay(mandolin(m, 1.2, r), i * 0.006, 0.42, (i - 3) * 0.24))
    // Das Wasser steigt mit dem Lauf, der Wirbel treibt darunter, alles reißt kurz vor dem zweiten Schlag ab
    const grow = (s: number) => 0.62 + 0.55 * ((s - 0.18) / 0.8)
    roll(t, r, 0.15, 0.97, () => 21, line([0, 0.4], [0.82, 1.25]), 0.38);
    [62, 64, 66, 67, 69, 71, 73, 74, 76, 78, 79, 81, 83, 85].forEach((m, i) => { const at = 0.18 + i * 0.0585; t.lay(mandolin(m, 0.42, r, { ring: 0.7 }), at, grow(at), Math.sin(i * 0.9) * 0.55).lay(mandolin(m - 12, 0.4, r, { ring: 0.6 }), at + 0.004, 0.5 * grow(at), -Math.sin(i * 0.9) * 0.4).lay(mandolin(m + 12 > 90 ? m : m + 12, 0.36, r, { ring: 0.6 }), at + 0.006, 0.42 * grow(at), -Math.sin(i * 0.9) * 0.55) })
    const lift = line([0, 0], [0.76, 1], [0.8, 0])
    for (const p of [-0.5, 0.5]) t.lay(spray(0.8, r, glide([0, 700], [0.78, 5200]), lift, 0.8), end - 0.83, 0.42, p).lay(shape(bubbles(0.8, r, line([0, 40], [0.8, 260]), 420, 3600), lift), end - 0.83, 0.3, -p)
    for (const c of [t.l, t.r]) for (let i = Math.round((end - 0.05) * 48000); i < c.length; i++) { const s = i / 48000 - end; c[i]! *= s < -0.02 ? 1 - 0.75 * ((s + 0.05) / 0.03) : s < 0 ? 0.25 : Math.min(1, 0.25 + s * 3) }
    // Der Brecher schlägt auf, die Schiffsglocke läutet, Akkordeon und Bläser halten den Akkord
    const ring = line([0, 0], [0.025, 1], [0.16, 0.46], [0.66, 0.4], [0.8, 0.72], [1.75, 0])
    t.lay(drum(r, 48, 1.3, 2.8), end, 0.8).lay(plank(r, 186, 1.8, 0.8), end, 0.7).lay(slap(r), end, 0.6).lay(jingles(r, 12, 2.6), end, 0.32, 0.3)
    splash(t, r, end, 1.5, 0.92)
    brass(t, [50, 57, 62, 66, 69, 74, 78], end, 1.8, r, 1.35, ring, 8);
    [50, 57, 62, 66, 69, 74, 78, 86].forEach((m, i) => t.lay(mandolin(m, 2, r, { ring: 1.2 }), end + i * 0.008, 0.4, (i - 3.5) * 0.22));
    [62, 66, 69, 74].forEach((m, i) => t.lay(shape(accordion(m, 1.9, r), ring), end, 0.3, (1.5 - i) * 0.4))
    t.lay(shipBell(86, 2.6, r), end, 0.42, -0.35).lay(shipBell(86, 2.2, r), end + 0.27, 0.22, -0.35).lay(bell(98, 2, r), end, 0.12, 0.4)
    const trem = [mandolin(86, 0.3, r), mandolin(86, 0.3, r), mandolin(90, 0.3, r)]
    for (let i = 0, s = end + 0.74; s < end + 2.2; i++, s += between(r, 0.056, 0.064)) t.add(trem[i % 3]!, s, 0.5 * (1 - (s - end - 0.74) / 1.6), i % 2 ? 0.5 : -0.5)
    // Danach schwappt es gegen den Rumpf, und vom Tisch tropft das Wasser
    for (const [at, v, p] of [[1.95, 0.3, -0.5], [2.75, 0.22, 0.5], [3.5, 0.13, -0.3]] as const) t.lay(spray(1.2, r, glide([0, 900], [0.3, 1500], [1.2, 480]), line([0, 0], [0.28, 1], [1.2, 0])), at, v, p)
    t.lay(shape(bubbles(3, r, line([0, 60], [3, 10]), 340, 2600), line([0, 0.6], [0.4, 1], [3, 0.15])), 1.7, 0.2, 0.2)
    rumble(t, r, 0.05, 4.4, 0.24, line([0, 0], [0.9, 0.5], [1.15, 0.8], [1.8, 1], [4.3, 0]))
    return t.hall(0.22, 2.4, 4600)
  }),
  scopaBlow: like('scopaBlow', (r) => {
    const t = new Tape(5), end = 1.06
    t.lay(drive(unit(sine(2, drop(146, 36, 0.07), strike(0.0015, 0.9))), 2.8), 0, 0.45).lay(drum(r, 53, 0.9, 3), 0, 0.38).lay(plank(r, 172, 2, 0.9), 0, 1.05).lay(crack(r), 0, 1, -0.1).lay(slap(r), 0, 0.95).lay(crack(r, 0.14), 0.03, 0.4, 0.35)
    splash(t, r, 0.004, 1.05, 0.78)
    t.lay(cup(r, 6), 0.07, 0.24, 0.6).lay(cup(r, 5), 0.16, 0.12, -0.7)
    // Das Wasser steigt und reißt kurz vor dem zweiten Schlag ab
    const lift = line([0, 0], [0.76, 1], [0.8, 0])
    for (const p of [-0.5, 0.5]) t.lay(spray(0.8, r, glide([0, 700], [0.78, 5200]), lift, 0.8), end - 0.83, 0.3, p).lay(shape(bubbles(0.8, r, line([0, 40], [0.8, 260]), 420, 3600), lift), end - 0.83, 0.22, -p)
    for (const c of [t.l, t.r]) for (let i = Math.round((end - 0.05) * 48000); i < c.length; i++) { const s = i / 48000 - end; c[i]! *= s < -0.02 ? 1 - 0.75 * ((s + 0.05) / 0.03) : s < 0 ? 0.25 : Math.min(1, 0.25 + s * 3) }
    // Der Brecher schlägt auf, die Schiffsglocke läutet. Halb so stark wie in scopaHit, hier fällt der erste Buchstabe mit seinem eigenen Schlag
    t.lay(drum(r, 48, 1.3, 2.8), end, 0.34).lay(plank(r, 186, 1.8, 0.8), end, 0.4).lay(slap(r), end, 0.3).lay(jingles(r, 12, 2.6), end, 0.16, 0.3)
    splash(t, r, end, 1.35, 0.4)
    t.lay(shipBell(86, 2.6, r), end, 0.42, -0.35).lay(shipBell(86, 2.2, r), end + 0.27, 0.22, -0.35).lay(bell(98, 2, r), end, 0.12, 0.4)
    // Danach schwappt es gegen den Rumpf, und vom Tisch tropft das Wasser
    for (const [at, v, p] of [[1.95, 0.15, -0.5], [2.75, 0.12, 0.5], [3.5, 0.08, -0.3]] as const) t.lay(spray(1.2, r, glide([0, 900], [0.3, 1500], [1.2, 480]), line([0, 0], [0.28, 1], [1.2, 0])), at, v, p)
    t.lay(shape(bubbles(3, r, line([0, 60], [3, 10]), 340, 2600), line([0, 0.6], [0.4, 1], [3, 0.15])), 1.7, 0.2, 0.2)
    rumble(t, r, 0.05, 4.4, 0.17, line([0, 0], [0.9, 0.5], [1.15, 0.8], [1.8, 1], [4.3, 0]))
    return t.hall(0.22, 2.4, 4600)
  }),
  // Festino di Santa Rosalia: Abschuss vom Kahn, pfeifende Raketen, drei Bomben bei 0,77, 1,3 und 1,85, eine letzte bei 2,5. Dazwischen prasselt es, und die Berge antworten
  eruption: like('eruption', (r) => {
    const t = new Tape(5), wave = line([0, 0], [0.04, 1], [0.17, 0.42], [0.62, 0.36], [0.8, 1], [1.5, 0.95], [4.6, 0])
    // Das Rollen zwischen den Bergen
    rumble(t, r, 0, 4.7, 0.52, wave)
    // Abschuss: dumpfer Stoß aus dem Rohr, das Wasser drumherum spritzt
    t.lay(drum(r, 46, 0.5, 3.4), 0.02, 0.72).lay(woodHit(r, 175, 1.3, 0.7), 0.02, 0.45).lay(gust(0.5, r, glide([0, 2600], [0.1, 900], [0.5, 300]), 0.6, strike(0.004, 0.28)), 0.02, 0.75)
    splash(t, r, 0.03, 0.35, 0.3, 0.3)
    // Vier Raketen, jede endet in ihrem Knall
    for (const [from, to, lo, hi, v, p] of [[0.12, 0.755, 620, 1750, 0.2, -0.35], [0.36, 0.76, 900, 2300, 0.13, 0.45], [0.84, 1.29, 760, 2050, 0.17, 0.4], [1.36, 1.84, 700, 1900, 0.15, -0.3], [2.02, 2.49, 820, 2150, 0.1, 0.35]] as const) t.lay(rocket(to - from, r, lo, hi), from, v, p)
    for (const [at, v, p] of [[0.77, 1, -0.2], [1.3, 0.72, 0.35], [1.85, 0.6, -0.25], [2.5, 0.36, 0.3]] as const) {
      // Einen Wimpernschlag vorher hält alles den Atem an, damit der Knall frei steht
      for (const c of [t.l, t.r]) for (let i = Math.round((at - 0.05) * 48000); i < (at + 0.02) * 48000; i++) { const s = i / 48000 - at; c[i]! *= 1 - 0.55 * (s < 0 ? Math.min(1, (s + 0.05) / 0.025) : 1 - s / 0.02) }
      boom(t, r, at, v, p)
      crackle(t, r, at + 0.12, 1.25, Math.round(130 * v + 40), 0.95 * v ** 0.6, p)
    }
    // Goldregen: feines Zischen, das über dem Wasser verlischt
    for (const p of [-0.6, 0.6]) t.lay(spray(3.4, r, glide([0, 5200], [3.4, 2600]), line([0, 0], [0.25, 1], [1.4, 0.7], [3.4, 0]), 0.6), 0.86, 0.16, p)
    crackle(t, r, 2.6, 1.8, 70, 0.42)
    // Auf dem Tisch zittert die Espressotasse mit, am Kai schwappt es
    for (const [at, v, p] of [[0.1, 0.8, 0.6], [0.86, 1, -0.6], [1.42, 0.7, 0.6], [1.96, 0.5, -0.5]] as const) t.lay(cup(r, 5), at, 0.11 * v, p)
    t.lay(spray(1.6, r, glide([0, 700], [0.5, 1400], [1.6, 420]), line([0, 0], [0.5, 1], [1.6, 0])), 2.7, 0.14, -0.4)
    return t.hall(0.2, 2.6, 3600)
  }),
}
