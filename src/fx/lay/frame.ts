// Gezeichneter Rand um eine Karte: ein farbiges Blatt mit Tuschekante, das hinter der Karte hervorkommt.
import * as THREE from 'three'
import type { CardView } from '../../cards/card.ts'
import { CARD_H, CARD_T, CARD_W } from '../../cards/geometry.ts'
import { outBack, outCubic } from '../../core/ease.ts'
import { lerp, reducedMotion } from '../../core/util.ts'
import type { Fx } from '../context.ts'

/** `nimmt`: diese Karte wird genommen. `geht`: ginge auch, ist aber nicht gewählt. */
export type FrameKind = 'nimmt' | 'geht'
const paint = (c: string) => new THREE.MeshBasicMaterial({ color: c })
const INK = paint('#2a130b'), COLOR: Record<FrameKind, THREE.Material> = { nimmt: paint('#c5200e'), geht: paint('#d9971f') }

/** Abgerundetes Blatt, ringsum `grow` größer als die Karte, von Hand gezogen: Die Breite schwankt ein wenig */
function sheet(grow: number, y: number, phase: number) {
  const pts: number[] = [0, y, 0], idx: number[] = [], r = 0.075, n = 14, w = CARD_W / 2 - r, h = CARD_H / 2 - r
  const put = (x: number, z: number, nx: number, nz: number) => { const a = Math.atan2(z, x), d = r + grow * (1 + 0.16 * Math.sin(a * 3 + phase) + 0.1 * Math.sin(a * 7 + phase * 2.3)); pts.push(x + nx * d, y, z + nz * d) }
  for (let c = 0; c < 4; c++) {
    const sx = c === 0 || c === 3 ? 1 : -1, sz = c < 2 ? 1 : -1, from = (c * Math.PI) / 2
    for (let i = 0; i <= n; i++) { const a = from + (i / n) * (Math.PI / 2); put(sx * w, sz * h, Math.cos(a), Math.sin(a)) }
    // Gerade Seite bis zur nächsten Ecke
    const a = from + Math.PI / 2, ex = c === 0 ? -w : c === 1 ? -w : c === 2 ? w : w, ez = c === 0 ? h : c === 1 ? -h : c === 2 ? -h : h
    for (let i = 1; i < n; i++) put(lerp(sx * w, ex, i / n), lerp(sz * h, ez, i / n), Math.cos(a), Math.sin(a))
  }
  const m = pts.length / 3 - 1
  for (let i = 0; i < m; i++) idx.push(0, 1 + ((i + 1) % m), 1 + i)
  return { pts, idx }
}
function build() {
  const ink = sheet(0.074, -CARD_T / 2 - 0.004, 0.4), color = sheet(0.056, -CARD_T / 2 - 0.002, 1.9), shift = ink.pts.length / 3, g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([...ink.pts, ...color.pts], 3)); g.setIndex([...ink.idx, ...color.idx.map((i) => i + shift)])
  g.addGroup(0, ink.idx.length, 0); g.addGroup(ink.idx.length, color.idx.length, 1)
  return g
}

interface Frame { mesh: THREE.Mesh; kind: FrameKind | null; own: symbol }
const frames = new WeakMap<CardView, Frame>()
/** Legt allen Karten ihren Rand unsichtbar an, damit er beim ersten Tipp nicht ruckelt */
export function prepareFrames(fx: Fx) {
  const g = build()
  for (const c of fx.cards) {
    const mesh = new THREE.Mesh(g, [INK, COLOR.nimmt])
    mesh.visible = false; c.root.add(mesh); frames.set(c, { mesh, kind: null, own: Symbol('rand') })
  }
}
/** Rand zeigen, umfärben oder (null) wieder hinter der Karte verschwinden lassen */
export function frame(fx: Fx, card: CardView, kind: FrameKind | null) {
  const f = frames.get(card)
  if (!f || f.kind === kind) return
  const was = f.kind, m = f.mesh, from = m.visible ? m.scale.x : 0.9
  f.kind = kind; fx.clock.cancel(f.own)
  if (kind) { m.material = [INK, COLOR[kind]]; m.visible = true }
  if (kind && was) { m.scale.setScalar(1); return }
  void fx.clock.tween(reducedMotion() ? 0.01 : kind ? 0.2 : 0.14, (t) => { m.scale.setScalar(lerp(from, kind ? 1 : 0.9, t)); if (!kind && t >= 1) m.visible = false }, kind ? outBack : outCubic, { owner: f.own })
}
