import * as THREE from 'three'
import { makeRandom } from '../../core/util.ts'
import { Builder, type Look } from './build.ts'
import { BACK, CEIL, FLOOR, FRONT, SIDE, WIN } from './dims.ts'
import { bottleMaterial, roomMaterial, type Shared } from './shader.ts'
import { canvas } from './textures.ts'

const WOOD: Look = { color: '#4a2a18', gloss: 0.42, kind: 'wood' }, WOOD_DARK: Look = { color: '#2c170d', gloss: 0.4, kind: 'wood' }
const BRASS: Look = { color: '#c08a3c', gloss: 0.78, metal: 1 }, CHROME: Look = { color: '#b9b4ab', gloss: 0.86, metal: 1 }
const LEATHER: Look = { color: '#2c4034', gloss: 0.56, kind: 'leather' }, LEATHER_PLAIN: Look = { color: '#293b30', gloss: 0.5, kind: 'leather' }
const MARBLE: Look = { color: '#5d564e', gloss: 0.8, kind: 'marble' }, WALL: Look = { color: '#16302a', gloss: 0.18, kind: 'wall' }
const WAINSCOT = 9 // Oberkante der Täfelung

/** Rundbogenfenster in der Rückwand, Täfelung, Tapete, Decke */
function shell(b: Builder) {
  const wall = new THREE.Shape([new THREE.Vector2(-SIDE, FLOOR), new THREE.Vector2(SIDE, FLOOR), new THREE.Vector2(SIDE, CEIL), new THREE.Vector2(-SIDE, CEIL)])
  const hole = new THREE.Path(); hole.moveTo(-WIN.w, WIN.sill); hole.lineTo(-WIN.w, WIN.spring); hole.absarc(0, WIN.spring, WIN.w, Math.PI, 0, true); hole.lineTo(WIN.w, WIN.sill); hole.closePath(); wall.holes.push(hole)
  b.add(new THREE.ShapeGeometry(wall, 28), WALL, { at: [0, 0, BACK] })
  const depth = FRONT - BACK, midZ = (FRONT + BACK) / 2
  for (const s of [-1, 1]) b.add(new THREE.PlaneGeometry(depth, CEIL - FLOOR), WALL, { at: [s * SIDE, (CEIL + FLOOR) / 2, midZ], rot: [0, (-s * Math.PI) / 2, 0] })
  b.add(new THREE.PlaneGeometry(SIDE * 2, CEIL - FLOOR), WALL, { at: [0, (CEIL + FLOOR) / 2, FRONT], rot: [0, Math.PI, 0] })
  b.add(new THREE.PlaneGeometry(SIDE * 2, depth), { color: '#33241a', gloss: 0.2, kind: 'wood' }, { at: [0, CEIL, midZ], rot: [Math.PI / 2, 0, 0] })
  for (let z = BACK + 10; z < 20; z += 14) b.box(SIDE * 2, 2.6, 2.4, 0, CEIL - 1.3, z, WOOD_DARK)
  for (const x of [-24, 0, 24]) b.box(1.8, 1.8, depth, x, CEIL - 0.9, midZ, WOOD_DARK)
  // Leibung und Rahmen
  const jamb = 5
  for (const s of [-1, 1]) { b.box(0.6, WIN.spring - WIN.sill, jamb, s * (WIN.w + 0.2), (WIN.spring + WIN.sill) / 2, BACK - jamb / 2 + 0.4, WOOD_DARK); b.box(1.5, WIN.spring - WIN.sill, 0.9, s * (WIN.w + 0.7), (WIN.spring + WIN.sill) / 2, BACK + 0.4, WOOD) }
  b.add(new THREE.TorusGeometry(WIN.w + 0.7, 0.75, 6, 28, Math.PI), WOOD, { at: [0, WIN.spring, BACK + 0.4] })
  b.box(WIN.w * 2 + 5, 0.9, 4.2, 0, WIN.sill - 0.45, BACK + 1.4, { ...MARBLE, color: '#8d8478' })
  // Sprossen
  const bar: Look = { color: '#20120b', gloss: 0.35, kind: 'wood' }, zb = BACK - 1
  for (const x of [-WIN.w / 2, 0, WIN.w / 2]) b.box(x ? 0.55 : 0.95, WIN.spring - WIN.sill, 0.6, x, (WIN.spring + WIN.sill) / 2, zb, bar)
  for (const y of [WIN.spring - 15.33, WIN.spring - 7.67]) b.box(WIN.w * 2, 0.55, 0.6, 0, y, zb, bar)
  b.box(WIN.w * 2, 1.1, 0.8, 0, WIN.spring, zb, bar)
  for (const a of [45, 90, 135]) { const r = (a * Math.PI) / 180, m = WIN.w * 0.68; b.box(WIN.w * 0.64, 0.5, 0.6, Math.cos(r) * m, WIN.spring + Math.sin(r) * m, zb, bar, [0, 0, r]) }
  b.add(new THREE.TorusGeometry(WIN.w * 0.36, 0.3, 5, 20, Math.PI), bar, { at: [0, WIN.spring, zb] })
  // Täfelung: Sockel, Kassetten, Abschlussleiste
  const run = (len: number, place: (u: number) => { at: [number, number]; ry: number }, skip: (u: number) => boolean = () => false) => {
    const n = Math.round(len / 8), w = len / n
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + w * (i + 0.5); if (skip(u)) continue
      const { at, ry } = place(u), top = WAINSCOT, h = top - FLOOR, keep = b.base
      b.base = new THREE.Matrix4().makeRotationY(ry).setPosition(at[0], 0, at[1])
      b.box(w, h, 0.5, 0, FLOOR + h / 2, 0.2, WOOD)
      for (const [y0, y1] of [[FLOOR + 3.4, top - 7.6], [top - 6.2, top - 1.4]] as const) {
        const ph = y1 - y0, py = (y0 + y1) / 2, pw = w - 2.2
        b.box(pw - 0.8, ph - 0.8, 0.3, 0, py, 0.62, WOOD_DARK)
        for (const s of [-1, 1]) { b.box(pw, 0.4, 0.5, 0, py + (s * ph) / 2, 0.7, WOOD); b.box(0.4, ph, 0.5, (s * pw) / 2, py, 0.7, WOOD) }
      }
      b.box(w, 2, 0.9, 0, FLOOR + 1, 0.5, WOOD_DARK); b.box(w, 0.7, 1.5, 0, top, 0.7, WOOD); b.box(w, 0.16, 0.2, 0, top - 0.6, 1.0, BRASS)
      b.base = keep
    }
  }
  const back = (x0: number, x1: number, top = true) => { const keep = b.base; if (top) run(x1 - x0, (u) => ({ at: [(x0 + x1) / 2 + u, BACK], ry: 0 })); b.base = keep }
  back(-SIDE, -WIN.w - 1.6); back(WIN.w + 1.6, SIDE)
  run(76, (u) => ({ at: [-SIDE, BACK + 38 - u], ry: Math.PI / 2 })); run(76, (u) => ({ at: [SIDE, BACK + 38 + u], ry: -Math.PI / 2 }))
  run(SIDE * 2, (u) => ({ at: [-u, FRONT], ry: Math.PI }))
  for (let i = -1; i <= 1; i++) b.box(8.6, WIN.sill - FLOOR - 1.5, 0.4, i * 8.8, (WIN.sill + FLOOR) / 2, BACK + 0.3, WOOD)
  // Wandpfeiler neben dem Fenster
  for (const s of [-1, 1]) {
    const x = s * 20.5; b.box(3.6, CEIL - FLOOR, 1.2, x, (CEIL + FLOOR) / 2, BACK + 0.8, WOOD); b.box(2.2, CEIL - WAINSCOT - 6, 0.5, x, (CEIL + WAINSCOT) / 2, BACK + 1.6, WOOD_DARK)
    b.box(4.8, 1.4, 2.4, x, CEIL - 5, BACK + 1.2, WOOD); b.box(4.4, 3, 1.9, x, FLOOR + 1.5, BACK + 1.1, WOOD_DARK)
  }
}

