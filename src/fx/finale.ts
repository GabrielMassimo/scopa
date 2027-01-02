// Ende der Partie. Sieg: Feuerwerk über dem Ätna oder über dem Hafen, die Karten regnen zum Rad auf den Tisch, davor steht „Vittoria!". Niederlage: kurz und würdig.
import * as THREE from 'three'
import { type CardView, keepAbove } from '../cards/card.ts'
import { rest } from '../cards/layout.ts'
import { Fireworks } from '../count/fireworks.ts'
import { Board, SNIPS, Stand, V } from '../count/kit.ts'
import { word } from '../count/letters.ts'
import { CREAM, INK, type LetterStyle, OCHRE, RED } from '../count/paint.ts'
import { star } from '../count/props.ts'
import { inBack, inCubic, inOutCubic, inOutSine, inQuad, outBack, outCubic } from '../core/ease.ts'
import { clamp, lerp, reducedMotion, rnd, smooth } from '../core/util.ts'
import { type Player, rankOf } from '../game/types.ts'
import { framing } from '../stage/camera.ts'
import type { PlaceId } from '../stage/places.ts'
import type { Fx } from './context.ts'
import { sag } from './lay/motion.ts'
import { burst } from './particles.ts'

const TAU = Math.PI * 2, Y = V(0, 1, 0), Z = V(0, 0, 1)
/** Raketen: Start in Sekunden, Ort im Bildraum, Größe. Im Café stehen sie im Fenster */
const ROCKETS = [[0.62, 745, 118, 1], [1.12, 868, 96, 0.9], [1.6, 792, 74, 0.8], [2.02, 800, 122, 1.35], [2.72, 726, 86, 0.8], [3.18, 872, 128, 1], [3.7, 770, 96, 1.1], [4.2, 850, 80, 0.85]] as const
/** Am Hafen ist der ganze Himmel frei: dieselben Sekunden, rings um den Gegner. Erst Hochformat, dann Querformat */
const OPEN = [[[318, 56, 1.35], [700, 36, 1.35], [430, -8, 1.1], [512, 40, 2.6], [312, 26, 1.2], [716, 74, 1.4], [600, -6, 1.5], [356, 60, 1.3]], [[200, 118, 1.1], [850, 108, 1.1], [-60, 128, 1], [512, 140, 2.2], [1080, 118, 1.1], [296, 108, 1], [760, 110, 1.2], [1190, 130, 1]]] as const
/** Was am Ende je Ort anders aussieht: Lettern, Zackenschild, Papierschnipsel, Raketen */
const LOOK: Record<PlaceId, { word: LetterStyle; star: readonly [string, string, string]; snips: THREE.Color[]; rockets: readonly (readonly [string, string])[] }> = {
  caffe: { word: 'creme', star: [INK, RED, CREAM], snips: SNIPS, rockets: [[RED, CREAM], [OCHRE, CREAM], [CREAM, OCHRE], ['#4E9A8A', CREAM]] },
  porto: { word: 'meer', star: ['#0E1A2B', '#E2553D', CREAM], snips: ['#EAF6EC', '#E2553D', '#F2C230', '#35B7AE'].map((c) => new THREE.Color(c)), rockets: [['#E8543A', '#F6C83A'], ['#F6C83A', '#F3F7E6'], ['#F3F7E6', '#3FC4B6'], ['#3FC4B6', '#F3F7E6']] },
}
/** Karte unter den Tisch, Aussehen auf Anfang */
function stow(c: CardView) { c.halt(); c.calm(); c.mesh.position.set(0, 0, 0); c.mesh.rotation.set(0, 0, 0); c.root.position.set(0, -20, 0); c.root.quaternion.identity(); c.root.scale.setScalar(1) }

