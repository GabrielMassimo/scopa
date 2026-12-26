// Das Nummernschild an der Tischkante: gemaltes Brett mit plastischem Titel, darunter ein Papierstreifen mit dem Satz dazu.
import * as THREE from 'three'
import { inCubic, outBack } from '../core/ease.ts'
import { clamp, makeRandom, reducedMotion } from '../core/util.ts'
import type { Player } from '../game/types.ts'
import type { Kit } from './kit.ts'
import { word } from './letters.ts'
import { CREAM, INK, paint, PAPER, RED } from './paint.ts'

interface Plate { hinge: THREE.Group; mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; letters: THREE.Group; field: string; title: number; wide: number; /** Platz für Unterlängen */ low: number }
/** Zwei Bretter wechseln sich ab */
const plates: Plate[] = []
let next = 0
function plate(): Plate {
  const i = next++ % 2, old = plates[i]; if (old) return old
  const canvas = document.createElement('canvas'), tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), paint('#ffffff', { map: tex, transparent: true, double: true, tone: 1.1 }, `schild-${i}`)); mesh.renderOrder = 1
  const hinge = new THREE.Group(); hinge.add(mesh)
  return plates[i] = { hinge, mesh, canvas, tex, letters: new THREE.Group(), field: '', title: 0, wide: 0, low: 0 }
}

export class Sign {
  /** Steht an der Tischkante, 1 Einheit = 1 Bildpunkt, y nach oben */
  readonly group = new THREE.Group()
  private k: Kit
  private now: Plate | null = null
  private text = ''
  private who: Player | null = null
  /** Ausschlag beim Urteil, klingt ab */
  private punch = 0
  constructor(k: Kit) { this.k = k }
  private get size() { const { wide, w, h } = this.k, f = wide ? clamp(h / 760, 0.62, 1.15) : clamp(w / 402, 0.85, 1.25), flat = wide ? clamp(h / 760, 0.46, 1.15) : f; return { cap: (wide ? 58 : 43) * flat, strip: (wide ? 36 : 31) * f, font: (wide ? 21 : 17.5) * f, pad: 13 * flat, edge: 5 * f, max: Math.min(w - 28, 620) } }

  /** Neues Schild klappt hoch, das alte kippt nach hinten weg */
  show(title: string, text: string, field: string) {
    const old = this.now, k = this.k, calm = reducedMotion(), p = plate(), s = this.size
    if (old) {
      if (calm) old.hinge.removeFromParent()
      else void k.track(k.tween(0.2, (t) => { old.hinge.rotation.x = -t * 1.62 }, inCubic).then(() => { if (this.now !== old) old.hinge.removeFromParent() }))
    }
    p.letters.removeFromParent(); p.letters = word(title, 'creme', { arch: 0.16 }); p.letters.scale.setScalar(s.cap)
    p.title = (p.letters.userData.wide as number) * s.cap; p.field = field; p.wide = 0; p.low = /[gpqy]/.test(title) ? s.cap * 0.17 : 0
    p.letters.position.set(0, s.strip + s.pad * 0.62 + p.low + s.cap * 0.5, 7); p.hinge.add(p.letters); this.group.add(p.hinge)
    this.now = p; this.text = text; this.who = null; this.draw()
    p.hinge.rotation.x = calm ? 0 : 1.62; p.hinge.visible = calm
    if (calm) return Promise.resolve()
    return k.wait(old ? 0.1 : 0).then(() => { p.hinge.visible = true; k.sfx('wood', { gain: 0.5, rate: 1.3 }); return k.tween(0.36, (t) => { p.hinge.rotation.x = 1.62 * (1 - outBack(t)) }) })
  }
  /** Satz auf dem Streifen. `*so*` wird hervorgehoben, `who` färbt den Streifen für die Seite, die den Punkt bekommt */
  say(text: string, who: Player | null = null, strong = false) { this.text = text; this.who = who; if (strong) this.punch = 1; this.draw() }
  tick(dt: number) {
    this.punch *= Math.exp(-dt * 8); const p = this.now; if (!p) return
    p.hinge.scale.setScalar(1 + 0.07 * this.punch)
    p.letters.children.forEach((m, i) => { m.position.y = (m.userData.home as THREE.Vector3).y + 0.3 * this.punch * Math.abs(Math.sin(i * 1.1 + this.punch * 5)) })
  }
  /** Schild fällt nach hinten um */
  drop(dur = 0.25) { const p = this.now; this.now = null; return p ? this.k.tween(dur, (t) => { p.hinge.rotation.x = -t * 1.62 }, inCubic).then(() => { p.hinge.removeFromParent() }) : Promise.resolve() }
  dispose() { for (const p of plates) { p.hinge.removeFromParent(); p.tex.dispose(); p.mesh.geometry.dispose() } this.group.removeFromParent() }

