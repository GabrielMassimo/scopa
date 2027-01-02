import * as THREE from 'three'
import info from '../../assets/salon/raum.json'
import { lerp, rnd } from '../../core/util.ts'
import type { PlaceId } from '../../stage/places.ts'
import { HARBOUR } from '../../stage/porto/spots.ts'
import type { RoomInfo } from '../../stage/salon/pictures.ts'
import { bigWeb, type CrackPaint, seams, smallWeb, split } from './cracks.ts'
import { CLOUD, type Art, type Debris } from './debris.ts'
import { drown, type Exit, type Letter, type SignPaint, topple } from './letters.ts'
import { CORAL, CREAM, DEEP, FOAM, INK, LAVA, LEMON, NIGHT, OCHRE, PETROL, RED, SEA, SEA_INK, TAU, WOOD } from './paint.ts'
import { Sea } from './splash.ts'
import type { StarPaint } from './star.ts'
import { type Extra, NOTHING, V, type View } from './staging.ts'
import type { Smoke } from './wisp.ts'

/** Alles, worin sich die Scopa von Ort zu Ort unterscheidet: Farben, Zeichnungen, Trümmer. Zeiten, Kamera, Karten und Klangeinsätze sind überall gleich. */
export interface Look {
  smoke: Smoke
  star: StarPaint
  sign: SignPaint
  /** Risse im Tisch. `turn`: 1 = jeder liegt anders, 0 = alle folgen der Maserung. `wide`: so viel weiter reicht der große im Breitbild. `flare`: so stark lodert er beim letzten Buchstaben noch einmal auf */
  crack: { big: () => THREE.BufferGeometry; small: () => THREE.BufferGeometry; paint: CrackPaint; turn: number; wide: number; flare: number }
  art: Art
  /** Licht, das beim Schlag durch die Fugen des Tisches läuft. Im Café tragen es die Risse allein */
  veins?: string
  /** Eigene Bauteile des Orts */
  extra(debris: Debris): Extra
  /** Der Schlag reißt den Tisch auf, `up` liegt knapp darüber */
  burst(d: Debris, up: THREE.Vector3): void
  /** Buchstabe setzt auf, `g` ist sein Fuß */
  land(d: Debris, l: Letter, g: THREE.Vector3, last: boolean): void
  /** Nachhall in der Luft */
  after(d: Debris, view: View, wide: number): void
  /** Wie die Buchstaben verschwinden */
  exit: Exit
  /** Karten im Gedränge dürfen nach hinten ausweichen, bis auf die Platte. Am Hafen steht dort Wasser */
  recede: boolean
  /** Buchstabe ist aufgeschlagen oder untergegangen */
  sunk(d: Debris, l: Letter, g: THREE.Vector3): void
  /** Letzte Karte klatscht auf den Stapel */
  stacked(d: Debris, at: THREE.Vector3): void
}