/** Ende der Partie. `winner` 0 = Mensch hat gewonnen. Danach liegt keine Karte mehr auf dem Tisch und die Oberfläche zeigt das Ergebnis. */
export async function finale(fx: Fx, winner: Player): Promise<void> {
  const own = new THREE.Group(), wide = fx.stage.width > fx.stage.height * 0.95
  fx.clock.scale = 1; for (const c of fx.cards) stow(c); fx.stage.scene.add(own)
  // Der Sieg läuft im Takt seiner Musik
  try { await (winner === 0 ? fx.clock.onTheBeat(() => triumph(fx, own, wide, reducedMotion())) : defeat(fx, own, wide, reducedMotion())) } finally {
    for (const c of fx.cards) stow(c)
    own.removeFromParent(); fx.clock.scale = 1; fx.stage.post.reset(); fx.world.guest.think(false); fx.world.mood(1, 0.4)
  }
}
/** Schriftzug in Bildpunkten `width` breit, steht bei (x, y) aufrecht zur Kamera. `high` ist die Höhe über dem Tisch, im Bild sieht man sie nicht */
function lettering(board: Board, own: THREE.Group, text: string, x: number, y: number, width: number, arch: number, style: LetterStyle, high = 0.9) {
  const at = board.ground(x, y, high), stand = new Stand(board, at, 0), hold = new THREE.Group(), w = word(text, style, { arch, gap: 0.03 }), size = width / w.userData.wide / board.px(at)
  hold.position.copy(at); hold.quaternion.copy(stand.quat); w.scale.setScalar(size); hold.add(w); own.add(hold)
  return { at, stand, size, hold, wide: w.userData.wide as number, letters: w.children as THREE.Mesh[] }
}