/** Schwerer Samtvorhang, mit Kordel zur Seite gerafft */
function curtain(b: Builder, side: number) {
  const U = 44, V = 26, g = new THREE.PlaneGeometry(1, 1, U, V), p = g.attributes.position as THREE.BufferAttribute
  const top = 41, bottom = FLOOR + 0.4, tie = 7
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, y = bottom + (p.getY(i) + 0.5) * (top - bottom)
    const pinch = Math.exp(-(((y - tie) / 9) ** 2)), above = THREE.MathUtils.smoothstep(y, tie, top)
    const inner = THREE.MathUtils.lerp(16.2 - 5.8 * above ** 1.6, 17.6, pinch * (1 - above)), outer = THREE.MathUtils.lerp(20.4, 19.8, pinch)
    const w = outer - inner, fold = Math.sin(u * 34 + Math.sin(y * 0.09) * 1.3) * (0.85 - 0.45 * pinch) + Math.sin(u * 13 + 1) * 0.5
    p.setXYZ(i, side * (inner + u * w), y - (1 - u) * above * (1 - above) * 5, BACK + 3 + fold + pinch * 0.6)
  }
  g.computeVertexNormals()
  b.add(g, { color: '#5e0f18', gloss: 0.12, kind: 'velvet' })
  b.add(new THREE.TorusGeometry(1.5, 0.32, 6, 14), { color: '#b98a3e', gloss: 0.4 }, { at: [side * 18.7, tie, BACK + 3], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1] })
  b.lathe([[0, 0], [0.9, -0.2], [0.5, -1.2], [0.75, -1.6], [1.0, -4], [0, -4]], { color: '#b98a3e', gloss: 0.4 }, { at: [side * 19.6, tie - 0.5, BACK + 4.3] }, 10)
}