  private draw() {
    const p = this.now; if (!p) return
    const s = this.size, dpr = Math.min(3, this.k.fx.stage.renderer.getPixelRatio() * 1.15), g = p.canvas.getContext('2d')!
    const bits = this.text.split('*').map((t, i) => ({ t, bold: !!(i & 1) })).filter((b) => b.t)
    const font = (px: number) => `700 ${px}px ${this.k.face}`
    const width = (px: number) => bits.reduce((w, b) => { g.font = font(px); return w + g.measureText(b.t).width }, 0)
    let px = s.font, tw = width(px); const room = s.max - 34; if (tw > room) { px *= room / tw; tw = room }
    p.wide = Math.max(p.wide, Math.min(s.max, Math.max(p.title + s.pad * 4, tw + s.pad * 2.6, s.cap * 4.6)))
    const W = p.wide, arch = s.cap * 0.26, H = s.strip + s.pad * 1.5 + p.low + s.cap + arch, m = 8, cw = Math.ceil((W + 2 * m) * dpr), ch = Math.ceil((H + 2 * m) * dpr)
    if (p.canvas.width !== cw || p.canvas.height !== ch) { p.canvas.width = cw; p.canvas.height = ch; p.tex.dispose() }
    g.setTransform(dpr, 0, 0, dpr, m * dpr, m * dpr); g.clearRect(-m, -m, W + 2 * m, H + 2 * m)
    // Umriss: flache Schultern, gewölbte Mitte
    const board = (d: number, x = 0, y = 0) => { const a = s.cap * 0.5; g.beginPath(); g.moveTo(x + d, y + H - d); g.lineTo(x + d * 0.8, y + arch + d); g.lineTo(x + a + d * 0.4, y + arch + d); g.quadraticCurveTo(x + W / 2, y - arch * 0.75 + d, x + W - a - d * 0.4, y + arch + d); g.lineTo(x + W - d * 0.8, y + arch + d); g.lineTo(x + W - d, y + H - d); g.closePath() }
    const fill = (c: string) => { g.fillStyle = c; g.fill() }
    board(-2, 4, 4); fill(INK); board(-2.2); fill(INK); board(0); fill(CREAM); board(s.edge); fill(INK); board(s.edge + 1.8); fill(p.field)
    // Pinselspuren und Papierkorn
    const r = makeRandom(7); g.save(); g.clip()
    for (let i = 0; i < 46; i++) { g.fillStyle = i & 1 ? 'rgba(255,236,200,0.05)' : 'rgba(20,8,2,0.07)'; g.fillRect(r() * W - 60, r() * H, 60 + r() * 150, 1 + r() * 2.4) }
    g.restore()
    // Streifen mit dem Satz
    const y0 = H - s.strip, foe = this.who === 1
    g.fillStyle = INK; g.fillRect(-1, y0 - 2, W + 2, s.strip + 3); g.fillStyle = foe ? RED : this.who === 0 ? CREAM : PAPER; g.fillRect(1.4, y0, W - 2.8, s.strip - 1.4)
    g.textBaseline = 'middle'; let x = (W - tw) / 2
    for (const b of bits) { g.font = font(px); g.fillStyle = foe ? CREAM : b.bold ? RED : INK; g.fillText(b.t, x, y0 + s.strip * 0.5); x += g.measureText(b.t).width }
    p.tex.needsUpdate = true; p.mesh.scale.set(W + 2 * m, H + 2 * m, 1); p.mesh.position.y = -m
  }
}
/** Brett vorab anlegen, damit seine Programme übersetzt werden können */
export const warmPlate = () => { const p = plate(); if (!p.canvas.width || p.wide === 0) p.tex.needsUpdate = true; return p.hinge }
