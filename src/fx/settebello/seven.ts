import * as THREE from 'three'
import type { CardView } from '../../cards/card.ts'
import { inOutSine, linear, outCubic } from '../../core/ease.ts'
import { clamp, lerp, smooth } from '../../core/util.ts'
import type { Fx } from '../context.ts'
import { kitOf } from './kit.ts'
import type { Flecks } from './coins.ts'
import { COINS } from './places.ts'
import { brightness } from './view.ts'

/** Zeiten in Sekunden: wann jede Münze geht, wann alle zusammenfahren, wann es schlägt, wie lange das Standbild dauert */
interface Beat { leave: number[]; travel: number; gather: number; hit: number; stop: number }
/** settebelloMelt läuft in der Dominante (Quinte höher, 2,3 s werden zu 1,535 s), der Schlag löst sie auf */
export const MELT_RATE = 2 ** (7 / 12)
const LONG: Beat = { leave: [0.42, 0.65, 0.84, 0.99, 1.1, 1.18, 1.24], travel: 0.4, gather: 1.33, hit: 2.3 / MELT_RATE, stop: 0.1 }
const SHORT: Beat = { leave: [0.04, 0.17, 0.29, 0.39, 0.47, 0.54, 0.6], travel: 0.28, gather: 0.72, hit: 0.94, stop: 0.07 }
/** Reihenfolge der Münzen: reihum von außen, die mittlere zuletzt */
const ORDER = [0, 1, 4, 6, 5, 3, 2]
/** Tonleiter auf den Schlag zu, in Halbtönen */
const SCALE = [-5, -3, -1, 0, 2, 4, 5]

/** Winkel der Kreisbahn, `t` 0..1 bis zum Schlag: immer schneller */
const orbitAt = (t: number) => 0.6 + 1.7 * t + 6.6 * t ** 3.2

/** Goldhaut anlegen. `gloss` über 1 hebt die Münzen im dunklen Café heraus. Liefert das Abnehmen */
export function dress(fx: Fx, card: CardView, gloss = 1.6) {
  const { skin, seven } = kitOf(fx), u = skin.u
  u.uMap.value = (card.mesh.material as unknown as THREE.MeshStandardMaterial[])[0]!.map; u.uBend.value = card.u.uBend.value
  u.uHole.value.fill(0); u.uLiquid.value = u.uCast.value = 0; u.uSheen.value = -1; u.uPrint.value = 1; u.uLight.value = brightness(fx, card)
  const off = fx.clock.onTick(() => { u.uLight.value = brightness(fx, card) })
  card.mesh.add(skin.mesh); seven.show(fx.stage.scene, gloss)
  return () => { off(); skin.mesh.removeFromParent(); u.uMap.value = null }
}

/**
 * Spannung bis zum Schlag: Die gemalten Münzen zittern, drehen sich eine nach der anderen aus der schwebenden Karte, kreisen immer schneller,
 * flüssiges Gold quillt nach, alle fahren zusammen, ein Atemzug Stille. Erfüllt sich genau im Schlag, die Karte ist dann eine goldene Platte.
 * Bewegt wird nur `card.mesh`, `card.root` gehört dem Aufrufer. `flecks` wirft das Licht der Münzen auf den Tisch.
 */
export async function wind(fx: Fx, card: CardView, o: { short?: boolean; flecks?: Flecks | null } = {}): Promise<Beat> {
  const { skin, seven } = kitOf(fx), { clock, audio } = fx, b = o.short ? SHORT : LONG, mesh = card.mesh, wide = fx.layout.wide
  const gone = new Set<number>()
  await clock.tween(b.hit, (t) => {
    const s = t * b.hit, gather = smooth(b.gather, b.hit - 0.06, s), strain = smooth(b.leave[2]!, b.hit, s)
    // Jede abspringende Münze stößt die Karte ein Stück zurück
    let tx = 0, ty = 0
    for (let n = 0; n < COINS; n++) { const k = s - b.leave[n]!, i = ORDER[n]!; if (k > 0) { const a = Math.exp(-10 * k) * Math.sin(Math.min(1, k * 16) * Math.PI / 2); tx += (i > 4 ? -1 : i < 2 ? 1 : 0) * a * 0.16; ty += (i % 2 ? 1 : -1) * a * 0.22 } }
    const quake = 0.012 * strain * (1 - gather)
    mesh.rotation.set(tx + quake * Math.sin(s * 83), quake * Math.sin(s * 71), ty + quake * 2 * Math.sin(s * 97)); mesh.position.y = -0.1 * gather; mesh.scale.setScalar(1 - 0.05 * gather); mesh.updateMatrix()
    card.bend(-0.12 * strain, 'long')
    const orbit = orbitAt(s / b.hit), last = orbitAt(b.gather / b.hit)
    for (let n = 0; n < COINS; n++) {
      const i = ORDER[n]!, go = b.leave[n]!, k = (s - go) / b.travel, rise = smooth(go - 0.3, go, s), turn = outCubic(clamp(k * 0.8)) * 1.5 + Math.max(0, s - go) * 0.45
      skin.u.uHole.value[i] = rise > 0 ? 1 : 0
      seven.hover(card, i, { rise, free: k, turn, shiver: rise * (1 - smooth(0, 0.3, k)), orbit, last, radius: lerp(0.84, 1.08, wide), gather, time: s }); o.flecks?.cast(i, seven.place(i), k, turn, gather)
      if (k > 0 && !gone.has(i)) { gone.add(i); audio.play('coin', { gain: 0.5 + n * 0.06, rate: 0.84 * 2 ** (SCALE[n]! / 12), pan: i % 2 ? 0.35 : -0.35 }) }
    }
    seven.apply()
    skin.u.uTime.value = s; skin.u.uLiquid.value = inOutSine(clamp((s - b.leave[3]!) / (b.gather + 0.08 - b.leave[3]!)))
  }, linear, { real: true })
  card.u.uMelt.value = 1; skin.u.uLiquid.value = skin.u.uCast.value = 1
  return b
}
