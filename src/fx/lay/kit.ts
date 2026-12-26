import * as THREE from 'three'
import type { Fx } from '../context.ts'
import { burst } from '../particles.ts'

const warmed = new WeakSet<THREE.WebGLRenderer>()
/**
 * Übersetzt die Teilchen (particles.ts) vorab, mehrfach rufen kostet nichts. Mit gesetztem Zielbild, sonst passt der
 * Farbraum nicht und three übersetzt mitten im Effekt noch einmal.
 */
export function warm(fx: Fx) {
  const r = fx.stage.renderer
  if (warmed.has(r)) return
  warmed.add(r)
  const g = new THREE.Group()
  // Ein Schwall, der nie läuft: Sein Programm bleibt dadurch im Speicher
  const never = { tween: (_: number, step: (t: number) => void) => { step(0); return new Promise<void>(() => {}) }, wait: () => Promise.resolve() } as unknown as Fx['clock']
  const still = { stage: { q: fx.stage.q, rig: fx.stage.rig, renderer: r, height: fx.stage.height, scene: g } as unknown as Fx['stage'], clock: never }
  void burst(still, { at: new THREE.Vector3(), count: 1 })
  const old = r.getRenderTarget()
  r.setRenderTarget(fx.stage.post.target)
  void r.compileAsync(g, fx.stage.rig.camera, fx.stage.scene).catch(() => {})
  r.setRenderTarget(old)
}
