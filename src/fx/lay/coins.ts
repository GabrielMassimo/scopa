// Kleine echte Goldmünzen, die über den Marmor kreiseln.
import * as THREE from 'three'
import { clamp, lerp, rnd } from '../../core/util.ts'
import type { Fx } from '../context.ts'
import { Pool, TAU, V } from './kit.ts'

export const MAX_COINS = 8
const THICK = 0.13
/** Münze mit Radius 1: Rand, achtstrahliger Stern wie auf den Ori-Karten, geriffelte Kante */
function coinGeometry() {
  const seg = 64, radii = [0, 0.13, 0.18, 0.26, 0.33, 0.4, 0.46, 0.52, 0.58, 0.64, 0.7, 0.8, 0.85, 0.95, 1], pos: number[] = [], idx: number[] = []
  const star = (a: number) => 0.3 + 0.4 * Math.abs(Math.cos(a * 4)) ** 2.4, relief = (r: number, a: number) => (r > 0.83 && r < 0.97 ? 0.055 : 0) + (r < 0.15 ? 0.09 : 0) + 0.05 * clamp((star(a) - r) / 0.08)
  for (const side of [1, -1]) {
    const base = pos.length / 3
    for (const r of radii) for (let s = 0; s <= seg; s++) { const a = (s / seg) * TAU, y = (THICK / 2 + (r === 1 ? -0.012 : relief(r, a))) * side; pos.push(Math.cos(a) * r, y, Math.sin(a) * r) }
    for (let i = 0; i < radii.length - 1; i++) for (let s = 0; s < seg; s++) { const a = base + i * (seg + 1) + s, b = a + seg + 1; if (side > 0) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1) }
  }
  const base = pos.length / 3
  for (let s = 0; s <= seg; s++) { const a = (s / seg) * TAU, r = s % 2 ? 1 : 0.985; pos.push(Math.cos(a) * r, THICK / 2 - 0.012, Math.sin(a) * r, Math.cos(a) * r, -THICK / 2 + 0.012, Math.sin(a) * r) }
  for (let s = 0; s < seg; s++) { const a = base + s * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals()
  return g
}
const coins = new Pool(() => {
  const m = new THREE.InstancedMesh(coinGeometry(), new THREE.MeshStandardMaterial({ color: 0xffbe4a, metalness: 1, roughness: 0.26, envMapIntensity: 1.5, emissive: 0xff9a20, emissiveIntensity: 0.1 }), MAX_COINS)
  m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true
  return m
}, (m, fx) => { m.material.envMap = fx.world.environment })

export interface CoinPath { from: THREE.Vector3; to: THREE.Vector3; r: number; hop: number; delay: number; dur: number }
const n = V(), pos = V(), up = V(0, 1, 0), q = new THREE.Quaternion(), qs = new THREE.Quaternion(), mat = new THREE.Matrix4(), size = V()
/**
 * Münzen springen hoch, landen auf der Kante, kreiseln und legen sich scheppernd hin (Eulersche Scheibe).
 * Danach verschwinden sie mit einem Blinken. `onLand` für den Ton, wenn eine Münze aufkommt.
 */
export async function spinCoins(fx: Fx, list: CoinPath[], onLand?: (at: THREE.Vector3, i: number) => void) {
  const m = coins.take(fx), end = Math.max(...list.map((c) => c.delay + c.dur)), seeds = list.map(() => ({ a: rnd(0, TAU), w: rnd(17, 24) * (rnd() < 0.5 ? -1 : 1), landed: false }))
  m.count = list.length
  await fx.clock.tween(end, (all) => {
    list.forEach((c, i) => {
      const e = seeds[i]!, t = clamp((all * end - c.delay) / c.dur), air = 0.27, s = clamp((t - air) / (1 - air))
      if (t > air && !e.landed) { e.landed = true; onLand?.(c.to, i) }
      // Neigung: 90 Grad = steht auf der Kante, 0 = liegt
      const lie = clamp(s / 0.8), tilt = (Math.PI / 2) * (1 - lie ** 2.6) * (0.82 + 0.18 * (1 - s)), fly = clamp(t / air)
      const phi = e.a + e.w * c.dur * (air * fly + (1 - air) * (s < 0.8 ? s + 0.55 * s ** 3 : 1.0816 + (s - 0.8) * 1.4 * (1 - (s - 0.8) * 2.2)))
      const wob = s > 0.8 ? 0 : tilt
      n.set(Math.sin(wob) * Math.cos(phi), Math.cos(wob), Math.sin(wob) * Math.sin(phi))
      q.setFromUnitVectors(up, n).multiply(qs.setFromAxisAngle(up, -phi * Math.cos(wob) + e.a))
      if (t < air) q.multiply(qs.setFromAxisAngle(n.set(1, 0, 0), (1 - fly) * 9))
      const go = 1 - (1 - t) ** 2.4
      pos.lerpVectors(c.from, c.to, go); pos.x += Math.cos(phi * 0.35) * 0.1 * c.r * 6 * (1 - go); pos.y = c.r * (Math.sin(wob) + THICK * 0.5 * Math.cos(wob)) + 0.004 + (t < air ? c.hop * 4 * fly * (1 - fly) + lerp(c.from.y, 0, fly) : 0)
      const k = c.r * clamp(t / 0.05) * (1 - clamp((t - 0.93) / 0.07) ** 2)
      m.setMatrixAt(i, mat.compose(pos, q, size.setScalar(Math.max(1e-4, k))))
    })
    m.instanceMatrix.needsUpdate = true
  })
  coins.give(m)
}
