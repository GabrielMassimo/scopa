import * as THREE from 'three'
import type { CardView } from '../../cards/card.ts'
import { CARD_H, CARD_T, CARD_W } from '../../cards/geometry.ts'
import { inCubic, inOutSine, outCubic, outQuart } from '../../core/ease.ts'
import { clamp, lerp, smooth } from '../../core/util.ts'
import type { Fx } from '../context.ts'
import { burst, hot, ring } from '../particles.ts'
import { HALF, kitOf } from './kit.ts'
import { COIN_R, COINS, PLACES } from './places.ts'

export interface ShowOptions {
  short?: boolean
  /** Im Augenblick der Goldexplosion */
  onBurst?: () => void
  /** Münzen auf den Marmor regnen lassen, 0 = keine */
  rain?: number
}
/** Zeiten des Auftritts in Sekunden */
interface Beat { first: number; gap: number; travel: number; gather: number; plunge: number; burst: number; end: number }
export const LONG: Beat = { first: 0.14, gap: 0.1, travel: 0.44, gather: 1.14, plunge: 1.36, burst: 1.52, end: 2.26 }
export const SHORT: Beat = { first: 0.05, gap: 0.055, travel: 0.32, gather: 0.68, plunge: 0.82, burst: 0.94, end: 1.6 }

const X = new THREE.Vector3(1, 0, 0), OUT = new THREE.Vector3(0, 1, 0), UP = new THREE.Vector3(0, 0, -1), TAU = Math.PI * 2
/** Reihenfolge, in der die Münzen gehen: außen herum, die mittlere zuletzt */
const ORDER = [0, 1, 4, 6, 5, 3, 2]
const v = () => new THREE.Vector3(), q = () => new THREE.Quaternion()

/**
 * Der Auftritt der schwebenden Karte: Münzen glühen, lösen sich, kreisen, die Karte wird flüssig, alles stürzt zurück, Explosion.
 * Die Karte muss schon frei im Raum stehen. Bewegt wird nur `card.mesh`, `card.root` gehört dem Aufrufer.
 * `settled`: Karte ist wieder sie selbst. `clear`: alles weggeräumt.
 */