const caffe: Look = {
  smoke: { lamps: (info as unknown as RoomInfo).lampen, lift: 60, color: new THREE.Color(0.52, 0.42, 0.34) },
  star: { ink: INK, core: CREAM, loud: RED, side: OCHRE, back: RED },
  sign: { face: CREAM, lit: RED, deep: DEEP, ink: INK, badge: OCHRE },
  crack: { big: bigWeb, small: smallWeb, paint: { ink: INK, glow: LAVA, core: OCHRE, slabs: new THREE.Color('#F2A65A') }, turn: 1, wide: 1.25, flare: 0.5 },
  extra: NOTHING,
  // Staubwolken, Marmorsplitter, Glutstücke, Ascheflocken
  art: {
    ink: INK,
    kinds: {
      puff: { tint: [['#C79468', '#8A5838'], ['#D9A878', '#9A6442']], cloud: true, spin: 0.5, art: CLOUD },
      // Kantiger Brocken mit heller und dunkler Seite
      chip: { tint: [['#EBC79A', '#B98B5E'], ['#F2D5AC', '#C49567']], art: `d = -1.0; for (int i = 0; i < 5; i++) { float f = float(i), a = f * 1.2566 + (h(f) - 0.5) * 0.9; d = max(d, dot(vQ, vec2(cos(a), sin(a))) - mix(0.34, 0.8, h(f + 5.0))); }
            c = vQ.y + vQ.x * (h(3.0) - 0.5) > 0.05 ? vA : vB; line = 0.17;` },
      ember: { tint: [['#FF5A1E', '#C5200E'], ['#FF5A1E', '#D9971F'], ['#D9971F', '#FF5A1E']], art: `d = abs(vQ.x) * 0.62 + abs(vQ.y) * 1.5 - 0.6; c = d < -0.26 ? vA : vB;` },
      ash: { tint: [['#4A3A33', '#4A3A33'], ['#2A130B', '#2A130B'], ['#6B5549', '#6B5549']], sway: 0.35, art: `d = length(vQ * vec2(0.8, 1.5)) - 0.5 - 0.16 * sin(atan(vQ.y, vQ.x) * 3.0 + h(1.0) * 6.0);` },
    },
  },
  burst(d, up) {
    d.emit({ at: up, kind: 'chip', count: 26, area: V(0.5, 0, 0.7), push: V(0, 6, 0.6), spread: V(4.6, 3, 3.4), gravity: 9, size: [0.05, 0.13], life: [0.8, 1.6] })
    d.emit({ at: up, kind: 'ember', count: 22, area: V(0.5, 0, 0.7), push: V(0, 6.5, 0), spread: V(3.4, 3, 2.6), gravity: 5, drag: 0.6, size: [0.04, 0.09], life: [0.9, 1.9] })
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + rnd(-0.2, 0.2); d.emit({ at: up.clone().add(V(Math.cos(a) * 0.65, 0, Math.sin(a) * 0.95)), kind: 'puff', count: 1, push: V(Math.cos(a) * 5.4, 0.5, Math.sin(a) * 4.6), spread: V(0.6, 0.3, 0.6), drag: 4.5, size: [0.3, 0.52], life: [0.45, 0.75] }) }
  },
  land(d, l, g, last) {
    for (let n = 0; n < (last ? 7 : 5); n++) { const s = n % 2 ? 1 : -1, o = l.half[0] * rnd(0.3, 1); d.emit({ at: g.clone().add(V(o * s, 0, rnd(-0.1, 0.15))), kind: 'puff', count: 1, push: V(s * rnd(1.2, 3.4), rnd(0.2, 1), rnd(0.3, 1.8)), drag: 4, size: last ? [0.26, 0.46] : [0.2, 0.36], life: [0.4, 0.65] }) }
    d.emit({ at: g, kind: 'chip', count: last ? 9 : 5, area: V(l.half[0], 0, 0.1), push: V(0, 4, 1), spread: V(2.6, 1.6, 1.2), gravity: 11, size: [0.04, 0.1], life: [0.5, 0.9] })
    if (last) d.emit({ at: g, kind: 'ember', count: 14, area: V(2, 0, 0.3), push: V(0, 4.4, 0), spread: V(2, 1.6, 1), gravity: 3.4, drag: 0.5, size: [0.035, 0.08], life: [0.8, 1.6] })
  },
  after(d, view, wide) { d.emit({ at: view.over(0.5, 0.45, 3), kind: 'ash', count: 30, area: V(lerp(2.2, 5, wide), 1.4, 2), push: V(0.1, -0.55, 0), spread: V(0.25, 0.3, 0.2), size: [0.03, 0.075], life: [1.6, 3], delay: 1.1 }) },
  exit: topple, recede: true,
  sunk(d, l, g) { for (const s of [-1, 1]) d.emit({ at: g.clone().add(V(s * l.half[0] * 0.7, 0, 0)), kind: 'puff', count: 2, area: V(0.2, 0, 0.3), push: V(s * 1.6, 0.4, 0.3), spread: V(0.5, 0.3, 0.9), drag: 4, size: [0.2, 0.36], life: [0.45, 0.7] }); d.emit({ at: g, kind: 'puff', count: 2, area: V(l.half[0] * 0.4, 0, 0.2), push: V(0, 0.9, 0.5), spread: V(0.5, 0.3, 0.3), drag: 4, size: [0.3, 0.42], life: [0.4, 0.6] }) },
  stacked(d, at) { for (const s of [-1, 1]) d.emit({ at: at.clone().add(V(s * 0.45, 0.05, 0.1)), kind: 'puff', count: 2, push: V(s * 1.8, 0.3, 0.2), spread: V(0.4, 0.2, 0.8), drag: 5, size: [0.12, 0.22], life: [0.35, 0.5] }) },
}

