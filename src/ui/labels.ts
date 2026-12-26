import * as THREE from 'three'
import type { Stage } from '../stage/stage.ts'
import { outBack } from '../core/ease.ts'
import { reducedMotion } from '../core/util.ts'
import { h } from './dom.ts'
import { thing } from './print/things.ts'

/** Kurze Schriften, die an einem Punkt der Szene hängen. Aussehen in css/hud.css: `summe` ist ein Papierschild, `zuruf`, `gold` und `klein` sind Plakatschrift. */
export class Labels {
  readonly el = document.createElement('div')
  private stage: Stage
  constructor(stage: Stage, host: HTMLElement) { this.stage = stage; this.el.className = 'labels'; this.el.setAttribute('aria-hidden', 'true'); host.append(this.el) }
  /** Text springt auf, steht `dur` Sekunden und verschwindet. `kind` ist eine CSS-Klasse. */
  async pop(text: string, at: THREE.Vector3, o: { dur?: number; kind?: 'summe' | 'zuruf' | 'gold' | 'klein'; rise?: number } = {}) {
    const kind = o.kind ?? 'summe', [left, sum] = text.split('= '), d = h('div', { class: `label ${kind}` }, ...(kind === 'summe' && sum ? [left, '= ', h('b', null, sum)] : [text]))
    if (kind === 'summe') thing(d, { seed: 82, line: 1.7, edge: ['cut', 'torn', 'cut', 'torn'] })
    this.el.append(d)
    const p = at.clone(), s = new THREE.Vector2(), calm = reducedMotion(), fit = Math.min(1, (this.stage.width - 28) / Math.max(1, d.offsetWidth)), half = (d.offsetWidth * fit) / 2 + 10, top = (d.offsetHeight * fit) / 2 + 12
    const place = (k: number, op: number) => {
      this.stage.post.toScreen(p, s)
      const w = this.stage.width, x = half * 2 > w ? w / 2 : Math.min(w - half, Math.max(half, s.x * w)) // nie über den Rand hinaus
      d.style.transform = `translate(${x}px, ${Math.max(top, (1 - s.y) * this.stage.height)}px) translate(-50%, -50%) rotate(-2deg) scale(${(calm ? 1 : k) * fit})`; d.style.opacity = String(op)
    }
    const c = this.stage.clock
    await c.tween(0.28, (t) => place(0.4 + 0.6 * t, Math.min(1, t * 1.6)), outBack)
    await c.tween(o.dur ?? 0.6, (t) => { p.y = at.y + (o.rise ?? 0.15) * t; place(1, 1) })
    await c.tween(0.22, (t) => place(1 + 0.12 * t, 1 - t))
    d.remove()
  }
  clear() { this.el.replaceChildren() }
}
