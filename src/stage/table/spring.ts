/** Gedämpfte Feder um 0. Exakt gerechnet, bleibt auch bei großen Schritten ruhig. */
export class Spring {
  x = 0
  v = 0
  private w: number
  private d: number
  constructor(w: number, d: number) { this.w = w; this.d = d }
  step(dt: number) {
    const { w, d } = this, e = Math.exp(-d * dt), wd = Math.sqrt(Math.max(1e-6, w * w - d * d)), c = Math.cos(wd * dt), s = Math.sin(wd * dt) / wd
    const x = e * (this.x * (c + d * s) + this.v * s), v = e * (this.v * (c - d * s) - this.x * w * w * s)
    this.x = Math.abs(x) + Math.abs(v) < 1e-5 ? 0 : x; this.v = this.x === 0 ? 0 : v
  }
}
/** Hüpfen auf einer Unterlage: fällt, prallt ab, bleibt liegen */
export class Hop {
  y = 0
  v = 0
  private g: number
  private bounce: number
  /** Aufprallstärke im letzten Schritt, 0 = keiner */
  hit = 0
  constructor(g: number, bounce: number) { this.g = g; this.bounce = bounce }
  kick(v: number) { this.v = Math.max(this.v, v) }
  step(dt: number) {
    this.hit = 0
    if (this.y <= 0 && this.v <= 0) { this.y = this.v = 0; return }
    this.y += this.v * dt - 0.5 * this.g * dt * dt; this.v -= this.g * dt
    if (this.y <= 0) { this.hit = -this.v; this.y = 0; this.v = this.hit > 0.55 ? this.hit * this.bounce : 0 }
  }
}
