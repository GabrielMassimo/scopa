import * as THREE from 'three'
import { CARD_H, CARD_W } from '../cards/geometry.ts'
import type { CardView } from '../cards/card.ts'
import { outBack, outCubic } from '../core/ease.ts'
import { lerp } from '../core/util.ts'
import { frame } from '../fx/lay/frame.ts'
import { exposure } from '../fx/lay/motion.ts'
import { takeOptions } from '../game/rules.ts'
import { rankOf, suitOf, type CardId, type HandState, type Move } from '../game/types.ts'
import { cardTitle } from '../ui/cardpic.ts'
import type { Ui } from '../ui/ui.ts'
import type { Director } from './director.ts'

export const cardName = (id: CardId) => cardTitle(suitOf(id), rankOf(id))
const list = (ids: CardId[]) => ids.map((id) => rankOf(id)).sort((a, b) => a - b).join(' + ')

/**
 * Handkarte wählen und spielen: antippen hebt sie an und zeigt, was sie nimmt. Nochmal tippen, eine der umrandeten
 * Tischkarten antippen oder die Karte hinaufziehen spielt sie. Bei mehreren Möglichkeiten wählt man erst die Karten auf
 * dem Tisch oder das Feld darunter. Ein Tipp daneben spielt nie.
 */
export class Input {
  private dir: Director
  private ui: Ui
  private host: HTMLElement
  private ray = new THREE.Raycaster()
  private state: HandState | null = null
  private done: ((m: Move) => void) | null = null
  private sel: number | null = null
  private opts: CardId[][] = []
  private opt = 0
  /** Angehobene Tischkarten, und wer die Helligkeit einer Karte gerade führt */
  private raised = new Set<CardId>()
  private shades = new Map<CardView, symbol>()
  private drag: { i: number; id: number; x: number; y: number; lx: number; ly: number; moved: boolean; was: boolean; vy: number } | null = null
  constructor(dir: Director, ui: Ui) {
    this.dir = dir; this.ui = ui
    this.host = dir.fx.stage.renderer.domElement
    this.host.addEventListener('pointerdown', this.down); this.host.addEventListener('pointermove', this.move)
    this.host.addEventListener('pointerup', this.up); this.host.addEventListener('pointercancel', this.cancel)
    addEventListener('keydown', this.key)
    // Nach dem Drehen liegen alle Karten in Grundstellung, die gewählte hebt sich wieder an
    dir.fx.stage.onResize(() => { if (this.state && this.sel !== null) this.look() })
  }
  /** Wartet auf den Zug des Menschen */
  choose(state: HandState): Promise<Move> {
    this.state = state; this.sel = null; this.opts = []
    this.report()
    return new Promise((ok) => { this.done = ok })
  }
  /** Bricht eine offene Wahl ab (Rückkehr ins Menü) */
  abort() { this.clearLook(); this.state = null; this.done = null; this.drag = null; this.ui.options([], () => {}); this.ui.hint(null); this.ui.hand([], () => {}) }

