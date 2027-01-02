import * as THREE from 'three'
import type { CardView, Pose } from '../cards/card.ts'
import { CARD_H } from '../cards/geometry.ts'
import { rest } from '../cards/layout.ts'
import { outCubic } from '../core/ease.ts'
import { clamp, lerp, reducedMotion, rnd } from '../core/util.ts'
import type { Player } from '../game/types.ts'
import type { Fx } from './context.ts'
import { bell, drive, ease, expose, glide, panOf, sag, settle, TAU, turn, under, V, X, Y, Z } from './lay/motion.ts'

export interface DealStep { card: CardView; to: Pose; target: Player | 'tisch' }

// ---------- Mischen ----------
/** Abstand der Karten im Stapel, Versatz der Hälften, halbe Kartenlänge */
const GAP = 0.0165, OFF = 0.6, L = CARD_H / 2
/** Zeitplan in Sekunden, passend zum Klang `shuffle` (startet bei SOUND, läuft RATE-fach): Blättern, Brücke, zweimal Klopfen */
const SOUND = 0.18, RATE = 1.1, at = (s: number) => SOUND + s / RATE, RIFFLE = at(0.02), ARCH = at(0.62), FALL = at(0.78), KNOCK = at(1.22), HOME = at(1.4), END = HOME + 0.06
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion()
/** Karte verdeckt, lange Seite quer */
const ACROSS = new THREE.Quaternion().setFromAxisAngle(Y, Math.PI / 2).multiply(new THREE.Quaternion().setFromAxisAngle(Z, Math.PI))

/**
 * Neuer Stapel erscheint und wird gemischt (Beginn einer Handrunde). `poses` gehört zu `deck`.
 * Zwei Hälften strömen herbei, blättern ineinander, Brücke und Kaskade, bündig auf den Tisch, ab an den Platz. Gesamt 1,5 s.
 */
