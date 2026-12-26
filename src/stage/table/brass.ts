import * as THREE from 'three'
import { makeRandom } from '../../core/util.ts'
import { STONE_R } from './marble.ts'
import { capSheen } from './sheen.ts'

/** Feine Bürstspuren rund um den Tisch */
function brushed() {
  const W = 64, H = 512, d = new Uint8Array(W * H * 4), r = makeRandom(77)
  let v = 0.5
  for (let y = 0; y < H; y++) {
    v = v * 0.45 + r() * 0.55; const a = r() * 6.28, k = 0.12 + r() * 0.2
    for (let x = 0; x < W; x++) { const n = Math.max(0, Math.min(1, v + k * Math.sin((x / W) * 6.28 + a) * 0.5 + (r() - 0.5) * 0.12)), i = (y * W + x) * 4; d[i] = 200 + n * 55; d[i + 1] = 95 + n * 130; d[i + 2] = 255; d[i + 3] = 255 }
  }
  const t = new THREE.DataTexture(d, W, H); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 1)
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true
  return t
}
/** Messingkante mit Profil, darunter Zarge und Säule */
export function makeRim(): THREE.Group {
  const R = STONE_R, group = new THREE.Group(), tex = brushed()
  // Jede Teilfläche als eigenes Profilstück, damit die Kanten scharf bleiben
  const profile: [number, number][][] = [
    [[R - 0.004, -0.03], [R - 0.002, 0.004]],
    [[R - 0.002, 0.004], [R + 0.02, 0.014], [R + 0.06, 0.017], [R + 0.105, 0.012], [R + 0.14, -0.006], [R + 0.158, -0.035], [R + 0.16, -0.06]],
    [[R + 0.16, -0.06], [R + 0.135, -0.075]], [[R + 0.135, -0.075], [R + 0.128, -0.105]], [[R + 0.128, -0.105], [R + 0.15, -0.118]],
    [[R + 0.15, -0.118], [R + 0.172, -0.15], [R + 0.18, -0.19], [R + 0.172, -0.23], [R + 0.15, -0.262]],
    [[R + 0.15, -0.262], [R + 0.118, -0.275]], [[R + 0.118, -0.275], [R + 0.105, -0.42]], [[R + 0.105, -0.42], [R + 0.02, -0.46], [R - 0.3, -0.48]],
  ]
  const brass = capSheen(new THREE.MeshStandardMaterial({ color: 0xd2ad72, metalness: 1, roughness: 0.56, roughnessMap: tex, bumpMap: tex, bumpScale: 0.35, envMapIntensity: 3.2 }), 1.2)
  for (const part of profile) {
    const g = new THREE.LatheGeometry(part.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 160)
    const uv = g.getAttribute('uv') as THREE.BufferAttribute, p = g.getAttribute('position')
    for (let i = 0; i < uv.count; i++) uv.setY(i, (Math.hypot(p.getX(i), p.getZ(i)) - R) * 1.4 + p.getY(i) * 1.4)
    const m = new THREE.Mesh(g, brass); m.receiveShadow = true; group.add(m)
  }
  const wood = new THREE.MeshStandardMaterial({ color: 0x1a0f09, roughness: 0.6 })
  const under = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.25, R - 0.5, 0.2, 64, 1), wood); under.position.y = -0.55
  const iron = new THREE.Mesh(new THREE.LatheGeometry([[2.6, -13.4], [2.5, -13], [0.9, -12.5], [0.42, -11.5], [0.34, -8], [0.5, -7.6], [0.34, -7.2], [0.36, -2], [0.8, -1], [1.6, -0.62]].map(([x, y]) => new THREE.Vector2(x, y)), 32), new THREE.MeshStandardMaterial({ color: 0x14130f, metalness: 0.6, roughness: 0.55 }))
  group.add(under, iron)
  return group
}