  private get cards(): CardView[] { return this.dir.hands[0].map((id) => this.dir.card(id)) }
  private pickAt(x: number, y: number): { hand: number | null; table: CardId | null } {
    const r = this.host.getBoundingClientRect(), cam = this.dir.fx.stage.rig.camera
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), cam)
    const hit = (c: CardView, grow: number) => {
      const inv = c.root.matrixWorld.clone().invert(), o = this.ray.ray.origin.clone().applyMatrix4(inv), d = this.ray.ray.direction.clone().transformDirection(inv)
      if (Math.abs(d.y) < 1e-5) return false
      const t = -o.y / d.y; return t > 0 && Math.abs(o.x + d.x * t) < CARD_W / 2 + grow && Math.abs(o.z + d.z * t) < CARD_H / 2 + grow
    }
    const cards = this.cards; let hand: number | null = null
    cards.forEach((c, i) => { if (hit(c, 0.06)) hand = i })
    if (hand !== null) return { hand, table: null }
    return { hand, table: this.dir.table.find((id) => hit(this.dir.card(id), 0.08)) ?? null }
  }
  private select(i: number | null) {
    if (!this.state) return
    if (this.sel !== i) this.dir.fx.audio.play('cardLift')
    this.sel = i; this.opt = 0
    this.opts = i === null ? [] : takeOptions(this.state.table, this.state.hands[0][i]!, this.state.rules).filter((o) => o.length)
    this.look(); this.report()
  }
  /** Das schon gewählte Feld nochmal antippen spielt */
  private pickOption(i: number) { if (i === this.opt) { this.play(); return } this.opt = i; this.dir.fx.audio.play('uiTap'); this.look(); this.report() }
  /** Handkarte deutlich anheben. Was sie nimmt, hebt sich leicht und bekommt einen roten Rand, was auch ginge, einen ockerfarbenen. Der Rest tritt zurück. */
  private look() {
    const L = this.dir.fx.layout, cards = this.cards
    cards.forEach((c, i) => {
      const p = L.hand(0, cards.length, i)
      // Im Querformat liegen Hand und Tisch dicht beieinander, dort steigt sie nur nach oben. Die anderen rücken kaum weg, sonst schnitte der Bildrand sie ab
      if (i === this.sel) { p.pos.y += lerp(0.5, 0.3, L.wide); p.pos.z -= lerp(0.55, 0, L.wide); p.scale *= 1.07 } else if (this.sel !== null) p.pos.z += 0.03
      this.shade(c, this.sel === null || i === this.sel ? 1 : 0.84)
      if (this.drag?.moved && this.drag.i === i) return
      void c.fly(p, { dur: 0.22, ease: i === this.sel ? outBack : outCubic })
    })
    const chosen = new Set(this.opts[this.opt] ?? []), maybe = new Set(this.opts.flat())
    this.mark(chosen, maybe, this.sel !== null && this.opts.length > 0 ? 0.72 : 1)
  }
  private mark(chosen: Set<CardId>, maybe: Set<CardId>, others: number) {
    const { fx, table } = this.dir, poses = fx.layout.table(table), far = Math.min(...poses.map((p) => p.pos.z)), near = Math.max(...poses.map((p) => p.pos.z))
    table.forEach((id, i) => {
      // Bei zwei Reihen bleibt die hintere liegen, sonst stieße sie durch die Handkarten des Gegners
      const c = this.dir.card(id), p = poses[i]!, up = near - far > 1 && p.pos.z - far < 0.5 ? 0 : chosen.has(id) ? 0.24 : maybe.has(id) ? 0.1 : 0
      frame(fx, c, chosen.has(id) ? 'nimmt' : maybe.has(id) ? 'geht' : null)
      p.pos.y += up; this.shade(c, maybe.has(id) ? exposure(fx, p.pos) * 0.97 : others)
      if (!up && !this.raised.has(id)) return
      if (up) this.raised.add(id); else this.raised.delete(id)
      void c.fly(p, { dur: 0.2, ease: up ? outBack : outCubic })
    })
  }
  private shade(c: CardView, to: number) {
    const { clock } = this.dir.fx, u = c.u.uTone, from = u.value, own = this.shades.get(c) ?? Symbol('ton')
    this.shades.set(c, own); clock.cancel(own)
    if (from !== to) void clock.tween(0.18, (t) => { u.value = lerp(from, to, t) }, outCubic, { owner: own })
  }
  private clearLook() { for (const c of this.cards) this.shade(c, 1); this.mark(new Set(), new Set(), 1) }
  private report() {
    const s = this.state; if (!s) return
    this.ui.hand(s.hands[0].map((id, i) => {
      const o = takeOptions(s.table, id, s.rules).filter((x) => x.length)
      return { id, selected: i === this.sel, label: `${cardName(id)}, ${o.length ? `nimmt ${o.map(list).join(' oder ')}` : 'ablegen'}` }
    }), (i) => (i === this.sel ? this.play() : this.select(i)))
    this.ui.options(this.opts.length > 1 ? this.opts.map((o, i) => ({ cards: o, label: o.map(cardName).join(' und '), selected: i === this.opt })) : [], (i) => this.pickOption(i))
    this.ui.hint(this.sel === null ? 'Du bist dran' : this.opts.length ? 'Nochmal tippen: nehmen' : 'Nochmal tippen: ablegen')
  }
  private play() {
    const s = this.state, done = this.done; if (!s || !done || this.sel === null) return
    const m: Move = { card: s.hands[0][this.sel]!, take: this.opts[this.opt] ?? [] }
    this.abort(); done(m)
  }
  private down = (e: PointerEvent) => {
    if (!this.state || this.drag || e.button !== 0) return
    const { hand, table } = this.pickAt(e.clientX, e.clientY)
    if (hand !== null) {
      this.drag = { i: hand, id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, was: this.sel === hand, vy: 0 }
      try { this.host.setPointerCapture(e.pointerId) } catch { /* Zeiger schon weg */ }
      if (this.sel !== hand) this.select(hand)
    } else if (this.sel !== null) {
      if (table === null) { this.select(null); return }
      if (this.opts[this.opt]?.includes(table)) { this.play(); return }
      const k = this.opts.findIndex((o) => o.includes(table))
      if (k >= 0) this.pickOption(k); else this.refuse()
    }
  }
  /** Die angetippte Tischkarte passt nicht zur gewählten Handkarte: sagen statt spielen */
  private refuse() {
    const i = this.sel, state = this.state
    this.ui.hint(this.opts.length ? 'Das passt nicht zusammen' : 'Diese Karte nimmt hier nichts', true)
    void this.dir.fx.clock.wait(1.8).then(() => { if (this.state === state && this.sel === i && !this.drag) this.report() })
  }
  private move = (e: PointerEvent) => {
    const d = this.drag; if (!d || d.id !== e.pointerId || !this.state) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 9) return
    d.moved = true
    const c = this.cards[d.i]; if (!c) return
    const stage = this.dir.fx.stage, cam = stage.rig.camera, base = this.dir.fx.layout.hand(0, this.cards.length, d.i)
    const dist = cam.position.distanceTo(base.pos), k = (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * dist) / stage.height
    base.pos.x += dx * k; base.pos.z += dy * k * 0.95; base.pos.y += 0.6
    stage.stirred = true; c.halt(); c.root.position.lerp(base.pos, 0.6); c.root.quaternion.slerp(base.quat, 0.3)
    // Selbst gerechnet, movementX gibt es auf älteren iPhones nicht
    const mx = e.clientX - d.lx, my = e.clientY - d.ly; d.lx = e.clientX; d.ly = e.clientY
    c.u.uTwist.value = THREE.MathUtils.clamp(mx * 0.012, -0.25, 0.25); c.bend(THREE.MathUtils.clamp(-my * 0.02, -0.4, 0.4))
    d.vy = my
  }
  private up = (e: PointerEvent) => {
    const d = this.drag; if (!d || d.id !== e.pointerId) return
    this.drag = null
    if (!this.state) return
    const c = this.cards[d.i]; if (c) { c.bend(0); c.u.uTwist.value = 0 }
    if (d.moved) {
      if (d.y - e.clientY > this.dir.fx.stage.height * 0.1 || d.vy < -14) {
        if (this.opts.length > 1) {
          // Über einer Tischkarte losgelassen: diese Möglichkeit nehmen. Daneben: die schon gewählte, sonst erst nachfragen
          const { table } = this.pickAtTable(e.clientX, e.clientY)
          const k = table === null ? (d.was ? this.opt : -1) : this.opts[this.opt]!.includes(table) ? this.opt : this.opts.findIndex((o) => o.includes(table))
          if (k < 0) { this.look(); this.report(); return }
          this.opt = k
        }
        this.play()
      } else this.look()
    } else if (d.was) this.play()
  }
  private pickAtTable(x: number, y: number) { const keep = this.dir.hands[0]; this.dir.hands[0] = []; try { return this.pickAt(x, y) } finally { this.dir.hands[0] = keep } }
  private cancel = () => { const c = this.drag && this.cards[this.drag.i]; if (c) { c.bend(0); c.u.uTwist.value = 0 } this.drag = null; if (this.state) this.look() }
  private key = (e: KeyboardEvent) => {
    if (!this.state || document.querySelector('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey || (e.target instanceof HTMLElement && e.target.closest('button, input, select, [role=dialog]'))) return
    const n = this.state.hands[0].length
    if (/^[1-3]$/.test(e.key) && Number(e.key) <= n) { const i = Number(e.key) - 1; if (i === this.sel) this.play(); else this.select(i) }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') this.select(((this.sel ?? (e.key === 'ArrowRight' ? -1 : n)) + (e.key === 'ArrowRight' ? 1 : -1) + n) % n)
    else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && this.opts.length > 1) this.pickOption((this.opt + 1) % this.opts.length)
    else if (e.key === 'Enter' || e.key === ' ') this.play()
    else if (e.key === 'Escape') this.select(null)
    else return
    e.preventDefault()
  }
}
