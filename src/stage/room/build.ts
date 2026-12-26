import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CELL, type Cell } from './textures.ts'

export const KIND = { plain: 0, wood: 1, picture: 2, marble: 3, leather: 4, wall: 5, velvet: 6, backlight: 7 } as const
export interface Look { color: THREE.ColorRepresentation; gloss?: number; metal?: number; /** eigenes Leuchten */ glow?: number; kind?: keyof typeof KIND }
type V3 = [number, number, number]
export interface Place { at?: V3; rot?: V3; scale?: V3 | number }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3()

/** Sammelt einfache Körper mit gebackenen Farben zu einem einzigen Netz */
export class Builder {
  private parts: THREE.BufferGeometry[] = []
  /** Alles Folgende sitzt in dieser Lage (Stuhl, Tisch, Maschine) */
  base = new THREE.Matrix4()
  /** Drehpunkt für lose Teile, die bei Erschütterung wackeln: x, y, z, Phase */
  pivot: [number, number, number, number] | null = null
  private seed = 0
  readonly loose: boolean
  constructor(loose = false) { this.loose = loose }

  add(g: THREE.BufferGeometry, look: Look, p: Place = {}, keepUv = false) {
    const src = g.index ? g.toNonIndexed() : g, n = src.attributes.position!.count
    if (src !== g) g.dispose()
    const kind = KIND[look.kind ?? 'plain'], pos = src.attributes.position as THREE.BufferAttribute
    const s = (this.seed = (this.seed + 0.377) % 7)
    if (!keepUv) {
      // Maserung läuft immer entlang der längsten Seite
      src.computeBoundingBox(); const size = src.boundingBox!.getSize(new THREE.Vector3()).toArray(), axis = size.indexOf(Math.max(...size)), uv = new Float32Array(n * 2)
      for (let i = 0; i < n; i++) { const q = [pos.getX(i), pos.getY(i), pos.getZ(i)]; uv[i * 2] = q[axis]! * 0.05 + s; uv[i * 2 + 1] = (q[(axis + 1) % 3]! + q[(axis + 2) % 3]!) * 0.05 + s * 1.7 }
      src.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    }
    const c = new THREE.Color(look.color), col = new Float32Array(n * 3), mat = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); mat.set([look.gloss ?? 0.15, look.metal ?? 0, look.glow ?? 0, kind], i * 4) }
    src.setAttribute('aColor', new THREE.BufferAttribute(col, 3)); src.setAttribute('aMat', new THREE.BufferAttribute(mat, 4))
    for (const k of Object.keys(src.attributes)) if (!['position', 'normal', 'uv', 'aColor', 'aMat'].includes(k)) src.deleteAttribute(k)
    const sc = p.scale ?? 1
    M.compose(P.set(...(p.at ?? [0, 0, 0])), Q.setFromEuler(E.set(...(p.rot ?? [0, 0, 0]))), typeof sc === 'number' ? S.setScalar(sc) : S.set(...sc)).premultiply(this.base)
    src.applyMatrix4(M)
    if (this.loose) { const d = new Float32Array(n * 4), v = this.pivot ?? [0, 0, 0, 0]; for (let i = 0; i < n; i++) d.set(v, i * 4); src.setAttribute('aPivot', new THREE.BufferAttribute(d, 4)) }
    this.parts.push(src)
    return this
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, look: Look, rot?: V3) { return this.add(new THREE.BoxGeometry(w, h, d), look, { at: [x, y, z], rot }) }
  cyl(r0: number, r1: number, h: number, x: number, y: number, z: number, look: Look, seg = 14, rot?: V3) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg), look, { at: [x, y, z], rot }) }
  /** Drehkörper aus Paaren (Radius, Höhe) */
  lathe(pts: [number, number][], look: Look, p: Place = {}, seg = 20, from = 0, arc = Math.PI * 2, keepUv = false) { return this.add(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg, from, arc), look, p, keepUv) }
  ball(r: number, x: number, y: number, z: number, look: Look, seg = 12, scale?: V3) { return this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), look, { at: [x, y, z], scale }) }
  tube(pts: V3[], r: number, look: Look, seg = 16, sides = 6) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), seg, r, sides), look) }
  /** Bildfläche aus dem Bilderbogen */
  picture(cell: Cell, w: number, h: number, x: number, y: number, z: number, look: Partial<Look> = {}, rot?: V3) {
    const g = new THREE.PlaneGeometry(w, h), [cx, cy, cw, ch] = CELL[cell], uv = g.attributes.uv as THREE.BufferAttribute, e = 0.004
    for (let i = 0; i < uv.count; i++) uv.setXY(i, cx + e + uv.getX(i) * (cw - 2 * e), 1 - (cy + e + (1 - uv.getY(i)) * (ch - 2 * e)))
    return this.add(g, { color: 0xffffff, gloss: 0.5, ...look, kind: 'picture' }, { at: [x, y, z], rot }, true)
  }
  build() { const g = mergeGeometries(this.parts, false)!; for (const p of this.parts) p.dispose(); this.parts = []; return g }
}