export function playSeven(fx: Fx, card: CardView, o: ShowOptions = {}): { settled: Promise<void>; clear: Promise<void> } {
  const kit = kitOf(fx), { stage, clock, audio } = fx, b = o.short ? SHORT : LONG
  const { coins, glow, skin, rays, trail, glints } = kit, mesh = card.mesh, wide = fx.layout.wide
  const R = lerp(0.72, 1.02, wide), at = v(), gold = hot('#ffae1e', 0.62), pale = hot('#ffd070', 0.6), deep = hot('#ff8a10', 0.66)
  skin.u.uMap.value = (Array.isArray(mesh.material) ? mesh.material[0] as THREE.MeshStandardMaterial : mesh.material as THREE.MeshStandardMaterial).map
  skin.u.uBend.value = card.u.uBend.value
  mesh.add(skin.mesh, skin.back); card.root.add(coins, rays.mesh, trail.mesh, glints.mesh)
  coins.count = COINS; rays.mesh.scale.setScalar(lerp(2.3, 3, wide))
  const world = (p: THREE.Vector3) => card.root.localToWorld(p.clone())

  const m4 = new THREE.Matrix4(), s3 = v(), p0 = v(), p1 = v(), p2 = v(), p = v(), qRing = q(), qa = q(), qb = q(), qc = q()
  const left = PLACES.map(() => false), leaves = PLACES.map((_, i) => b.first + ORDER.indexOf(i) * b.gap)
  const loose: Promise<void>[] = []
  let burned = false, dripped = false
  const phase = (s: number) => 0.9 + 2.2 * s + 5.2 * (Math.min(s, b.burst) / b.burst) ** 3

  const frame = (s: number) => {
    const gather = smooth(b.gather, b.plunge, s), plunge = inCubic(clamp((s - b.plunge) / (b.burst - b.plunge))), after = Math.max(0, s - b.burst), post = after / (b.end - b.burst)
    // Karte: jede Münze stößt sie beim Abspringen ein Stück zurück
    let tx = 0, ty = 0, back = 0
    for (let i = 0; i < COINS; i++) { const k = s - leaves[i]!; if (k > 0 && k < 0.6) { const a = Math.exp(-9 * k) * Math.sin(Math.min(1, k * 14) * Math.PI / 2); tx += PLACES[i]!.z * a * 0.2; ty -= PLACES[i]!.x * a * 0.26; back += a * 0.05 } }
    const shiver = gather * (after > 0 ? 0 : 1), calm = 1 - smooth(0.75, 1, post)
    const punch = after > 0 ? Math.exp(-5.5 * after) * Math.cos(after * 17) : 0
    const turn = after > 0 ? outQuart(clamp(after / 0.62)) * TAU : -0.16 * gather
    qa.setFromAxisAngle(UP, turn + ty + Math.sin(s * 2.1) * 0.07 * calm); qb.setFromAxisAngle(X, tx + Math.sin(s * 1.7 + 1) * 0.05 * calm + 0.1 * shiver)
    mesh.quaternion.copy(qa).multiply(qb)
    mesh.position.set(Math.sin(s * 91) * 0.012 * shiver, -back - 0.14 * shiver, Math.sin(s * 77 + 1) * 0.012 * shiver)
    mesh.scale.setScalar(1 - 0.07 * shiver + 0.17 * punch * calm)
    card.bend(after > 0 ? 0.55 * punch * calm : 0.1 * Math.sin(s * 11) * smooth(b.first + 3 * b.gap, b.gather, s) - 0.18 * shiver, 'long')
    mesh.updateMatrix()

    // `flow`: gemaltes flüssiges Gold auf der Bildseite. `melt`: dasselbe im Kartenmaterial, für Rücken und Kante
    const flow = after > 0 ? 1 - smooth(0.24, 0.72, post) : smooth(b.first + 3 * b.gap, b.plunge - 0.04, s), melt = after > 0 ? 1 - smooth(0.14, 0.24, post) : smooth(b.gather, b.plunge, s)
    card.u.uMelt.value = melt; card.u.uTone.value = 1 - 0.22 * melt
    // Flüssiges Gold leuchtet schon von selbst, deshalb gibt das Blattgold dabei nach
    card.u.uGold.value = (1 - flow) * (after > 0 ? 0.55 * (1 - smooth(0.4, 1, post)) : 0.3 * smooth(0, b.first + 0.1, s))
    const rim = after > 0 ? 0.6 * (1 - post) ** 2 : 0.12 + 0.5 * gather
    card.u.uRim.value.setRGB(1.0 * rim, 0.55 * rim, 0.14 * rim)

    // Bahn der Münzen: erst wie ein schräger Ring um die Karte, zum Schluss richtet er sich zum Betrachter auf
    const tilt = 0.4 + 0.12 * Math.sin(s * 2) + 0.75 * gather, a0 = phase(s), rad = R * (1 - 0.2 * gather), lift = 0.62 * gather
    qRing.setFromAxisAngle(X, -Math.PI / 2 + tilt); qRing.premultiply(qa.setFromAxisAngle(OUT, -0.24 + 0.1 * Math.sin(s * 1.3)))
    let flying = 0
    for (let i = 0; i < COINS; i++) {
      const k = (s - leaves[i]!) / b.travel, lit = smooth(leaves[i]! - 0.16, leaves[i]!, s) * (1 - smooth(0, 0.2, k))
      const near = 1 - smooth(b.gather - 0.1, b.plunge, s)
      skin.u.uLit.value[i] = after > 0 ? 0 : lit * 0.95; skin.u.uHole.value[i] = after > 0 ? 0 : smooth(0, 0.14, k) * near
      if (k <= 0 || after > 0) { coins.setMatrixAt(i, m4.makeScale(0, 0, 0)); glints.size.setX(i, 0); glow.setX(i, 0); continue }
      if (!left[i]) {
        left[i] = true
        const n = ORDER.indexOf(i)
        audio.play('coin', { gain: 0.62 + n * 0.05, rate: 0.84 * 2 ** ([0, 2, 4, 7, 9, 11, 12][n]! / 12), pan: PLACES[i]!.x * 0.9 })
        loose.push(burst(fx, { at: world(PLACES[i]!), kind: 'spark', count: 9, color: [gold, pale], speed: [0.8, 2.6], spread: 0.8, dir: p.set(0, 1, 0).applyQuaternion(card.root.quaternion).clone(), gravity: 4, size: [0.03, 0.07], life: [0.2, 0.45] }))
      }
      const e = inOutSine(clamp(k)), pop = outCubic(clamp(k * 1.6)), a = a0 + (i / COINS) * TAU
      flying += clamp(k)
      p0.copy(PLACES[i]!).applyMatrix4(mesh.matrix); p1.copy(p0).addScaledVector(OUT, 0.62).addScaledVector(X, PLACES[i]!.x * 0.5)
      p2.set(Math.cos(a) * rad, 0, Math.sin(a) * rad).applyQuaternion(qRing); p2.y += lift
      // Bogen: aus der Karte heraus, dann in die Bahn. Beim Sturz genau zurück in den eigenen Platz
      p.set(0, 0, 0).addScaledVector(p0, (1 - e) ** 2).addScaledVector(p1, 2 * e * (1 - e)).addScaledVector(p2, e * e)
      if (plunge > 0) p.lerp(p0, plunge)
      const spin = s * 4.4 + i * 1.7
      qa.setFromAxisAngle(UP, Math.sin(spin) * 0.95).multiply(qb.setFromAxisAngle(X, -0.3 + 0.25 * Math.cos(spin * 0.8)))
      qc.copy(mesh.quaternion).slerp(qa, e * (1 - plunge)); qc.multiply(qb.setFromAxisAngle(X, -TAU * e))
      const r = COIN_R * lerp(1, 0.84, e * (1 - plunge)), thick = lerp(0.12, 1.15, pop) * (1 - 0.8 * plunge)
      p.addScaledVector(OUT, CARD_T / 2 + r * HALF * thick * (1 - e))
      coins.setMatrixAt(i, m4.compose(p, qc, s3.set(r, r * thick, r)))
      glow.setX(i, 0.12 + 0.8 * (1 - smooth(0, 0.7, k)) + 0.5 * gather)
      const flash = Math.sin(Math.PI * clamp(k / 0.42)) ** 2, wink = Math.max(0, Math.sin(spin * 1.0 + 0.6)) ** 24
      glints.pos.setXYZ(i, p.x + r * 0.35, p.y + 0.08, p.z - r * 0.4); glints.size.setX(i, card.root.scale.x * (0.95 * flash + 0.42 * wink * (1 - gather)))
    }
    coins.instanceMatrix.needsUpdate = glow.needsUpdate = glints.pos.needsUpdate = glints.size.needsUpdate = true
    glints.u.uScale.value = (stage.height * stage.renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(stage.rig.camera.fov / 2)))
    trail.mesh.quaternion.copy(qRing); trail.mesh.position.set(0, lift, 0); trail.mesh.scale.set(rad, 0.13, rad)
    trail.u.uPhase.value = a0; trail.u.uLength.value = 0.35 + 0.6 * smooth(b.first, b.gather, s)
    trail.u.uPower.value = after > 0 ? 0 : 0.85 * smooth(5.4, 7, flying) * (1 - plunge)
    trail.mesh.visible = trail.u.uPower.value > 0.01
    skin.back.visible = after > 0 && after < 0.25; skin.u.uTime.value = s; skin.u.uLiquid.value = flow; skin.u.uHeat.value = 0.55 + 0.3 * Math.sin(s * 9)
    const shine = after > 0.12 ? (after - 0.3) / 0.42 : s / 0.4
    skin.u.uSweep.value = -0.2 + 1.45 * shine; skin.u.uSheen.value = after > 0 ? 1.15 * (1 - flow) : 0.9
    rays.u.uTurn.value = s * 0.5; rays.u.uOpen.value = after > 0 ? lerp(0.55, 1, outCubic(clamp(after / 0.25))) : 0.55
    rays.u.uPower.value = after > 0 ? 1.05 * Math.exp(-2.1 * after) * (1 - smooth(0.7, 1, post)) : 0.1 * smooth(b.first, b.gather, s) + 0.14 * gather

    if (!dripped && s > b.first + 5 * b.gap) {
      dripped = true
      loose.push(burst(fx, { at: world(p.set(0, 0.02, CARD_H * 0.42)), kind: 'drop', count: 16, color: [hot('#ffb53a', 1), hot('#e8871c', 1)], speed: [0.05, 0.5], dir: new THREE.Vector3(0, -1, 0), spread: 0.5, gravity: 5, size: [0.03, 0.065], life: [0.5, 0.8], stagger: b.burst - s, area: new THREE.Vector3(CARD_W * 0.45, 0.05, 0.05), floor: 0.02 }))
    }
    if (!burned && after > 0) {
      burned = true; explode(); o.onBurst?.()
    }
  }
  /** Goldexplosion, Teilchen fliegen hinter und neben der Karte, damit sie frei bleibt */
  const explode = () => {
    at.copy(world(p.set(0, -0.4, 0)))
    const away = p.set(0, -1, 0).applyQuaternion(card.root.quaternion).clone(), size = card.root.scale.x, k = o.short ? 0.7 : 1
    loose.push(burst(fx, { at, kind: 'spark', count: 130 * k, color: [gold, gold, pale, deep], speed: [4, 10.5], dir: away, spread: 0.86, gravity: 5, drag: 1.6, size: [0.06, 0.17], life: [0.35, 0.95 * k], area: new THREE.Vector3(0.55, 0.45, 0.12) }))
    loose.push(burst(fx, { at, kind: 'glow', count: 90 * k, color: [gold, deep], intensity: 1.2, speed: [0.8, 3.8], dir: away, spread: 0.95, gravity: 0.7, drag: 1.5, size: [0.04, 0.11], life: o.short ? [0.4, 0.75] : [0.7, 1.4], area: new THREE.Vector3(0.6, 0.8, 0.3) }))
    loose.push(burst(fx, { at, kind: 'drop', count: 22 * k, color: [hot('#ffb53a', 1), hot('#e8871c', 1)], speed: [2.4, 5.6], dir: away, spread: 0.8, gravity: 9, size: [0.03, 0.075], life: [0.6 * k, k], floor: 0.02 }))
    loose.push(ring(fx, at, hot('#ffb545', 1), { size: 3.1 * size, dur: 0.55, width: 0.1, intensity: 0.55, facing: true }))
    if (o.rain !== 0) kit.rain.start(fx, at, p1.set(1, 0, 0).applyQuaternion(card.root.quaternion).clone(), new THREE.Vector3(0, 0, -1), o.rain ?? (o.short ? 26 : 50), wide)
  }
  const settled = clock.tween(b.end, (t) => frame(t * b.end)).then(() => {
    mesh.remove(skin.mesh, skin.back); skin.back.visible = false; card.root.remove(coins, rays.mesh, trail.mesh, glints.mesh); coins.count = 0; skin.u.uMap.value = null
    mesh.position.set(0, 0, 0); mesh.quaternion.identity(); mesh.scale.setScalar(1)
    card.bend(0); card.u.uTone.value = 1; card.u.uMelt.value = card.u.uGold.value = 0; card.u.uRim.value.setRGB(0, 0, 0)
  })
  return { settled, clear: settled.then(async () => { await Promise.all(loose) }) }
}
