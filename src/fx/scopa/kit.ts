import * as THREE from 'three'
import type { Fx } from '../context.ts'
import { warm } from '../lay/kit.ts'
import { Broom } from './broom.ts'
import { Cracks } from './cracks.ts'
import { Title } from './title.ts'
import { FireRing, Funnel, Tails, Threads } from './wind.ts'

/** Alles, was die Scopa braucht. Einmal gebaut, liegt unsichtbar in der Szene und wird immer wieder verwendet. */
export class Kit {
  readonly root = new THREE.Group()
  readonly title: Title
  readonly broom: Broom
  readonly cracks = new Cracks()
  readonly threads: Threads
  readonly funnel = new Funnel()
  readonly tails = new Tails(12)
  readonly fire = new FireRing()
  /** Gemeinsame Zeit aller Shader */
  readonly time = { value: 0 }
  constructor(fx: Fx) {
    const many = fx.stage.q.particles
    this.title = new Title(fx.stage.renderer, this.time, fx.stage.q.level === 'low' ? 5 : 8)
    this.broom = new Broom(Math.round(90 + 210 * many))
    this.threads = new Threads(Math.round(26 + 44 * many))
    // Die Shader halten ihre Stellgrößen als Verweis, so läuft überall dieselbe Uhr
    for (const m of [this.cracks.mesh, this.threads.mesh, this.funnel.mesh, this.fire.mesh]) (m.material as THREE.ShaderMaterial).uniforms.uTime = this.time
    this.root.add(this.title.group, this.broom.group, this.cracks.mesh, this.threads.mesh, this.funnel.mesh, this.tails.mesh, this.fire.mesh)
    this.root.visible = false
  }
  reset() {
    this.root.visible = false
    this.title.reset(); this.broom.reset(); this.cracks.reset(); this.tails.reset()
    for (const m of [this.threads.mesh, this.funnel.mesh, this.fire.mesh]) m.visible = false
    this.threads.u.uAmt.value = this.funnel.u.uAmt.value = this.fire.u.uAmt.value = 0; this.threads.u.uMode.value = 0
  }
}

let kit: Kit | null = null, home: Fx['stage'] | null = null
export function getKit(fx: Fx): Kit {
  if (kit && home === fx.stage) return kit
  kit = new Kit(fx); home = fx.stage
  fx.stage.scene.add(kit.root)
  // Programme so übersetzen, wie sie später gebraucht werden: Der Bildlauf zeichnet in einen Puffer, nicht direkt auf die Fläche
  const r = fx.stage.renderer, before = r.getRenderTarget(), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })
  kit.root.visible = true; r.setRenderTarget(rt); r.compile(kit.root, fx.stage.rig.camera, fx.stage.scene); r.setRenderTarget(before); rt.dispose()
  kit.reset()
  // Funken und Ringe ebenso, sonst ruckelt genau der Einschlag
  warm(fx)
  return kit
}
