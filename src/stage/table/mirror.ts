import * as THREE from 'three'
import type { Stage } from '../stage.ts'

/** Ebene, in der alles liegt, was sich im Marmor spiegelt */
export const MIRROR_LAYER = 1
/** Höhe, ab der eine Karte gespiegelt wird. Liegende Karten verdecken ihr Spiegelbild ohnehin, Stapel (kleiner skaliert) auch. */
const LIFT = 0.1

/**
 * Weiche Spiegelung in der Politur: Nur schwebende Karten, Handkarten und die Tasse werden noch einmal klein
 * gezeichnet (eine Handvoll Zeichenaufrufe). Auf „low" fällt sie weg.
 */
export class Mirror {
  readonly target: THREE.WebGLRenderTarget
  readonly matrix = new THREE.Matrix4()
  private cam = new THREE.PerspectiveCamera()
  private stage: Stage
  private lights = 0
  private busy = false
  constructor(stage: Stage) {
    this.stage = stage
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 })
    this.cam.layers.set(MIRROR_LAYER)
  }
  resize() {
    const s = this.stage, k = s.renderer.getPixelRatio() * (s.q.level === 'high' ? 0.45 : 0.36)
    this.target.setSize(Math.max(4, Math.round(s.width * k)), Math.max(4, Math.round(s.height * k)))
  }
  /** Aus onBeforeRender der Tischplatte gerufen, Kamera und Weltlagen sind dann aktuell */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, main: THREE.Camera) {
    if (this.busy) return
    const cam = this.cam, src = main as THREE.PerspectiveCamera
    if (src.position.y < 0.05) return
    // Alle Lichter müssen auch in dieser Ebene liegen, sonst übersetzt three die Materialien neu
    if (this.lights < 3 && this.lights++ >= 0) scene.traverse((o) => { if ((o as THREE.Light).isLight) o.layers.enable(MIRROR_LAYER) })
    for (const root of scene.children) {
      const card = root.children[0]
      if (!card?.userData.card) continue
      const up = root.visible && root.position.y > (root.scale.x < 0.79 ? 0.5 : LIFT) && root.position.y < 9
      if (up) card.layers.enable(MIRROR_LAYER); else card.layers.disable(MIRROR_LAYER)
    }
    // An y = 0 gespiegelte Kamera
    cam.position.set(src.position.x, -src.position.y, src.position.z)
    const look = new THREE.Vector3(0, 0, -1).transformDirection(src.matrixWorld), up = new THREE.Vector3(0, 1, 0).transformDirection(src.matrixWorld)
    look.y *= -1; up.y *= -1
    cam.up.copy(up); cam.lookAt(cam.position.x + look.x, cam.position.y + look.y, cam.position.z + look.z)
    cam.near = src.near; cam.far = 30
    cam.projectionMatrix.copy(src.projectionMatrix); cam.projectionMatrixInverse.copy(src.projectionMatrixInverse)
    cam.updateMatrixWorld()
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
    const rt = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, bg = scene.background, color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), clear = renderer.autoClear
    this.busy = true
    renderer.shadowMap.autoUpdate = false; scene.background = null; renderer.setClearColor(0x000000, 0); renderer.autoClear = true
    renderer.setRenderTarget(this.target)
    renderer.render(scene, cam)
    renderer.setRenderTarget(rt)
    renderer.shadowMap.autoUpdate = auto; scene.background = bg; renderer.setClearColor(color, alpha); renderer.autoClear = clear
    this.busy = false
  }
}