async function triumph(fx: Fx, own: THREE.Group, wide: boolean, calm: boolean) {
  const { clock, stage, world, audio, cards } = fx, { rig } = stage, { guest } = world, w = stage.width, h = stage.height, f = framing(rig.aspect), look = LOOK[world.place]
  // Kamera rückt parallel ans Fenster heran, Gesicht und Ätna stehen nebeneinander über dem Tisch. Am Hafen bleibt sie in der Mitte
  const shot = calm ? rig.shotFor('spiel') : rig.closer(rig.shotFor('spiel'), wide ? 1.26 : 1.32, wide ? 0.5 : 0.47, world.rocket ? 0 : (wide ? 95 : 168) * f.unit), board = new Board(shot, w, h)
  const y0 = h * (calm ? (wide ? 0.72 : 0.68) : wide ? 0.77 : 0.735), hub = board.ground(w / 2, y0), R = (wide ? h * 0.33 : Math.min(w * 0.53, h * 0.245)) / board.px(hub), s = R * 0.5
  // So hoch, dass auch die unteren Zacken des Sterns über den hüpfenden Karten bleiben, sonst steckt er im Rad
  const text = lettering(board, own, 'Vittoria!', w / 2, y0, wide ? Math.min(w * 0.58, h * 1.05) : w * 0.93, 0.2, look.word, rest + 0.12 * R + 0.55 + R * 0.92 * board.up.y)
  text.hold.visible = false
  guest.react('schock', 3.1); world.mood(calm ? 0.55 : 0.24, 0.4)
  // Kartenrosette: außen die zwölf Figuren im Wechsel mit Rückseiten, innen Sechsen und Siebenen. Jede Karte liegt leicht gekippt auf der vorigen, so schließt sich der Kreis
  const wheel = { turn: 0, wide: 1, hop: -1, tone: 1.25 }, kings = cards.filter((c) => rankOf(c.id) > 7), low = cards.filter((c) => rankOf(c.id) === 7 || rankOf(c.id) === 6), backs = cards.filter((c) => !kings.includes(c) && !low.includes(c))
  const places = [...Array(24).keys()].map((i) => ({ c: i % 2 ? backs[i >> 1]! : kings[((i >> 1) % 4) * 3 + (i >> 3)]!, a: i / 24, back: i % 2 > 0, out: true })).concat([...Array(16).keys()].map((i) => ({ c: i % 2 ? backs[12 + (i >> 1)]! : low[i >> 1]!, a: (i + 0.5) / 16, back: i % 2 > 0, out: false })))
  // Jede Karte fällt schon oben dort los, wo sie im Rad hingehört: So kommen sie einander in der Luft nicht in die Quere
  const drops = places.map((p, i) => ({ ...p, a: p.a * TAU, t0: 0.72 + (p.out ? (i * 7) % 24 : 24 + ((i * 5) % 16)) * 0.028 + rnd(0, 0.03), from: board.ground(w / 2 + (Math.sin(p.a * TAU) * 0.7 + rnd(-0.08, 0.08)) * w, -h * 0.1, 2.4 - Math.cos(p.a * TAU) * 0.9 + rnd(-0.2, 0.2)), axis: V(rnd(-1, 1), rnd(-0.3, 0.3), rnd(-1, 1)).normalize(), rolls: rnd(0.8, 1.9) * (i & 1 ? 1 : -1), sway: rnd(0, TAU), down: false }))
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), to = V()
  /** Karte im Rad, `t` von 0 (oben außer Sicht) bis 1 (liegt). Sie segelt erst heran und fällt dann; kurz vorher hat sie ausgetaumelt und kommt flach auf */
  const lay = (d: (typeof drops)[number], t: number) => {
    const a = d.a + wheel.turn * (d.out ? 1 : -1), size = d.out ? s : s * 0.84, r = (d.out ? R - 0.81 * size : R * 0.76 - 0.81 * size) * wheel.wide, i = d.a / TAU, tilt = 0.07, hop = wheel.hop < 0 ? 0 : Math.max(0, Math.sin(Math.PI * clamp((wheel.hop - i * 0.35) / 0.4))) * 0.4
    to.set(hub.x + Math.sin(a) * r, rest + (d.out ? 0.04 : 0.12) * R + hop, hub.z - Math.cos(a) * r); q.setFromAxisAngle(Y, -a).multiply(q2.setFromAxisAngle(Z, d.back ? Math.PI - tilt : -tilt))
    const r0 = d.c.root, near = 1 - (1 - t) ** 1.7, floor = to.y - sag(q, size) + 0.05 * (1 - t)
    r0.position.lerpVectors(d.from, to, near); r0.position.y = lerp(d.from.y, to.y, t ** 2.2); r0.position.x += Math.sin(d.sway + near * 5) * 0.5 * (1 - near)
    if (t < 1) q.multiply(q2.setFromAxisAngle(d.axis, d.rolls * TAU * (1 - smooth(-0.5, 0.88, t))))
    r0.quaternion.copy(q); r0.scale.setScalar(size * lerp(0.7, 1, near)); d.c.bend(0.35 * (1 - t)); d.c.u.uTone.value = wheel.tone
    if (t < 1) keepAbove(r0, floor)
  }
  if (calm) {
    wheel.tone = 0.72; for (const d of drops) lay(d, 1)
    text.hold.visible = true; text.hold.rotateZ(0.05); world.erupt(0.6); audio.music('aus'); audio.stop('scopaHit'); clock.sync(); audio.play('winTheme'); audio.music('finale')
    await clock.wait(1.6); guest.react('freut', 2); await clock.wait(1.6); text.hold.removeFromParent(); return
  }

  const sky = new Fireworks(fx); let now = 0
  const rain = clock.onTick((dt) => {
    now += dt
    for (const d of drops) {
      const t = (now - d.t0) / 0.62; if (t < 0) continue
      if (t >= 1 && !d.down) { d.down = true; if (d.back) audio.play('cardLand', { gain: 0.45, rate: rnd(0.9, 1.2), pan: rnd(-0.5, 0.5) }) }
      lay(d, clamp(t))
    }
  })
  /** Rakete samt farbigem Schein auf dem Tisch */
  const shoot = async (x: number, y: number, size: number, k: number) => { const [c, tip] = look.rockets[k % 4]!; await sky.shoot(x, y, size, c, tip); void fx.light(board.ground(w * 0.6, h * 0.52, 2.5), c, 5 * size, 0.6, 9) }
  try {
    audio.music('aus'); audio.stop('scopaHit'); clock.sync(); audio.play('winOpen'); audio.play('heartbeat', { gain: 1.1 }); audio.play('scopaCharge', { gain: 0.5, rate: 1.4 })
    void rig.move(shot, 0.8, inOutCubic)
    void clock.wait(0.4).then(() => { world.erupt(0.75); audio.play('eruption', { gain: 0.6 }) })
    ROCKETS.forEach(([at, ...spot], i) => { const [x, y, size] = world.rocket ? OPEN[wide ? 1 : 0]![i]! : spot; void clock.wait(at).then(() => shoot(x, y, size, i)) })
    // Der Schriftzug schlägt mitten ins Rad
    await clock.wait(2.24)
    const up = board.out, hit = star(true, look.star), base = text.hold.position.clone(), low = board.ground(w / 2, y0, 0.9), turn = 0.05
    text.hold.visible = true; audio.play('whoosh', { gain: 0.9, rate: 0.8 })
    await clock.tween(0.24, (t) => { text.hold.position.copy(base).addScaledVector(up, 5.5 * (1 - inQuad(t))); text.hold.rotation.set(0, 0, 0); text.hold.quaternion.copy(text.stand.quat).multiply(q.setFromAxisAngle(Z, turn + 0.3 * (1 - t))) })
    text.hold.position.copy(base)
    // Jetzt schon die Festmusik bestellen: Sie setzt genau auf dem letzten Schlag ein, auch wenn das Bild unterwegs hängt
    clock.sync(); audio.play('winTheme'); audio.music('finale'); audio.play('scopaHit', { gain: 0.7 })
    world.jolt(hub, 0.9); rig.shake(0.55); world.mood(0.5, 0.15)
    own.add(hit); hit.position.copy(base).addScaledVector(up, -0.1).addScaledVector(board.up, (R * 0.05 * board.px(low)) / board.px(base)); hit.children[2]!.visible = false; hit.quaternion.copy(text.hold.quaternion) // ohne hellen Kern, davor stehen helle Lettern
    // Der Stern bleibt als Schild hinter dem Wort stehen, das Rad tritt zurück: So ist es auf den bunten Karten gut zu lesen
    const half = (text.size * text.wide) / 2, tall = (R * (wide ? 0.6 : 0.74) * board.px(low)) / board.px(base), plate = (k: number) => { const z = Math.max(0.001, k); hit.scale.set(z * half * 1.12, z * tall, 1) }
    void clock.tween(0.45, (t) => { plate(1.12 * outBack(t)); wheel.tone = lerp(1.25, 0.74, t) })
    void burst(fx, { at: low.clone().addScaledVector(up, -0.6), area: V(R * 1.1, 0.1, R * 0.3), kind: 'chip', color: look.snips, count: 80, speed: [5, 11], dir: V(0, 1, -0.1), spread: 0.8, gravity: 4.5, drag: 1, size: [0.1, 0.22], life: [1.2, 2.4], floor: 0.03 })
    void clock.tween(0.75, (t) => { wheel.hop = t * 0.75 }).then(() => { wheel.hop = -1 })
    clock.scale = 0.05; await clock.wait(0.1, { real: true }); clock.scale = 1
    // Stehen lassen: Rad dreht gemächlich, Lettern tanzen eine Welle, der Gegner zieht im Geist die Mütze
    void clock.wait(0.75).then(() => { guest.reach(); guest.react('ruhe', 0.5) }); void clock.wait(1.2).then(() => { guest.reach(); guest.react('freut', 2.4) })
    await clock.tween(2.3, (t) => {
      const sec = t * 2.3; wheel.turn = 0.34 * inOutSine(t)
      text.letters.forEach((m, i) => { const home = m.userData.home as THREE.Vector3, k = clamp((sec - 0.5 - i * 0.07) / 0.42), j = clamp((sec - 1.45 - i * 0.07) / 0.42); m.position.y = home.y + 0.3 * (Math.sin(Math.PI * k) + 0.7 * Math.sin(Math.PI * j)) })
    })
    // Abgang: Das Rad wirbelt auseinander, der Schriftzug kippt weg, zurück an den Tisch
    audio.play('whoosh', { gain: 0.7, rate: 0.9 }); const from = wheel.turn
    void rig.home(0.75)
    await Promise.all([
      // Es wirbelt weiter, bis auch die letzte Karte aus dem Bild ist, sonst blieben am Ende welche vor dem Gegner in der Luft stehen
      clock.tween(0.78, (t) => { const k = t * 1.258; wheel.turn = from + inCubic(k) * 3; wheel.wide = 1 + inCubic(k) * 7.6; wheel.tone = lerp(0.74, 1.1, clamp(k)) }),
      clock.tween(0.32, (t) => plate(1.12 * (1 - inBack(t)))).then(() => hit.removeFromParent()),
      // Erst holt er vor dem Stern nach oben aus, dann geht es waagerecht über den Tisch zum Spieler hin aus dem Bild: schräg nach unten würde die Platte ihn verschlucken. Seitlich bleibt er mit der Kamera in der Mitte
      clock.tween(0.5, (t) => { const e = inBack(t); own.position.x = rig.shot.pos.x - shot.pos.x; text.hold.position.copy(base).addScaledVector(board.up, Math.max(0, -e) * 6); text.hold.position.z += Math.max(0, e) * 6.6 }),
    ])
  } finally { rain(); sky.dispose(); void rig.home(0.3) }
}