const porto: Look = {
  smoke: { lamps: HARBOUR.lanterns, lift: 40, color: new THREE.Color(0.42, 0.52, 0.58) },
  star: { ink: SEA_INK, core: FOAM, loud: SEA, side: PETROL, back: CORAL },
  sign: { face: CREAM, lit: PETROL, deep: NIGHT, ink: SEA_INK, badge: LEMON, step: { to: 0.3, lit: CORAL, deep: new THREE.Color('#A83628') } },
  crack: { big: seams, small: split, paint: { ink: SEA_INK, glow: SEA, core: new THREE.Color('#58D2C6'), edge: WOOD }, turn: 0, wide: 1, flare: 0 },
  veins: '#38E0CF',
  extra(debris) { const sea = new Sea(); debris.onBreak = (p, size) => sea.rings.add(p.x, p.z, size * 1.3, 0.3); return sea },
  // Holzsplitter, Wassertropfen, Schaumballen, Luftblasen
  art: {
    ink: SEA_INK,
    kinds: {
      foam: { tint: [['#EAF6EC', '#9FD3CC'], ['#F4FAF0', '#8CCBC6']], cloud: true, spin: 0.5, art: CLOUD },
      // Lange Späne: oben alte Farbe oder rohes Holz, unten dunkel
      splinter: { tint: [['#D9A66C', '#7A4C2B'], ['#8FBDB2', '#B07A48'], ['#C08A54', '#5E3A22']], spin: 9, art: `float k = 0.2 * (h(2.0) - 0.5), w = 0.15 + 0.08 * h(1.0); d = max(abs(vQ.y - k * vQ.x) - w * min(1.0, 2.6 * (0.95 - abs(vQ.x + 0.05))), abs(vQ.x) - 0.92 + 0.35 * abs(vQ.y) * (h(3.0) + 0.5)); d = max(d, vQ.x - 0.62 + 0.9 * abs(fract(vQ.y * 5.0 + h(4.0)) - 0.5));
            c = vQ.y - k * vQ.x > -0.03 ? vA : vB; line = 0.075;` },
      drop: { tint: [['#35B7AE', '#1F5C66'], ['#7FDCD2', '#35B7AE']], aim: true, frail: true, art: `float x = clamp((vQ.x + 0.95) / 1.25, 0.0, 1.0); d = vQ.x > 0.3 ? length(vQ - vec2(0.3, 0.0)) - 0.4 : abs(vQ.y) - 0.4 * x * x * (1.6 - 0.6 * x);
            c = vQ.y < -0.08 - 0.12 * vQ.x ? vB : vA; if (length((vQ - vec2(0.32, 0.12)) * vec2(1.0, 1.5)) < 0.15) c = vec3(0.9, 1.0, 0.92); line = 0.14;` },
      bubble: { tint: [['#7FDCD2', '#35B7AE']], sway: 0.6, spin: 0.2, art: `d = length(vQ) - 0.72; c = length(vQ - vec2(-0.08, 0.1)) < 0.52 ? vA : vB; if (length(vQ - vec2(-0.25, 0.28)) < 0.17) c = vec3(0.92, 1.0, 0.94); line = 0.13;` },
    },
  },
  burst(d, up) {
    d.emit({ at: up, kind: 'splinter', count: 26, area: V(1.1, 0, 0.9), push: V(0, 6.4, 0.6), spread: V(5, 3, 3.6), gravity: 9, size: [0.12, 0.3], life: [0.9, 1.7] })
    d.emit({ at: up, kind: 'drop', count: 34, area: V(1.2, 0, 1), push: V(0, 7, 0), spread: V(4.4, 3.2, 2.8), gravity: 9.5, size: [0.06, 0.15], life: [1, 2] })
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + rnd(-0.2, 0.2); d.emit({ at: up.clone().add(V(Math.cos(a) * 1.3, 0, Math.sin(a) * 1.15)), kind: 'foam', count: 1, push: V(Math.cos(a) * 4.6, 0.5, Math.sin(a) * 3.6), spread: V(0.6, 0.3, 0.6), drag: 4.5, size: [0.22, 0.42], life: [0.45, 0.75] }) }
  },
  land(d, l, g, last) {
    // Zu beiden Seiten weg, damit nichts auf den Lettern sitzt
    for (const s of [-1, 1]) d.emit({ at: g.clone().add(V(s * l.half[0], 0, 0)), kind: 'drop', count: last ? 7 : 4, area: V(0.15, 0, 0.1), push: V(s * 2.6, 4.8, -3), spread: V(1.5, 1.6, 0.8), gravity: 11, size: [0.05, 0.12], life: [0.5, 0.85] })
    d.emit({ at: g, kind: 'splinter', count: last ? 6 : 3, area: V(l.half[0], 0, 0.1), push: V(0, 4.4, -3.8), spread: V(3, 1.4, 0.6), gravity: 11, size: [0.09, 0.2], life: [0.5, 0.9] })
    for (let n = 0; n < (last ? 5 : 3); n++) { const s = n % 2 ? 1 : -1; d.emit({ at: g.clone().add(V(l.half[0] * rnd(0.6, 1) * s, 0, rnd(-0.1, 0.15))), kind: 'foam', count: 1, push: V(s * rnd(1.4, 3.2), rnd(0.2, 0.9), rnd(0.3, 1.4)), drag: 4, size: last ? [0.2, 0.36] : [0.15, 0.27], life: [0.4, 0.6] }) }
    if (last) for (const s of [-1, 1]) d.emit({ at: g.clone().setX(s * (Math.abs(g.x) + 0.3)), kind: 'drop', count: 10, area: V(0.5, 0, 0.3), push: V(s * 1.8, 7, -3.2), spread: V(1.6, 1.8, 0.8), gravity: 9, size: [0.07, 0.15], life: [0.9, 1.5] })
  },
  // Was hochgespritzt ist, kommt als feiner Regen zurück
  after(d, view, wide) { d.emit({ at: view.over(0.5, 0.4, 5.5), kind: 'drop', count: 34, area: V(lerp(2, 5, wide), 0.8, 2.2), push: V(-0.25, -2.4, 0.1), spread: V(0.12, 0.7, 0.1), gravity: 3.5, size: [0.035, 0.07], life: [1.6, 2.4], delay: 1.3 }) },
  exit: drown, recede: false,
  sunk(d, l, g) { d.emit({ at: g, kind: 'bubble', count: 5, area: V(l.half[0] * 0.9, 0, 0.35), push: V(0, 1.5, 0), spread: V(0.3, 0.7, 0.2), drag: 1.2, size: [0.05, 0.13], life: [0.4, 0.85], delay: 0.2 }); for (const s of [-1, 1]) d.emit({ at: g.clone().add(V(s * l.half[0] * 0.7, 0, 0)), kind: 'foam', count: 1, push: V(s * 1.6, 0.4, 0.3), spread: V(0.5, 0.3, 0.9), drag: 4, size: [0.15, 0.26], life: [0.4, 0.6] }) },
  stacked(d, at) { d.emit({ at, kind: 'drop', count: 10, area: V(0.5, 0, 0.6), push: V(0, 2.6, 0), spread: V(2.4, 0.8, 2), gravity: 9, size: [0.04, 0.09], life: [0.5, 0.8] }) },
}

export const LOOKS: Record<PlaceId, Look> = { caffe, porto }