function bar(b: Builder) {
  const x0 = 13.5, x1 = SIDE, z1 = -51, z0 = -59, mid = (x0 + x1) / 2, w = x1 - x0, top = 6.6
  b.box(w, top - FLOOR - 0.8, z1 - z0, mid, (top + FLOOR) / 2, (z0 + z1) / 2, WOOD_DARK)
  b.box(w + 1.2, 0.9, z1 - z0 + 2, mid - 0.4, top, (z0 + z1) / 2, { ...MARBLE, color: '#7a7168' })
  b.box(w + 1, 0.25, 0.3, mid - 0.4, top - 0.6, z1 + 1, BRASS)
  for (let i = 0; i < 5; i++) {
    const cw = w / 5, x = x0 + cw * (i + 0.5)
    b.box(cw - 1.3, 12, 0.4, x, FLOOR + 9.6, z1 + 0.2, { color: '#173327', gloss: 0.45 })
    for (const s of [-1, 1]) { b.box(cw - 0.9, 0.5, 0.7, x, FLOOR + 9.6 + s * 6.1, z1 + 0.3, WOOD); b.box(0.5, 12.6, 0.7, x + s * (cw / 2 - 0.6), FLOOR + 9.6, z1 + 0.3, WOOD) }
    b.box(1, 17, 0.9, x0 + cw * i + 0.4, FLOOR + 9.5, z1 + 0.35, WOOD)
    b.picture('band', cw, 1.5, x, top - 2.1, z1 + 0.45, { color: '#8a8a8a', gloss: 0.3 })
    b.cyl(0.13, 0.13, 2.6, x0 + cw * i + 1, FLOOR + 2.6, z1 + 1.4, BRASS, 6, [Math.PI / 2, 0, 0])
  }
  b.cyl(0.42, 0.42, w, mid, FLOOR + 2.6, z1 + 2.4, BRASS, 8, [0, 0, Math.PI / 2])
  // Regal in der Rückwand: Rahmen, Rückwand mit warmem Licht, Böden
  const sx0 = 23.6, sx1 = 46, sw = sx1 - sx0, sm = (sx0 + sx1) / 2
  for (const x of [sx0, sx0 + sw / 3, sx0 + (sw * 2) / 3, sx1]) b.box(1.1, 34, 4, x, 23, BACK + 2.6, WOOD)
  b.box(sw + 2.4, 2.2, 5, sm, 40.6, BACK + 2.8, WOOD); b.box(sw + 1.4, 0.3, 0.3, sm, 39.3, BACK + 5.3, BRASS)
  for (let i = 0; i < 3; i++) b.picture('band', sw / 3 - 1, 1.1, sx0 + (sw / 3) * (i + 0.5), 40.6, BACK + 5.35, { color: '#707070' })
  b.add(new THREE.PlaneGeometry(sw, 31), { color: '#d9782a', kind: 'backlight' }, { at: [sm, 24.4, BACK + 1.1] })
  for (const y of SHELVES) { b.box(sw, 0.5, 4, sm, y - 0.25, BACK + 2.6, WOOD_DARK); b.box(sw, 0.12, 0.15, sm, y, BACK + 4.65, { ...BRASS, glow: 0.1 }) }
  // Lampen über der Bar: grüne Glasschirme
  for (const x of [17, 33]) {
    b.cyl(0.09, 0.09, CEIL - 27, x, (CEIL + 27) / 2, -54, BRASS, 5)
    b.lathe([[0.5, 2.2], [0.9, 2], [1.2, 1.4], [2.7, 0.3], [2.95, -0.3]], { color: '#0f5a37', gloss: 0.8, glow: 0.28 }, { at: [x, 25.4, -54] }, 22)
    b.lathe([[2.8, -0.3], [2.5, 0.1], [0, 1.4]], { color: '#ffc27a', glow: 0.75 }, { at: [x, 25.2, -54] }, 18); b.ball(0.85, x, 25, -54, { color: '#ffc98a', glow: 3.4 }, 10)
    b.lathe([[0, 3], [0.7, 2.8], [0.6, 2.1]], BRASS, { at: [x, 25.4, -54] }, 10)
  }
  // Barhocker
  for (const x of [23, 31, 39]) {
    b.lathe([[0, 0.9], [2.1, 0.8], [2.5, 0.2], [2.4, -0.4], [0, -0.5]], LEATHER_PLAIN, { at: [x, 0.6, -45] }, 18); b.cyl(2.45, 2.45, 0.5, x, 0, -45, BRASS, 18)
    b.cyl(0.4, 0.4, 13, x, -7, -45, BRASS, 8); b.lathe([[0.4, 1.2], [1, 0.6], [2.8, 0.2], [2.9, 0]], BRASS, { at: [x, FLOOR, -45] }, 16); b.add(new THREE.TorusGeometry(1.7, 0.18, 5, 16), BRASS, { at: [x, -9, -45], rot: [Math.PI / 2, 0, 0] })
  }
}
export const SHELVES = [9.6, 17.4, 25.2, 32.6]

