import * as THREE from 'three'
import type { Fx } from '../context.ts'
import { HandShadow } from './hand.ts'
import { Ribbon } from './ribbon.ts'

const done = new WeakSet<THREE.WebGLRenderer>()
/** Übersetzt Band, Schweif und Handschatten vorab, damit der erste Stich nicht ruckelt. Mehrfach rufen kostet nichts. */
export function warmCapture(fx: Fx) {
  const { renderer: r, rig, post, scene } = fx.stage
  if (done.has(r)) return
  done.add(r)
  const group = new THREE.Group(), still = { stage: { scene: group, rig } } as unknown as Fx, gold = new THREE.Color(1, 0.7, 0.2)
  const all = [new Ribbon(still, gold, 4), new Ribbon(still, gold, 4, true), new HandShadow(still, 0)]
  const old = r.getRenderTarget()
  // Mit gesetztem Zielbild, sonst passt der Farbraum nicht und three übersetzt später noch einmal
  r.setRenderTarget(post.target); r.compile(group, rig.camera, scene); r.setRenderTarget(old)
  for (const o of all) o.dispose()
}
