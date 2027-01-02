import * as THREE from 'three'
import { createAudio } from '../audio/audio.ts'
import { makeCards } from '../cards/card.ts'
import { Layout } from '../cards/layout.ts'
import { loadCardTextures } from '../cards/textures.ts'
import { countShadows, prepareCount, prepareLetters } from '../count/kit.ts'
import type { QualityLevel } from '../core/util.ts'
import type { Fx } from '../fx/context.ts'
import type { GuestId } from '../stage/salon/pictures.ts'
import { prepareFrames } from '../fx/lay/frame.ts'
import { warm } from '../fx/lay/kit.ts'
import { prepareScopa } from '../fx/scopa.ts'
import { showKit } from '../fx/scopa/kit.ts'
import { prepareSettebello } from '../fx/settebello.ts'
import { kitOf } from '../fx/settebello/kit.ts'
import type { PlaceId } from '../stage/places.ts'
import { Stage } from '../stage/stage.ts'
import { createWorld } from '../stage/world.ts'
import { Labels } from '../ui/labels.ts'
import { handLift, rim } from './rim.ts'

/** Kurz Luft holen, damit der Browser Bilder annimmt und die Ladeanzeige zeichnet */
const breathe = () => new Promise((ok) => setTimeout(ok))
/** Ladeanzeige: Raum, Kartenbilder, Effekte und Grafikspeicher laufen teils gleichzeitig */
const done = { room: 0, cards: 0, effects: 0, memory: 0 }
let show: (part: number) => void = () => {}
const report = (k: keyof typeof done, v: number) => { done[k] = v; show(0.05 + 0.2 * done.room + 0.3 * done.cards + 0.22 * done.effects + 0.2 * done.memory) }
/** Baut Bühne, Welt, Karten und Klang zusammen. Gemeinsam für Spiel und Labor. */
export async function setup(host: HTMLElement, level: QualityLevel, place: PlaceId, onProgress?: (part: number) => void): Promise<Fx> {
  const canvas = document.createElement('canvas'); canvas.className = 'stage'; host.prepend(canvas)
  const stage = new Stage(canvas, level)
  // Erst die Kartenbilder anfordern, dann den Raum bauen: So lädt das Handy, während es rechnet
  if (onProgress) show = onProgress
  const tex = loadCardTextures(stage.renderer, level === 'high', (p) => report('cards', p))
  report('room', 0); await breathe()
  let parts = 0
  const world = await createWorld(stage, place, () => { report('room', (++parts / 4) * 0.85); return breathe() })
  prepareLetters(); report('room', 1); await breathe()
  stage.scene.add(world.group)
  const cards = makeCards(tex, stage.clock), layout = new Layout()
  for (const c of cards) { c.root.position.set(0, -20, 0); stage.scene.add(c.root) }
  stage.clock.onTick((dt, t) => world.update(dt, t))
  stage.onResize((w, h) => { layout.aspect = w / h; layout.lift = handLift(h); world.layout(w / h) })
  // Bereitliegende Lichter für Effekte
  const lights = Array.from({ length: 2 }, () => { const l = new THREE.PointLight(0xffffff, 0, 14, 1.8); l.position.y = 3; stage.scene.add(l); return { l, own: Symbol('licht') } })
  let next = 0
  const light: Fx['light'] = (at, color, intensity, dur, distance = 14) => {
    const { l, own } = lights[next++ % lights.length]!
    stage.clock.cancel(own); l.position.copy(at); l.color.set(color); l.distance = distance
    return stage.clock.tween(dur, (t) => { l.intensity = intensity * (t < 0.12 ? t / 0.12 : (1 - (t - 0.12) / 0.88) ** 1.6) }, undefined, { owner: own }).then(() => { l.intensity = 0 })
  }
  // Bebt der Tisch, klirrt die Tasse
  const audio = createAudio(), jolt = world.jolt.bind(world)
  audio.setPlace(world.place); mark(world.place)
  world.jolt = (at, power) => { jolt(at, power); if (power >= 0.3) audio.play('cupRattle', { gain: 0.35 + 0.75 * Math.min(1, power), pan: -0.55, delay: 0.03 }) }
  const mood = world.mood.bind(world)
  world.mood = (level, dur = 0.5) => { mood(level, dur); rim.mood(level, dur) }
  return { stage, clock: stage.clock, cards, tex, layout, audio, world, labels: new Labels(stage, host), light }
}
/** Für die Farben der Schrift, die auf dem Tisch steht (css/hud.css) */
const mark = (place: PlaceId) => { document.documentElement.dataset.ort = place; rim.place(place) }
/** Wechselt den Ort. Bilder, Programme und Effekte kommen beim ersten Mal nach, erst danach ruft `now` den Umbau. `now` bekommt die Funktion, die ihn von einem Bild zum nächsten ausführt */
export async function travel(fx: Fx, place: PlaceId, now: (swap: () => void) => Promise<void> | void) {
  const { world, stage } = fx, { renderer, scene, rig, post } = stage
  if (!visited.has(place)) {
    const things = await world.fetch(place), group = new THREE.Group(), homes = things.map((t) => t.parent)
    if (homes.every((h) => !h)) {
      group.add(...things)
      const old = renderer.getRenderTarget(); renderer.setRenderTarget(post.target)
      const ready = renderer.compileAsync(group, rig.camera, scene); renderer.setRenderTarget(old)
      await ready; group.remove(...things)
    }
    for (const f of [prepareScopa, prepareSettebello]) { f(fx, place); await breathe() }
    visited.add(place)
  }
  await now(() => { world.show(place); showKit(place); fx.audio.setPlace(place); mark(place) })
}
const visited = new Set<PlaceId>()
/** Programme und Bauteile aller Effekte vorab anlegen, damit später nichts ruckelt */
export async function warmUp(fx: Fx, first: GuestId = 'turi') {
  if (!fx.world.guest.id) { await fx.world.guest.load(first); fx.world.guest.seat(first) }
  const { renderer, scene, rig, post } = fx.stage
  visited.add(fx.world.place)
  const steps = [prepareFrames, warm, prepareSettebello, prepareScopa, prepareCount]
  for (const [i, f] of steps.entries()) { f(fx); report('effects', (i + 1) / (steps.length + 1)); await breathe() }
  // Mit gesetztem Zielbild, sonst passt der Farbraum nicht und three übersetzt beim ersten Bild alles noch einmal
  const old = renderer.getRenderTarget()
  renderer.setRenderTarget(post.target)
  const ready = renderer.compileAsync(scene, rig.camera)
  renderer.setRenderTarget(old)
  await ready
  report('effects', 1)
  // Bilder auf die Grafikeinheit legen statt beim ersten Aufdecken
  await fx.tex.upload((p) => report('memory', p))
  // Einmal mit Münzen und Waage zeichnen: Ihre Schatten brauchen eigene Programme. Danach jedes Programm einmal abfragen, sonst wartet das Spiel beim ersten Auftritt
  const { coins } = kitOf(fx), n = coins.count, probe = countShadows()
  coins.count = 1; scene.add(coins, probe); fx.stage.stirred = true; fx.stage.step(0); coins.removeFromParent(); probe.removeFromParent(); coins.count = n; fx.stage.stirred = true
  const programs = (renderer.info.programs ?? []) as unknown as { isReady(): boolean; getUniforms(): unknown; getAttributes(): unknown }[]
  for (let i = 0; i < 60 && programs.some((p) => !p.isReady()); i++) await new Promise((ok) => setTimeout(ok, 50))
  for (const p of programs) { p.getUniforms(); p.getAttributes() }
}