/** Alte Kesselmaschine mit Kuppel, Hebeln und Manometer */
function espresso(b: Builder, x: number, z: number, s: number) {
  const keep = b.base; b.base = new THREE.Matrix4().compose(new THREE.Vector3(x, 7.05, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.25), new THREE.Vector3(s, s, s))
  b.lathe([[0, 0], [3.6, 0], [3.7, 0.5], [3.2, 0.9], [3.2, 1.3]], CHROME, {}, 26)
  b.lathe([[2.5, 1.3], [2.6, 2], [2.55, 9.6], [2.9, 9.8], [2.9, 10.3], [2.55, 10.5]], { ...BRASS, color: '#c98a44' }, {}, 28)
  b.lathe([[2.75, 4.4], [2.85, 4.6], [2.75, 4.8]], CHROME, {}, 26); b.lathe([[2.75, 7.6], [2.85, 7.8], [2.75, 8]], CHROME, {}, 26)
  b.lathe([[2.75, 10.4], [2.6, 11.4], [1.9, 12.6], [0.8, 13.3], [0.45, 13.6], [0.45, 14], [0.75, 14.4], [0.6, 15], [0.18, 15.4], [0.12, 16.4], [0, 16.5]], BRASS, {}, 26)
  for (const a of [-0.75, 0, 0.75]) {
    const cx = Math.sin(a), cz = Math.cos(a)
    b.cyl(0.75, 0.75, 1.5, cx * 3.3, 4.9, cz * 3.3, CHROME, 12); b.cyl(0.95, 0.8, 0.5, cx * 3.3, 4, cz * 3.3, BRASS, 12)
    b.cyl(0.42, 0.42, 3.2, cx * 3.4, 7, cz * 3.4, CHROME, 8)
    b.tube([[cx * 3.4, 8.4, cz * 3.4], [cx * 4.2, 9.8, cz * 4.2], [cx * 5, 11.6, cz * 5]], 0.16, CHROME, 8, 5); b.ball(0.42, cx * 5.05, 11.8, cz * 5.05, { color: '#1a0f0a', gloss: 0.7 }, 8, [1, 1.7, 1])
    b.tube([[cx * 3.5, 3.9, cz * 3.5], [cx * 5, 3.7, cz * 5], [cx * 6, 3.5, cz * 6]], 0.22, { color: '#24130b', gloss: 0.6 }, 6, 5)
  }
  b.cyl(0.95, 0.95, 0.3, 0.9, 9, 2.55, BRASS, 14, [Math.PI / 2, 0, 0]); b.cyl(0.78, 0.78, 0.34, 0.9, 9, 2.58, { color: '#e6dcc2', gloss: 0.5, glow: 0.04 }, 14, [Math.PI / 2, 0, 0])
  b.tube([[-2.7, 6, 0.8], [-4, 6, 1.4], [-4.4, 4, 1.7], [-4.3, 1.6, 1.7]], 0.17, CHROME, 14, 5)
  b.base = keep
  // Gestapelte Tassen daneben
  for (const [dx, n] of [[6.4, 4], [8, 3], [9.6, 4]] as const) for (let i = 0; i < n; i++) b.lathe([[0.42, 0], [0.7, 0.45], [0.8, 0.95], [0.72, 0.95], [0.6, 0.5]], { color: '#d9cfba', gloss: 0.6 }, { at: [x + dx, 7.05 + i * 0.62, z + 0.6] }, 12)
}

