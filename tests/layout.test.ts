import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Pose } from '../src/cards/card.ts'
import { CARD_H, CARD_W } from '../src/cards/geometry.ts'
import { Layout } from '../src/cards/layout.ts'
import { framing, STONE_R } from '../src/stage/camera.ts'

/** Vom schmalen Handy über Faltgeräte und Tablets bis zum breiten Bildschirm */
const SHAPES = [0.45, 0.46, 0.5, 0.5625, 0.6, 0.65, 0.695, 0.72, 0.75, 0.83, 0.9, 0.96, 0.98, 1, 1.05, 1.1, 1.15, 1.2, 1.25, 1.333, 1.38, 1.39, 1.44, 1.5, 1.6, 1.78, 2.16, 2.4]
const at = (aspect: number) => { const l = new Layout(); l.aspect = aspect; return l }
/** Fläche auf dem Tisch */
const area = (p: Pose) => {
  const c = [-1, 1].flatMap((x) => [-1, 1].map((z) => new THREE.Vector3((x * CARD_W * p.scale) / 2, 0, (z * CARD_H * p.scale) / 2).applyQuaternion(p.quat).add(p.pos)))
  return { l: Math.min(...c.map((v) => v.x)), r: Math.max(...c.map((v) => v.x)), t: Math.min(...c.map((v) => v.z)), b: Math.max(...c.map((v) => v.z)), y: p.pos.y }
}
const overlap = (a: ReturnType<typeof area>, b: ReturnType<typeof area>) => Math.min(Math.min(a.r, b.r) - Math.max(a.l, b.l), Math.min(a.b, b.b) - Math.max(a.t, b.t))

describe('Reststapel', () => {
  it.each(SHAPES)('liegt frei und ganz im Bild (Format %s)', (aspect) => {
    const L = at(aspect), f = framing(aspect), deck = [0, 5, 29].map((i) => area(L.deck(i))), cam = new THREE.PerspectiveCamera(f.fov, aspect, 0.8, 90)
    cam.position.copy(f.pos); cam.lookAt(f.look); cam.updateMatrixWorld()
    for (const d of deck) {
      for (const x of [d.l, d.r]) for (const z of [d.t, d.b]) expect(Math.abs(new THREE.Vector3(x, d.y, z).project(cam).x)).toBeLessThan(0.995)
      for (const x of [d.l, d.r]) expect(d.t).toBeGreaterThan(f.edgeZ + STONE_R - Math.sqrt(STONE_R ** 2 - x * x) - 0.14)
      for (let i = 0; i < 3; i++) expect(overlap(d, area(L.hand(1, 3, i)))).toBeLessThan(0.02)
      for (const scopa of [false, true]) for (const i of [0, 12]) expect(overlap(d, area(L.pile(1, i, scopa)))).toBeLessThan(0.02)
      // Ihre runden Ecken dürfen sich ein wenig näher kommen
      for (let n = 1; n <= 12; n++) for (const p of L.table(Array.from({ length: n }, (_, i) => i))) expect(overlap(d, area(p)), `${n} Karten auf dem Tisch`).toBeLessThan(0.06)
    }
  })
  it.each(SHAPES)('die genommenen Karten liegen neben dem Tisch und im Bild (Format %s)', (aspect) => {
    const L = at(aspect), f = framing(aspect), cam = new THREE.PerspectiveCamera(f.fov, aspect, 0.8, 90)
    cam.position.copy(f.pos); cam.lookAt(f.look); cam.updateMatrixWorld()
    for (const p of [0, 1] as const) {
      const a = area(L.pile(p, 5)), across = area(L.pile(p, 5, true)), mid = new THREE.Vector3((a.l + a.r) / 2, a.y, (a.t + a.b) / 2).project(cam)
      // Auf schmalen Handys schaut der eigene Stapel nur herein, der andere zu gut der Hälfte
      if (p || aspect >= 0.5) expect(Math.abs(mid.x)).toBeLessThan(p ? 0.975 : 1.02)
      for (let n = 1; n <= 12; n++) for (const t of L.table(Array.from({ length: n }, (_, i) => i))) for (const x of [a, across]) expect(overlap(x, area(t)), `Stapel ${p}, ${n} Karten auf dem Tisch`).toBeLessThan(0.1)
    }
  })
  it('wird mit jeder Karte niedriger, je sechs Karten liegen bündig', () => {
    const L = at(0.46), y = Array.from({ length: 40 }, (_, i) => L.deck(i).pos)
    for (let i = 1; i < 40; i++) { expect(y[i]!.y).toBeGreaterThan(y[i - 1]!.y); expect(y[i]!.x).toBe(y[0]!.x); if (i % 6) expect(y[i]!.z).toBe(y[i - 1]!.z); else expect(y[i]!.z).toBeLessThan(y[i - 1]!.z) }
  })
})

describe('Eigene Hand', () => {
  it.each(SHAPES.filter((s) => s < 0.6))('weicht dem Strich am iPhone aus und bleibt unter den Tischkarten (Format %s)', (aspect) => {
    // Größter Wert aus handLift, auf dem kleinsten Handy mit Strich
    const L = at(aspect), low = area(L.hand(0, 3, 0)); L.lift = (20 / 740) * 8.6
    for (let i = 0; i < 3; i++) {
      const h = area(L.hand(0, 3, i)); expect(low.b - h.b).toBeGreaterThan(0.1)
      for (let n = 1; n <= 10; n++) for (const p of L.table(Array.from({ length: n }, (_, k) => k))) expect(overlap(h, area(p)), `${n} Karten auf dem Tisch`).toBeLessThan(0.02)
    }
  })
})
