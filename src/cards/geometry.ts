import * as THREE from 'three'

export const CARD_W = 1
export const CARD_H = 1.62
export const CARD_T = 0.014
const R = 0.075

/** Halbe Breite der Karte auf Höhe z, mit runden Ecken */
function halfWidth(z: number) {
  const inner = CARD_H / 2 - R, over = Math.abs(z) - inner
  return over <= 0 ? CARD_W / 2 : CARD_W / 2 - R + Math.sqrt(Math.max(0, R * R - over * over))
}

/**
 * Karte als feines Netz, damit sie sich biegen lässt. Liegt in der xz-Ebene, Bildseite +y, Oberkante -z.
 * Gruppe 0 = Bild, 1 = Rücken, 2 = Kante.
 */
export function makeCardGeometry(cols = 10, rows = 18): THREE.BufferGeometry {
  const zs: number[] = []
  const inner = CARD_H / 2 - R
  for (let i = 0; i <= 5; i++) zs.push(-CARD_H / 2 + R * (1 - Math.cos((i / 5) * Math.PI / 2)))
  for (let i = 1; i < rows; i++) zs.push(-inner + (2 * inner * i) / rows)
  for (let i = 5; i >= 0; i--) zs.push(CARD_H / 2 - R * (1 - Math.cos((i / 5) * Math.PI / 2)))
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []
  const g = new THREE.BufferGeometry()
  const face = (up: boolean) => {
    const base = pos.length / 3, y = up ? CARD_T / 2 : -CARD_T / 2
    for (const z of zs) {
      const w = halfWidth(z)
      for (let c = 0; c <= cols; c++) {
        const x = -w + (2 * w * c) / cols
        pos.push(x, y, z); nor.push(0, up ? 1 : -1, 0)
        uv.push(up ? x / CARD_W + 0.5 : 0.5 - x / CARD_W, 0.5 - z / CARD_H)
      }
    }
    const start = idx.length
    for (let r = 0; r < zs.length - 1; r++) for (let c = 0; c < cols; c++) {
      const a = base + r * (cols + 1) + c, b = a + 1, d = a + cols + 1, e = d + 1
      if (up) idx.push(a, d, b, b, d, e); else idx.push(a, b, d, b, e, d)
    }
    g.addGroup(start, idx.length - start, up ? 0 : 1)
  }
  face(true); face(false)
  // Rand einmal herum
  const ring: [number, number][] = [...zs.map((z): [number, number] => [halfWidth(z), z]), ...[...zs].reverse().map((z): [number, number] => [-halfWidth(z), z])]
  const base = pos.length / 3, start = idx.length, n = ring.length
  ring.forEach(([x, z], i) => {
    const a = ring[(i + n - 1) % n]!, b = ring[(i + 1) % n]!
    let nx = b[1] - a[1], nz = -(b[0] - a[0]); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l
    for (const y of [CARD_T / 2, -CARD_T / 2]) { pos.push(x, y, z); nor.push(nx, 0, nz); uv.push(x / CARD_W + 0.5, 0.5 - z / CARD_H) }
  })
  for (let i = 0; i < n; i++) { const a = base + i * 2, b = base + ((i + 1) % n) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  g.addGroup(start, idx.length - start, 2)
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.3)
  return g
}