/** Clubsessel aus grünem Leder */
function armchair(b: Builder, x: number, z: number, turn: number) {
  const keep = b.base; b.base = new THREE.Matrix4().makeRotationY(turn).setPosition(x, FLOOR, z)
  // Rückenschale als Hufeisen, Öffnung nach +z, innen kapitoniert
  const prof: [number, number][] = [...Array.from({ length: 17 }, (_, i): [number, number] => [4.95 + 0.15 * (i / 16), 4.6 + 8.6 * (i / 16)]), ...Array.from({ length: 7 }, (_, i): [number, number] => { const a = Math.PI * (1 - (i + 1) / 8); return [6.1 + Math.cos(a) * 1.0, 13.3 + Math.sin(a) * 1.3] }), [7.1, 13], [6.85, 8], [6.3, 3.2], [5.8, 3]]
  const g = new THREE.LatheGeometry(prof.map(([a, c]) => new THREE.Vector2(a, c)), 64, Math.PI - 1.95, 3.9), p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const row = i % prof.length; if (row > 18) continue
    const px = p.getX(i), pz = p.getZ(i), rad = Math.hypot(px, pz), u = Math.atan2(px, -pz) * 2.55, q = row / 4.6, fold = (k: number) => 1 - Math.min(1, Math.abs(k - Math.floor(k) - 0.5) * 2) ** 2.6
    const puff = fold(u + q) * fold(u - q) * (row > 16 ? 0.4 : 1), k = (rad - puff * 0.5) / rad; p.setX(i, px * k); p.setZ(i, pz * k)
  }
  g.computeVertexNormals(); b.add(g, LEATHER)
  for (const s of [-1, 1]) { b.ball(1.1, s * 5.66, 13.2, 2.35, LEATHER_PLAIN, 12, [1.0, 1.25, 0.6]); b.cyl(1.0, 0.8, 9.8, s * 5.6, 8, 2.2, LEATHER_PLAIN, 10); for (let i = 0; i < 9; i++) b.ball(0.16, s * 5.6, 3.9 + i * 1.05, 3.2, BRASS, 5) }
  // Sitzkissen mit Keder
  b.lathe([[0, 9.3], [3.4, 9.15], [4.6, 8.7], [5.05, 7.9], [4.9, 7], [4.4, 6.6]], LEATHER_PLAIN, { at: [0, 0, 0.5] }, 26)
  b.add(new THREE.TorusGeometry(4.95, 0.16, 5, 30), { color: '#0f3322', gloss: 0.5 }, { at: [0, 8.2, 0.5], rot: [Math.PI / 2, 0, 0] })
  b.lathe([[5.2, 6.8], [5.3, 3], [4.9, 2.8]], LEATHER_PLAIN, { at: [0, 0, 0.3] }, 26)
  for (const [dx, dz] of [[-3.7, 3.2], [3.7, 3.2], [-3.9, -3.9], [3.9, -3.9]] as const) b.cyl(0.55, 0.32, 3, dx, 1.5, dz, WOOD_DARK, 8)
  b.base = keep
}
/** Bugholzstuhl */
function chair(b: Builder, x: number, z: number, turn: number) {
  const keep = b.base; b.base = new THREE.Matrix4().makeRotationY(turn).setPosition(x, FLOOR, z)
  b.lathe([[0, 9.1], [3.4, 9.1], [3.9, 8.8], [3.8, 8.3], [0, 8.3]], { color: '#6b4426', gloss: 0.4, kind: 'wood' }, {}, 18)
  for (const [dx, dz] of [[-2.7, 2.7], [2.7, 2.7]] as const) b.cyl(0.3, 0.24, 8.4, dx, 4.2, dz, WOOD_DARK, 6)
  b.tube([[-3, 0, -3.4], [-3.1, 9, -3], [-3.1, 15, -3.9], [-1.8, 18, -4.4], [1.8, 18, -4.4], [3.1, 15, -3.9], [3.1, 9, -3], [3, 0, -3.4]], 0.32, WOOD_DARK, 30, 6)
  b.tube([[-1.7, 9, -3.1], [-1.7, 13.4, -3.8], [0, 15.6, -4.1], [1.7, 13.4, -3.8], [1.7, 9, -3.1]], 0.24, WOOD_DARK, 16, 5)
  b.add(new THREE.TorusGeometry(2.8, 0.18, 5, 18), WOOD_DARK, { at: [0, 4, 0], rot: [Math.PI / 2, 0, 0] })
  b.base = keep
}
function bistro(b: Builder, x: number, z: number) {
  b.lathe([[0, 0], [5.6, 0], [5.8, -0.25], [5.7, -0.6], [0, -0.6]], { ...MARBLE, color: '#77706a' }, { at: [x, 0, z] }, 28); b.lathe([[5.7, -0.05], [5.95, -0.3], [5.7, -0.62]], BRASS, { at: [x, 0, z] }, 28)
  b.lathe([[3.6, 0], [3.4, 0.6], [1, 1.2], [0.55, 2.4], [0.5, 12.5], [1.3, 13.6], [2.4, 13.9]], { color: '#15110f', gloss: 0.5 }, { at: [x, FLOOR, z] }, 16)
}
/** Kleine Tischlampe mit Messingfuß, der warme Punkt vor dem kalten Fenster */
function tableLamp(b: Builder, x: number, z: number) {
  b.lathe([[0, 0], [1.3, 0], [1.2, 0.3], [0.35, 0.7], [0.22, 1.4], [0.22, 3.4]], BRASS, { at: [x, 0, z] }, 14)
  b.lathe([[2.1, 2.9], [1.25, 5.6]], { color: '#ffa953', glow: 0.85 }, { at: [x, 0, z] }, 18); b.ball(0.7, x, 4, z, { color: '#ffd9a0', glow: 3 }, 8); b.lathe([[2.12, 2.85], [2.18, 2.95], [2.12, 3.05]], BRASS, { at: [x, 0, z] }, 18)
}
function sconce(b: Builder, x: number, y: number, z: number, ry = 0) {
  const keep = b.base; b.base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)
  b.lathe([[0, 0], [1.1, 0], [0.9, 0.4], [0.3, 0.6]], BRASS, { at: [0, -2.4, 0.2], rot: [Math.PI / 2, 0, 0] }, 14); b.tube([[0, -2.4, 0.4], [0, -3.3, 2], [0, -2.6, 3.1], [0, -1.6, 3.2]], 0.2, BRASS, 12, 6)
  b.lathe([[0.4, -1.7], [0.9, -1.4], [0.8, -1.1]], BRASS, { at: [0, 0, 3.2] }, 12); b.ball(1.35, 0, 0, 3.2, { color: '#ffc583', glow: 2.5 }, 14)
  b.base = keep
}