async function defeat(fx: Fx, own: THREE.Group, wide: boolean, calm: boolean) {
  const { clock, stage, world, audio, cards } = fx, { rig } = stage, { guest } = world, w = stage.width, h = stage.height, home = rig.shotFor('spiel'), board = new Board(home, w, h)
  const text = lettering(board, own, 'Peccato!', w / 2, h * (wide ? 0.7 : 0.62), wide ? Math.min(w * 0.44, h * 0.8) : w * 0.8, 0, LOOK[world.place].word, 1.25), base = text.letters.map((m) => (m.userData.home as THREE.Vector3).clone())
  // Vom Zielband der Auszählung hallt noch ein Akkord in Dur nach
  audio.stop('scopaHit'); world.mood(0.34, 0.6); audio.play('loseCadence'); guest.react('freut', 1.9)
  if (calm) { await clock.wait(1.7); guest.reach(); guest.react('ruhe', 1); await clock.wait(1.1); return }
  void rig.move(rig.closer(home, 1.08, (wide ? 0.41 : 0.36) * 1.08), 2.7, inOutSine)
  // Seine Karten schieben sich unter den Händen hervor, rutschen über den Marmor und über die vordere Kante. Am Hafen nimmt eine Welle sie mit, sie treiben obenauf
  const afloat = !!world.wash; if (world.wash) { world.wash(2.9); audio.play('whoosh', { gain: 0.6, rate: 0.55 }) }
  const slides = cards.filter((_, i) => i % 3 === 1).map((c, i) => { const x = clamp(((i * 5) % 14) / 6.5 - 1 + rnd(-0.12, 0.12), -1, 1); return { c, t0: 0.1 + i * 0.085, x0: x * 0.5, x1: x * (wide ? 5 : 2.2), yaw: rnd(-0.5, 0.5), spin: rnd(-1.1, 1.1), y: rest + i * (afloat ? 0.015 : 0.006) } })
  const z0 = board.ground(w / 2, h * (wide ? 0.42 : 0.37)).z, z1 = board.ground(w / 2, h * 1.16).z, q = new THREE.Quaternion(), slope = V(0.8, 0, -0.6); let now = 0
  audio.play('cardSlide', { gain: 0.8, rate: 0.7, delay: 0.1 }); audio.play('cardSlide', { gain: 0.6, rate: 0.6, delay: 0.7 })
  const off = clock.onTick((dt) => {
    now += dt
    for (const d of slides) { const t = clamp((now - d.t0) / 1.5); if (!t) continue; const k = lerp(t, t * t, 0.45), x = lerp(d.x0, d.x1, k), z = lerp(z0, z1, k)
      // Obenauf schaukeln alle auf derselben Welle, sonst schnitten sich die übereinanderliegenden
      const wave = now * 5 - x * 0.6 - z * 0.8; d.c.root.position.set(x, d.y + (afloat ? 0.07 + 0.03 * Math.sin(wave) : 0), z); d.c.root.quaternion.setFromAxisAngle(Y, d.yaw + d.spin * k); if (afloat) d.c.root.quaternion.premultiply(q.setFromAxisAngle(slope, 0.03 * Math.cos(wave))); d.c.root.scale.setScalar(outCubic(clamp(t * 5))) }
  })
  try {
    // Lettern klappen eine nach der anderen vom Tisch auf
    await clock.tween(2.75, (t) => {
      const sec = t * 2.75
      text.letters.forEach((m, i) => { const k = clamp((sec - 0.4 - i * 0.08) / 0.5), a = (1 - outBack(k)) * -1.5, y = base[i]!.y; m.visible = k > 0; m.position.set(base[i]!.x, y - 0.5 + 0.5 * Math.cos(a), 0.5 * Math.sin(a)); m.rotation.x = a })
    })
    guest.reach()
    await clock.tween(0.45, (t) => { text.hold.position.copy(text.at); text.hold.position.z += inCubic(t) * 7.8 }) // über den Tisch hinweg, nicht hinein
  } finally { off(); void rig.home(0.5) }
}