export async function shuffle(fx: Fx, deck: CardView[], poses: Pose[]): Promise<void> {
  for (const c of deck) c.halt()
  if (reducedMotion()) {
    fx.audio.play('shuffle', { gain: 0.7 })
    deck.forEach((c, i) => { if (c.root.position.y < -5) c.set({ ...poses[i]!, pos: poses[i]!.pos.clone().add(V(lerp(1.5, 2.6, fx.layout.wide), 0, lerp(0, 0.8, fx.layout.wide))) }) }) // von rechts über den Tisch, nicht über den Arm des Gegners
    await Promise.all(deck.map((c, i) => c.fly(poses[i]!, { dur: 0.5, ease: outCubic })))
    return
  }
  // Mitten auf dem Tisch und tief genug, damit der Gegner frei bleibt. Im Hochformat so klein, dass beide Hälften ins Bild passen
  const n = deck.length, { wide } = fx.layout, S = lerp(1.02, 1.25, wide), middle = V(0, 1.05, lerp(1.5, 1.05, wide)), G = { pos: V(), quat: new THREE.Quaternion() }
  let left = 0, right = 0
  // Jede Hälfte kommt als lockerer Stoß: wild gegeneinander verdreht, aber alle Karten gleich geneigt und übereinander, sonst schnitten sie sich
  const lean = [-1, 1].map((side) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0.16 * side, 0, 0.3 * side)))
  const list = deck.map((card, j) => {
    // Meist abwechselnd, manchmal rutschen zwei von einer Seite – wie bei echten Händen
    const side = (j % 2 === 0) !== rnd() < 0.12 ? -1 : 1, u = j / n
    const from = card.pose, off = from.pos.y < -5, held = side < 0 ? left++ : right++, tip = lean[side < 0 ? 0 : 1]!
    if (off) { from.pos.set(rnd(-0.45, 0.45), 0.045 * held, rnd(-0.7, 0.7)).applyQuaternion(tip).add(V(side * lerp(4.05, 7.95, wide), 0.75, 1.8)); from.quat.setFromAxisAngle(Y, Math.PI / 2 + rnd(-1.1, 1.1)).multiply(q0.setFromAxisAngle(Z, Math.PI)).premultiply(tip); from.scale = 0.8 }
    return { card, j, side, from, held, late: 0.1 * u, drop: RIFFLE + (0.6 / RATE) * (u + 0.05 * Math.sin(u * TAU)), fall: FALL + (0.26 / RATE) * u ** 0.8, dx: rnd(-0.05, 0.05), dz: rnd(-0.035, 0.035), pos: V(), quat: new THREE.Quaternion() }
  })
  const p = V(), up = V()
  /** Lage im Stapelraum: x quer, y Stapelhöhe. Rückgabe: Krümmung, + heißt Enden hoch */
  const riffle = (e: (typeof list)[number], t: number, q: THREE.Quaternion) => {
    if (t < ARCH) {
      const f = clamp((t - e.drop) / 0.08), down = f * f, a = 0.4 * (1 - down), hold = 1 - down
      p.set(-(OFF + L) + Math.cos(a) * L, lerp(e.held * GAP * 1.15 + 0.03, e.j * GAP, down) + Math.sin(a) * L + 0.12 * hold, 0); p.x *= -e.side
      q.setFromAxisAngle(Z, -e.side * a).multiply(q0.setFromAxisAngle(Y, e.side * 0.1)).multiply(ACROSS)
      return 0.6 * hold - 0.25 * Math.sin(Math.PI * f) * hold
    }
    // Brücke: alle Karten auf einem Bogen, dann fallen sie von unten nach oben flach ineinander
    const f = clamp((t - e.fall) / 0.085), k = 0.66 * ease(t, ARCH, FALL + 0.02) * (1 - f * f) + 1e-4, s = e.side * OFF * (1 - ease(t, ARCH + 0.06, e.fall + 0.09)), ends = (1 - Math.cos(k * (Math.abs(s) + L))) / k
    p.set(Math.sin(k * s) / k + e.dx * f, (Math.cos(k * s) - 1) / k + ends, e.dz * f); up.set(Math.sin(k * s), Math.cos(k * s), 0); p.addScaledVector(up, e.j * GAP)
    q.setFromAxisAngle(Z, -k * s).multiply(q0.setFromAxisAngle(Y, e.side * 0.1 * (1 - ease(t, ARCH, FALL)))).multiply(ACROSS)
    return -k
  }
  // Der Klang bringt Blättern und Klopfen in einem Stück mit
  void fx.clock.wait(SOUND).then(() => fx.audio.play('shuffle', { rate: RATE }))
  await fx.clock.tween(END, (all) => {
    const t = all * END
    // Der ganze Stapel: geneigt, damit man das Blättern von der Seite sieht, dann flach und bündig auf den Marmor gesetzt
    const down = ease(t, KNOCK - 0.16, KNOCK), square = ease(t, KNOCK - 0.1, KNOCK)
    G.pos.copy(middle); G.pos.y = lerp(middle.y + 0.05 * Math.sin(t * 5), 0.02, down * down)
    G.quat.setFromAxisAngle(X, lerp(-0.62, 0, down)).multiply(q1.setFromAxisAngle(Y, 0.14 - 0.14 * ease(t, 0.2, KNOCK)))
    for (const e of list) {
      let bend = riffle(e, Math.min(t, KNOCK), e.quat), scale = S
      p.x *= 1 - square; p.z *= 1 - square
      e.pos.copy(p).multiplyScalar(S).applyQuaternion(G.quat).add(G.pos); e.quat.premultiply(G.quat)
      const into = clamp((t - e.late) / 0.25)
      if (into < 1) {
        const h = 1 - (1 - into) ** 2.4; e.pos.lerpVectors(e.from.pos, e.pos, h); e.pos.y += 0.5 * Math.sin(Math.PI * into); q1.copy(e.from.quat).slerp(e.quat, ease(into, 0, 0.85)); e.quat.copy(q1); scale = lerp(e.from.scale, S, h); bend *= ease(into, 0.6, 1) // gebogen erst, wenn sie gleich ausgerichtet sind
      }
      if (t > KNOCK) {
        // Ab an den Platz: obere Karten eilen etwas voraus, darum zieht sich der Stapel wie ein Tuch
        const to = poses[e.j]!, u = clamp((t - KNOCK - 0.03 * (1 - e.j / n)) / (HOME - KNOCK - 0.03)), h = u * u * (2.2 - 1.2 * u)
        e.pos.lerp(to.pos, h); e.pos.y += 0.3 * Math.sin(Math.PI * u); e.quat.slerp(to.quat, ease(u, 0, 0.92)); scale = lerp(S, to.scale, h); bend = -0.3 * Math.sin(Math.PI * u)
        if (t > HOME) { e.pos.copy(to.pos); e.pos.y += 0.03 * (e.j / n) * Math.sin(Math.PI * clamp((t - HOME) / (END - HOME))); e.quat.copy(to.quat); bend = 0; scale = to.scale }
      }
      e.card.root.position.copy(e.pos); e.card.root.quaternion.copy(e.quat); e.card.root.scale.setScalar(scale); e.card.bend(-bend); expose(fx, e.card)
    }
  })
  deck.forEach((c, i) => { c.set(poses[i]!); c.calm() })
}