/** Loses, das bei Erschütterung wackelt: Bilder, Uhr, Hut */
function loose(b: Builder) {
  const frame = (cell: Parameters<Builder['picture']>[0], w: number, h: number, x: number, y: number, i: number, gold = true) => {
    b.pivot = [x, y + h / 2 + 2, BACK, i]; const z = BACK + 1, l: Look = gold ? { color: '#9a6d2c', gloss: 0.5, metal: 0.8 } : WOOD_DARK, t = 0.9
    b.picture(cell, w, h, x, y, z + 0.25, { gloss: 0.6 }); for (const s of [-1, 1]) { b.box(w + t * 2, t, 0.9, x, y + s * (h / 2 + t / 2), z, l); b.box(t, h, 0.9, x + s * (w / 2 + t / 2), y, z, l) }
    b.box(w + 0.2, 0.18, 0.2, x, y - h / 2, z + 0.5, BRASS); b.box(0.05, 2.4, 0.05, x - w * 0.18, y + h / 2 + 1.7, z - 0.2, BRASS, [0, 0, -0.75]); b.box(0.05, 2.4, 0.05, x + w * 0.18, y + h / 2 + 1.7, z - 0.2, BRASS, [0, 0, 0.75])
  }
  frame('ship', 11, 8.2, -31, 27, 1); frame('lemons', 6.4, 6.4, -27.6, 16.4, 2, false); frame('coast', 6.4, 6.4, -36, 16.2, 3); frame('temple', 9, 6.8, -42.6, 27, 4, false)
  // Fedora am Garderobenständer
  b.pivot = [-24.4, 9.5, -66, 5]; const felt: Look = { color: '#191512', gloss: 0.22, kind: 'velvet' }, keep = b.base
  b.base = new THREE.Matrix4().compose(new THREE.Vector3(-14.9, 9.6, -63.6), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0.5, 0.2)), new THREE.Vector3(1.12, 1.12, 1.25))
  b.pivot = [-14.9, 11, -63.6, 5]
  b.lathe([[1.75, 0], [1.7, 1.5], [1.5, 2.2], [0.9, 2.35], [0.35, 1.9], [0, 1.75]], felt, {}, 20); b.lathe([[1.7, 0.05], [2.4, -0.1], [3.05, 0.12], [3.1, 0.22], [2.4, 0.02], [1.7, 0.15]], felt, {}, 24); b.lathe([[1.8, 0.1], [1.78, 0.75]], { color: '#4b1218', gloss: 0.5 }, {}, 20)
  b.base = keep
}
function coatStand(b: Builder, x: number, z: number) {
  b.cyl(0.42, 0.5, 26, x, FLOOR + 13, z, WOOD_DARK, 10); b.lathe([[0, 0], [0.8, -0.3], [0.5, -1.2], [0.42, -1.4]], BRASS, { at: [x, FLOOR + 27.2, z] }, 10)
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.6, c = Math.cos(a), s = Math.sin(a); b.tube([[x, FLOOR + 22, z], [x + c * 2, FLOOR + 21.6, z + s * 2], [x + c * 3.2, FLOOR + 23.4, z + s * 3.2], [x + c * 2.7, FLOOR + 25, z + s * 2.7]], 0.24, WOOD_DARK, 12, 5); b.tube([[x, FLOOR + 4, z], [x + c * 2.4, FLOOR + 2.8, z + s * 2.4], [x + c * 3.6, FLOOR + 0.2, z + s * 3.6]], 0.34, WOOD_DARK, 8, 5) }
  // Schal
  b.tube([[x + 1.8, FLOOR + 23, z + 2], [x + 2.2, FLOOR + 18, z + 2.4], [x + 2, FLOOR + 11, z + 2.5]], 0.75, { color: '#6d1a1e', gloss: 0.1, kind: 'velvet' }, 10, 6)
}

