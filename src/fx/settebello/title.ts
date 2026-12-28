import * as THREE from 'three'
import { inBack, outBack } from '../../core/ease.ts'
import { clamp, lerp } from '../../core/util.ts'
import { KEEP } from '../../stage/salon/pictures.ts'
import type { Look } from './look.ts'
import type { View } from './view.ts'

const W = 1400, H = 560, FONT = "'Rakkas', 'Rockwell', Georgia, serif", WORD = 'Settebello!'

/** Schriftzug wie vom Schildermaler: cremefarbene Buchstaben im Bogen, farbiger Klotzschatten, Tuschekontur. */
function paint(c: HTMLCanvasElement, look: Look['title']) {
  const g = c.getContext('2d')!, size = 330
  g.clearRect(0, 0, W, H); g.font = `400 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'
  const wide = [...WORD].map((ch) => g.measureText(ch).width * 0.985), total = wide.reduce((a, b) => a + b, 0), k = Math.min(1, (W - 150) / total)
  const each = (draw: (ch: string) => void) => {
    let x = -total / 2
    ;[...WORD].forEach((ch, i) => {
      const mid = x + wide[i]! / 2, u = mid / (total / 2); x += wide[i]!
      // Bogen: in der Mitte höher, außen größer, wie beim Schriftzug SCOPA
      g.save(); g.translate(W / 2 + mid * k - 14, H * 0.66 + 74 * u * u); g.rotate(0.17 * u); g.scale(k * (1 + 0.1 * u * u), k * (1.02 + 0.16 * u * u)); draw(ch); g.restore()
    })
  }
  const DEEP = 30
  g.strokeStyle = g.fillStyle = look.line; g.lineWidth = 26
  for (let d = 0; d <= DEEP; d += 3) { g.save(); g.translate(d, d * 0.85); each((ch) => g.strokeText(ch, 0, 0)); g.restore() }
  g.fillStyle = look.block
  for (let d = DEEP; d >= 0; d -= 2) { g.save(); g.translate(d, d * 0.85); each((ch) => g.fillText(ch, 0, 0)); g.restore() }
  g.fillStyle = look.face; each((ch) => g.fillText(ch, 0, 0))
}

export class Title {
  readonly mesh: THREE.Mesh
  readonly texture: THREE.CanvasTexture
  /** Schrift geladen und gemalt */
  readonly ready: Promise<void>
  private size = 1
  private home = new THREE.Vector3()
  private turn = new THREE.Quaternion()
  private out = new THREE.Vector3()
  constructor(look: Look['title']) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; paint(c, look)
    const t = this.texture = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
    // Die Schrift kommt manchmal erst nach dem Bauen an
    this.ready = document.fonts.load(`400 100px ${FONT}`, WORD).then(() => { paint(c, look); t.needsUpdate = true }, () => {})
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, H / W), new THREE.ShaderMaterial({
      uniforms: { tWord: { value: t } }, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tWord; varying vec2 vUv; ${KEEP} void main(){ vec4 c = texture2D(tWord, vUv); if (c.a < 0.01) discard; gl_FragColor = vec4(keepPaint(c.rgb), c.a); }`,
    }))
    this.mesh.renderOrder = 25; this.mesh.frustumCulled = false
  }
  /** Mitte an der Bildstelle v, Breite als Anteil der Bildbreite */
  place(scene: THREE.Scene, view: View, v: number, share: number, aspect: number) {
    this.home.copy(view.over(0.5, v, 3.4)); this.size = view.tall(this.home) * aspect * share; this.out.copy(view.out)
    this.turn.setFromRotationMatrix(new THREE.Matrix4().makeBasis(view.right, view.up, view.out)); this.mesh.visible = false; scene.add(this.mesh)
  }
  /** `t` Sekunden seit dem Schlag, `end` wann das Wort wieder verschwunden ist */
  frame(t: number, end: number) {
    const m = this.mesh, on = clamp((t - 0.05) / 0.13), off = clamp((t - end + 0.2) / 0.2)
    m.visible = on > 0 && off < 1; if (!m.visible) return
    const boil = Math.floor(t * 12) % 3 - 1, k = lerp(1.6, 1, outBack(on)) * (1 - inBack(off))
    m.position.copy(this.home); m.scale.setScalar(this.size * Math.max(0, k)); m.quaternion.copy(this.turn).multiply(tilt.setFromAxisAngle(Z, 0.075 + 0.006 * boil - 0.25 * (1 - on)))
  }
  hide() { this.mesh.removeFromParent() }
}
const Z = new THREE.Vector3(0, 0, 1), tilt = new THREE.Quaternion()
