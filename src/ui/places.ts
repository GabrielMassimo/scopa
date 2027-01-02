// Wo die 3D-Dinge auf dem Schirm liegen, damit sich Papier und Schrift daneben legen statt darüber.
// Gerechnet wird mit denselben Formeln wie im Spiel (Layout, framing), nur wenn sich Bildgröße oder Karten ändern.
import * as THREE from 'three'
import { handLift } from '../app/rim.ts'
import type { Pose } from '../cards/card.ts'
import { CARD_H, CARD_W } from '../cards/geometry.ts'
import { Layout } from '../cards/layout.ts'
import { lerp } from '../core/util.ts'
import { framing } from '../stage/camera.ts'

/** Fläche in Bildpunkten: links, oben, rechts, unten */
export interface Area { l: number; t: number; r: number; b: number }
export interface Places {
  w: number; h: number
  /** 0 Hochformat bis 1 Querformat */
  wide: number
  /** Tischkante beim Gegner (y) und Größe einer Einheit seines Bildes, der Kopf misst rund 100 zu jeder Seite */
  edge: number; unit: number
  /** Unterkante und rechter Rand der Tischkarten */
  below: number; right: number
  hand: Area
  /** Die angehobene Handkarte */
  raised: Area | null
  /** Dein Stapel, samt quer liegender Scopa-Karten */
  pile: Area
  /** Rest des Stapels beim Gegner, so hoch wie nach dem ersten Geben */
  deck: Area
  cup: Area
}
const join = (list: Area[]): Area => ({ l: Math.min(...list.map((a) => a.l)), t: Math.min(...list.map((a) => a.t)), r: Math.max(...list.map((a) => a.r)), b: Math.max(...list.map((a) => a.b)) })

/** `lying`: Karten auf dem Tisch, `held`: Handkarten, `picked`: welche davon angehoben ist */
export function places(w: number, h: number, lying: number, held: number, picked: number | null): Places {
  const f = framing(w / h), cam = new THREE.PerspectiveCamera(f.fov, w / h, 0.8, 90), layout = new Layout()
  cam.position.copy(f.pos); cam.lookAt(f.look); cam.updateMatrixWorld(); layout.aspect = w / h; layout.lift = handLift(h)
  const spot = (v: THREE.Vector3): Area => { v.project(cam); const x = (v.x * 0.5 + 0.5) * w, y = (0.5 - v.y * 0.5) * h; return { l: x, t: y, r: x, b: y } }
  const card = (p: Pose) => join([-1, 1].flatMap((x) => [-1, 1].map((z) => spot(new THREE.Vector3((x * CARD_W * p.scale) / 2, 0, (z * CARD_H * p.scale) / 2).applyQuaternion(p.quat).add(p.pos)))))
  const table = join(layout.table(Array.from({ length: Math.max(1, lying) }, (_, i) => i)).map(card)), hand = Array.from({ length: Math.max(1, held) }, (_, i) => layout.hand(0, Math.max(1, held), i)), lay = join(hand.map(card))
  let raised: Area | null = null
  if (picked !== null && hand[picked]) { const p = hand[picked]!; p.pos.y += lerp(0.5, 0.3, f.wide); p.pos.z -= lerp(0.55, 0, f.wide); p.scale *= 1.07; raised = card(p) } // wie in input.ts
  const cup = layout.espresso, half = layout.espressoSize / 2
  return {
    w, h, wide: f.wide, edge: h * f.horizon, unit: (h * f.horizon) / lerp(630, 545, f.wide), below: table.b, right: table.r, hand: lay, raised,
    pile: join([layout.pile(0, 0), layout.pile(0, 1, true)].map(card)), deck: join([layout.deck(0), layout.deck(29)].map(card)),
    cup: join([[-1, 0], [1, 0], [0, -1], [0, 1]].map(([x, z]) => spot(cup.clone().add(new THREE.Vector3(x! * half, 0, z! * half))))),
  }
}