/** Weiche Schatten unter Möbeln, von oben gemalt */
function floorShade() {
  const W = 192, H = 248, [c, g] = canvas(W, H), X = (x: number) => ((x + SIDE) / (SIDE * 2)) * W, Z = (z: number) => ((z - BACK) / (FRONT - BACK)) * H, k = W / (SIDE * 2)
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.filter = 'none'
  const blob = (x: number, z: number, r: number, a: number) => { const q = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * k); q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(0.55, `rgba(0,0,0,${a * 0.75})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H) }
  blob(0, 0, 8, 0.75); for (const [x, z] of CHAIRS) blob(x, z, 10, 0.95); blob(-11.5, -57, 9, 0.8); blob(-31, -44, 9, 0.8); for (const x of [23, 31, 39]) blob(x, -45, 5, 0.7); blob(-16, -64, 6, 0.6)
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(X(12 - i), Z(-60), W, Z(-50 + i * 0.9) - Z(-60)) }
  g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 0, W, 6)
  const t = new THREE.CanvasTexture(c); t.flipY = false; return t
}
const CHAIRS: [number, number, number][] = [[3.6, -18.4, -0.2], [-17.6, -3.4, 1.42], [17.8, -1.2, -1.66]]

export function createInterior(sh: Shared) {
  const group = new THREE.Group(), main = new Builder(), wobbly = new Builder(true)
  shell(main); for (const s of [-1, 1]) curtain(main, s)
  main.cyl(0.4, 0.4, 43, 0, 41.4, BACK + 3, BRASS, 8, [0, 0, Math.PI / 2]); for (const s of [-1, 1]) main.ball(0.95, s * 21.8, 41.4, BACK + 3, BRASS, 10)
  bar(main); espresso(main, 18, -55.5, 1.12); coatStand(main, -16.6, -65)
  for (const [x, z, t] of CHAIRS) armchair(main, x, z, t)
  bistro(main, -11.5, -57); tableLamp(main, -11.5, -57); chair(main, -20.4, -55, 1.35); chair(main, -4.6, -61.5, -0.9)
  bistro(main, -31, -44); chair(main, -38.5, -41, 1.9); chair(main, -29, -53, 0.2); main.lathe([[0.3, 0], [1, 0.1], [1.1, 0.5], [1.05, 0.9]], { color: '#cfc6b4', gloss: 0.6 }, { at: [-29.5, 0, -42.5] }, 14)
  sconce(main, -20.5, 21, BACK + 1.8); sconce(main, 20.5, 21, BACK + 1.8); sconce(main, -SIDE + 0.4, 24, -52, Math.PI / 2)
  loose(wobbly)
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; group.add(o); return o }
  add(main.build(), roomMaterial(sh)); add(wobbly.build(), roomMaterial(sh, { loose: true }))
  const floor = new THREE.PlaneGeometry(SIDE * 2, FRONT - BACK).rotateX(-Math.PI / 2).translate(0, FLOOR, (FRONT + BACK) / 2), n = floor.attributes.position!.count
  floor.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); floor.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n * 4), 4))
  add(floor, roomMaterial(sh, { tile: true, floorShade: floorShade() }))
  group.add(...bottles(sh))
  return group
}

/** Flaschenregal: drei Formen, je ein Zeichenaufruf */
function bottles(sh: Shared) {
  let tint = ['#c8792a', '#4f7a34', '#a8431c', '#d8a850', '#7a2a14', '#3a6a4a', '#b9682a', '#8a2422', '#d9c49a', '#55702c']
  const r = makeRandom(41), shapes: [number, number][][] = [
    [[0, 0], [0.85, 0], [0.92, 0.3], [0.92, 3.5], [0.7, 4.3], [0.32, 5], [0.3, 6.3], [0.38, 6.35], [0.38, 6.8], [0, 6.85]],
    [[0, 0], [1.15, 0], [1.25, 0.4], [1.2, 2.9], [0.8, 3.9], [0.36, 4.3], [0.34, 5], [0.5, 5.1], [0.5, 5.7], [0, 5.8]],
    [[0, 0], [0.7, 0], [0.75, 0.3], [0.6, 2.2], [0.72, 3.6], [0.34, 4.8], [0.28, 6.2], [0.45, 6.4], [0.2, 7.1], [0, 7.2]],
  ]
  const spots: { p: [number, number, number]; s: number; c: string }[][] = [[], [], []]
  const put = (x: number, y: number, z: number) => { const c = tint[Math.floor(r() * tint.length)]!; spots[Math.floor(r() * 3)]!.push({ p: [x, y, z], s: 0.86 + r() * 0.18, c }) }
  for (const y of SHELVES) for (let x = 25; x < 45.4; x += 1.75 + r() * 0.95) { if (Math.abs(((x - 23.6) % 7.467) - 0.1) < 1 || ((x - 23.6) % 7.467) > 6.5 || r() < 0.08) continue; put(x, y, BACK + 2.4 + r() * 1.2) }
  for (const [x, z] of [[27.5, -57], [29.2, -56.4], [30.6, -57.2], [40, -57], [42.4, -56.6]] as const) put(x, 7.05, z)
  tint = ['#3a5a2c']; put(-13.8, 0, -55.6); put(-32.4, 0, -45)
  const mat = bottleMaterial(sh), d = new THREE.Object3D(), c = new THREE.Color()
  return shapes.map((pts, k) => {
    const g = new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 14), list = spots[k]!, m = new THREE.InstancedMesh(g, mat, list.length), glass = new Float32Array(list.length * 4)
    list.forEach((o, i) => { d.position.set(...o.p); d.scale.setScalar(o.s); d.rotation.y = r() * 6; d.updateMatrix(); m.setMatrixAt(i, d.matrix); c.set(o.c); glass.set([c.r, c.g, c.b, r()], i * 4) })
    g.setAttribute('aGlass', new THREE.InstancedBufferAttribute(glass, 4)); m.frustumCulled = false
    return m
  })
}
