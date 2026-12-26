import * as THREE from 'three'
import type { Fx } from '../context.ts'
import { bigWeb, Crack, smallWeb } from './cracks.ts'
import { Debris } from './debris.ts'
import { Title } from './letters.ts'
import { Star } from './star.ts'
import { Wisp } from './wisp.ts'

/** Alles, was die Scopa braucht. Einmal gebaut, liegt unsichtbar in der Szene und wird immer wieder verwendet. */
export class Kit {
  readonly root = new THREE.Group()
  readonly title = new Title()
  readonly star = new Star()
  readonly crack = new Crack(bigWeb())
  /** Je Buchstabe ein kleiner Riss */
  readonly small: Crack[]
  readonly wisp = new Wisp()
  readonly debris: Debris
  constructor(fx: Fx) {
    const web = smallWeb(); this.small = Array.from({ length: 5 }, () => new Crack(web))
    this.debris = new Debris(Math.round(70 + 110 * fx.stage.q.particles))
    this.root.add(this.wisp.group, this.star.group, this.crack.mesh, ...this.small.map((c) => c.mesh), this.title.group, this.debris.mesh)
    // Asche darf noch rieseln, wenn das Spiel schon weitergeht
    fx.clock.onTick((dt) => this.debris.tick(dt))
  }
  reset() { this.title.reset(); this.star.hide(); this.crack.reset(); for (const c of this.small) c.reset(); this.wisp.group.visible = false }
}

let kit: Kit | null = null, home: Fx['stage'] | null = null
export function getKit(fx: Fx): Kit {
  if (kit && home === fx.stage) return kit
  kit = new Kit(fx); home = fx.stage
  fx.stage.scene.add(kit.root)
  // Programme so übersetzen, wie sie später gebraucht werden: Der Bildlauf zeichnet in einen Puffer, nicht direkt auf die Fläche
  const r = fx.stage.renderer, before = r.getRenderTarget(), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), hidden: THREE.Object3D[] = []
  kit.root.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true } })
  r.setRenderTarget(rt); r.compile(kit.root, fx.stage.rig.camera, fx.stage.scene); r.setRenderTarget(before); rt.dispose()
  for (const o of hidden) o.visible = false
  return kit
}