// ---------- Geben ----------
/** Eine Karte schnalzt vom Stapel und segelt flach drehend an ihren Platz. `open`: dreht sich dabei auf die Bildseite */
function sail(fx: Fx, card: CardView, to: Pose, dur: number, o: { arc: number; side: number; turns: number; open?: boolean }) {
  const a = card.pose, along = V().subVectors(to.pos, a.pos), cross = V(-along.z, 0, along.x).normalize(), goal = o.open ? under(to).quat : to.quat
  return drive(fx, card, dur, (t, b) => {
    // Erst abgestreift und gebogen, dann schießt sie los und gleitet aus
    const u = clamp((t - 0.1) / 0.9), h = 0.05 * ease(t, 0, 0.12) + 0.95 * (1 - (1 - u) ** 2.3)
    b.pos.lerpVectors(a.pos, to.pos, h).addScaledVector(cross, o.side * Math.sin(Math.PI * h)); b.pos.y = lerp(a.pos.y, to.pos.y, h) + o.arc * Math.sin(Math.PI * h ** 0.85) + 0.1 * Math.sin(Math.PI * clamp(t / 0.2))
    b.quat.copy(a.quat).slerp(goal, ease(t, 0.12, 0.85)); if (o.turns) turn(b.quat, Y, o.turns * TAU * (1 - (1 - u) ** 2)); if (o.open) turn(b.quat, Z, -Math.PI * ease(t, 0.2, 0.84))
    b.scale = lerp(a.scale, to.scale, ease(t, 0.1, 0.8)); b.bend = -0.95 * Math.sin(Math.PI * clamp(t / 0.32)) + 0.45 * Math.sin(Math.PI * clamp((t - 0.3) / 0.7))
    // Auf der Kante braucht sie Platz nach unten, sonst taucht sie in den Tisch. Kurz vor dem Ziel federn die Enden schon
    if (o.open) { b.pos.y = Math.max(b.pos.y, rest + 0.03 * (1 - t) + sag(b.quat, b.scale)); b.bend = Math.max(b.bend, 0.4 * ease(t, 0.6, 1)) }
  })
}
/** Karten geben, eine nach der anderen in dieser Reihenfolge. Erstes Geben 1,3 s, später 1,1 s. */
export async function deal(fx: Fx, steps: DealStep[]): Promise<void> {
  for (const s of steps) s.card.halt()
  if (reducedMotion()) {
    await Promise.all(steps.map(async (s, i) => { await fx.clock.wait(i * 0.07); fx.audio.play('deal', { pan: panOf(s.to.pos), gain: 0.7 }); await glide(fx, s.card, s.to); s.card.calm() }))
    return
  }
  const mine = steps.filter((s) => s.target === 0), STEP = steps.length > 6 ? 0.08 : 0.09, FLY = 0.37
  const center = mine.reduce((v, s) => v.addScaledVector(s.to.pos, 1 / mine.length), V()), lastMine = Math.max(0, ...mine.map((s) => steps.indexOf(s))) * STEP + FLY
  let open = 0
  await Promise.all(steps.map(async (s, i) => {
    const { card, to, target } = s, start = i * STEP, k = target === 'tisch' ? open++ : mine.indexOf(s)
    await fx.clock.wait(start)
    // Der Klang schnalzt erst und kommt 0,13 s später auf
    void fx.clock.wait(FLY - 0.14).then(() => fx.audio.play('deal', { pan: panOf(to.pos), gain: target === 1 ? 0.7 : 1 }))
    if (target === 1) {
      // Erst knapp darüber ausgerichtet, dann abgelegt: So dreht sie sich nicht durch die Nachbarin hindurch
      await sail(fx, card, { ...to, pos: to.pos.clone().add(V(0, 0.07, 0)) }, FLY, { arc: 0.45, side: 0.3, turns: 1 })
      await drive(fx, card, 0.12, (t, b) => { b.pos.copy(to.pos); b.pos.y += 0.07 * (1 - ease(t, 0, 0.7)); b.quat.copy(to.quat); b.scale = to.scale; b.bend = 0.3 * (1 - t) * Math.sin(Math.PI * clamp(t * 1.6)) })
    } else if (target === 'tisch') {
      // Breit schwingt sie zum Spieler hin aus, sonst streift sie die Karten des Gegners
      const w = fx.layout.wide; await sail(fx, card, to, FLY, { arc: lerp(0.75, 0.9, w), side: lerp(0.3 - k * 0.25, -0.5 - k * 0.1, w), turns: 1, open: true })
      await settle(fx, card, to, { tilt: 0, flex: 0.4 })
    } else {
      // Erst verdeckt auf einen Haufen vor dem Spieler, dann fächert die Hand auf: die oberste Karte zuerst nach rechts, die unterste zuletzt nach links
      const heap = under(mine[mine.length >> 1]!.to), out = V(0, -1, 0).applyQuaternion(heap.quat); heap.pos.copy(center).addScaledVector(out, k * 0.05); heap.pos.y -= 0.12; turn(heap.quat, Y, (k - 1) * 0.07)
      const over: Pose = { ...heap, pos: heap.pos.clone().addScaledVector(out, 0.5) }, DROP = 0.06
      await sail(fx, card, over, FLY - DROP, { arc: 1.1, side: -0.45 + k * 0.18, turns: 1 })
      await drive(fx, card, DROP, (t, b) => { b.pos.lerpVectors(over.pos, heap.pos, t * t); b.quat.copy(heap.quat); b.scale = heap.scale })
      await fx.clock.wait(lastMine + 0.02 + (mine.length - 1 - k) * 0.045 - start - FLY)
      if (k === mine.length - 1) fx.audio.play('cardSlide', { gain: 0.9 })
      const a = card.pose
      await drive(fx, card, 0.32, (t, b) => {
        const h = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2
        b.pos.lerpVectors(a.pos, to.pos, h); b.pos.y += 0.5 * bell(t); b.quat.copy(to.quat); turn(b.quat, Z, Math.PI * (1 - ease(t, 0.08, 0.82))); b.scale = to.scale
        b.dir = Math.PI / 2; b.bend = 0.75 * Math.sin(Math.PI * t)
      })
    }
    card.set(to); card.calm()
  }))
}
