import * as THREE from 'three'
import type { Clock } from '../../core/clock.ts'
import { linear } from '../../core/ease.ts'
import { reducedMotion } from '../../core/util.ts'
import { EDGE, KEEP, MIDDLE, VALUE_NOISE } from '../salon/pictures.ts'
import { vec4 } from './harbour.ts'
import { HARBOUR } from './spots.ts'

/** Gleichzeitig am Himmel. Jede Rakete hat drei Flächen: Spur, Blüte und Spiegelbild */
const N = 8, RISE = 0.5, BLOOM = 1.9, ROOM = 1.5
const SEA = HARBOUR.sea
interface Shot { x: number; y: number; size: number; /** unter 0 steigt sie, ab 0 steht sie am Himmel, danach vorbei */ age: number; kind: number; color: THREE.Color; tip: THREE.Color; power: number; run: symbol }

/** Gezeichnetes Feuerwerk über der Bucht: Strahlen mit Tuschekontur wie auf einem alten Festplakat, dazu das zitternde Spiegelbild im Wasser. */
export class Rockets {
  readonly mesh: THREE.InstancedMesh
  /** Schein der Blüten 0..1 und ihre Farbe, für Tisch und Gegner */
  heat = 0
  readonly glow = new THREE.Color('#ffb040')
  private shots: Shot[]
  private next = 0
  private clock: Clock
  private aShot: THREE.InstancedBufferAttribute
  private aColor: THREE.InstancedBufferAttribute
  private aTip: THREE.InstancedBufferAttribute
  private u = { tMask: { value: null as THREE.Texture | null }, uPic: { value: vec4(HARBOUR.picture) }, uTime: { value: 0 } }
  constructor(clock: Clock, mask: THREE.Texture) {
    this.clock = clock; this.u.tMask.value = mask
    this.shots = Array.from({ length: N }, () => ({ x: 0, y: 0, size: 1, age: 99, kind: 0, color: new THREE.Color(), tip: new THREE.Color(), power: 0, run: Symbol('rakete') }))
    const geo = new THREE.PlaneGeometry(2, 2); this.aShot = new THREE.InstancedBufferAttribute(new Float32Array(N * 3 * 4), 4)
    this.aColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3 * 3), 3); this.aTip = new THREE.InstancedBufferAttribute(new Float32Array(N * 3 * 3), 3)
    geo.setAttribute('aShot', this.aShot); geo.setAttribute('aColor', this.aColor); geo.setAttribute('aTip', this.aTip)
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      // Deckend einsortiert, damit der Gegner davor sitzt (wie bei ihm selbst, salon/guest.ts)
      transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aShot; attribute vec3 aColor, aTip; varying vec2 vP, vQ; varying vec3 vColor, vTip; varying vec4 vShot;
        // Blüte und Spiegelbild haben rundum Luft: Beim Sinken sollen die Strahlen nicht an den Rand der Fläche stoßen
        void main(){ vQ = vec2(position.x, -position.y) * (abs(aShot.y - 1.0) < 0.5 ? 1.0 : ${ROOM.toFixed(1)}); vColor = aColor; vTip = aTip; vShot = aShot; vec4 w = instanceMatrix * vec4(position, 1.0);
          vP = vec2(w.x + ${MIDDLE.toFixed(1)}, ${EDGE.toFixed(1)} - w.y); gl_Position = projectionMatrix * modelViewMatrix * w; }`,
      // aShot: Alter, Art der Fläche (0 Blüte, 1 Spur, 2 Spiegelbild), Muster, Größe
      fragmentShader: `uniform sampler2D tMask; uniform vec4 uPic; uniform float uTime; varying vec2 vP, vQ; varying vec3 vColor, vTip; varying vec4 vShot; ${KEEP}${VALUE_NOISE}
        const vec3 INK = vec3(0.0044, 0.0103, 0.0242); vec3 col; float cov, e;
        float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / max(dot(d, d), 1e-5), 0.0, 1.0)); }
        /** Strich mit Tuschekontur. d = Abstand zum Rand */
        void stroke(float d, vec3 c, float ink){ float line = smoothstep(e, -e, d - ink), k = smoothstep(e, -e, d); col = mix(col, INK, line); col = mix(col, c, k); cov = max(cov, line); }
        void ring(vec2 q, float n, float turn, float r0, float r1, float th, float dotR, vec3 c, vec3 tip){
          float w = 6.2831853 / n, ang = atan(q.y, q.x) + turn, k = floor(ang / w + 0.5), f = ang - k * w, r = length(q); vec2 h = r * vec2(cos(f), sin(f));
          float len = 1.0 - 0.12 * sHash(vec2(mod(k, n), turn + 1.0)); r1 *= len;
          if (r0 < r1) stroke(seg(h, vec2(r0, 0.0), vec2(r1, 0.0)) - th * smoothstep(r0 - 0.02, r1, h.x), c, 0.016);
          if (dotR > 0.004) stroke(length(h - vec2(r1, 0.0)) - dotR, tip, 0.016);
        }
        void main(){
          vec2 uv = (vP - uPic.xy) / uPic.zw; vec4 m = texture2D(tMask, vec2(uv.x, 1.0 - uv.y)); float inside = step(0.0, uv.x) * step(uv.x, 1.0);
          float t = vShot.x, kind = vShot.y; vec2 q = vQ; col = vec3(0.0); cov = 0.0; float room = kind > 1.5 ? m.g * inside : mix(1.0, m.r, inside); if (room < 0.02) discard;
          if (kind > 0.5 && kind < 1.5) { // Spur: ein geschwungener Strich, der hinter dem Kopf verlischt
            e = fwidth(q.x); float up = (1.0 - q.y) * 0.5, u = 1.0 + t / ${RISE.toFixed(2)}, head = 1.0 - (1.0 - u) * (1.0 - u), bow = 0.35 * sin(up * 3.0); if (up > head) discard;
            float back = (head - up) / 0.30; stroke(abs(q.x - bow) - 0.16 * (1.0 - back), vTip, 0.13); cov *= step(back, 1.0);
            gl_FragColor = vec4(keepPaint(col), cov * room); return; }
          float dim = 1.0;
          if (kind > 1.5) { // Im Wasser zerfließt alles in waagerechte Striche
            q.x += (sNoise(vec2(vP.x * 0.02, vP.y * 0.5 - uTime * 1.4)) - 0.5) * 0.55; dim = 0.62 * smoothstep(0.30, 0.62, sNoise(vec2(vP.x * 0.03, vP.y * 0.42 - uTime * 0.9)) + 0.12); }
          e = fwidth(vP.x) / (120.0 * vShot.w) * 1.2; float u = clamp(t / ${BLOOM.toFixed(2)}, 0.0, 1.0), go = 1.0 - pow(1.0 - min(1.0, t / 0.62), 3.0), away = pow(clamp((t - 0.5) / 1.3, 0.0, 1.0), 1.3), fall = 0.30 * u * u; q.y -= fall * (0.4 + length(q)); q *= 1.12;
          float r = length(q);
          // Beim Knall hellt der Himmel in zwei harten Stufen auf
          float halo = (1.0 - smoothstep(0.0, 0.10, u)) * (step(r, 0.62 * go) * 0.10 + step(r, 0.98 * go) * 0.07); col = vColor; cov = halo; float thin = 1.0 - 0.62 * u;
          if (vShot.z < 0.5) { // Chrysantheme: drei Kränze
            ring(q, 20.0, 0.0, max(0.12, away) * go, 0.92 * go, 0.022 * thin, 0.036 * (1.0 - u * u), vColor, vTip); ring(q, 13.0, 0.21, max(0.10, away) * 0.62 * go, 0.62 * go, 0.024 * thin, 0.030 * (1.0 - u), vTip, vColor); ring(q, 8.0, 0.4, 0.05 * go, 0.30 * go * (1.0 - away), 0.026 * thin, 0.0, vColor, vTip);
          } else if (vShot.z < 1.5) { // Palme: wenige dicke Zweige, die sich senken
            vec2 k = q; k.y -= 0.55 * q.x * q.x * u; ring(k, 9.0, 0.35, max(0.06, away) * go, 0.90 * go, 0.046 * thin, 0.058 * (1.0 - u * u), vColor, vTip); ring(k, 9.0, 0.70, max(0.05, away) * 0.5 * go, 0.46 * go, 0.026 * thin, 0.026 * (1.0 - u), vTip, vColor);
          } else { // Doppelring aus Kugeln mit Stern in der Mitte
            float d = 0.066 * (1.0 - u * u); ring(q, 16.0, 0.0, 1.0, 0.86 * go, 0.0, d, vColor, vColor); ring(q, 16.0, 0.196, 1.0, 0.66 * go, 0.0, d * 0.72, vTip, vTip); ring(q, 6.0, u * 1.5, 0.0, 0.42 * go * (1.0 - away), 0.060 * thin, 0.0, vTip, vTip);
          }
          if (cov < 0.004) discard; gl_FragColor = vec4(keepPaint(col), cov * room * dim * (1.0 - smoothstep(0.82, 1.0, u)));
        }`,
    })
    this.mesh = new THREE.InstancedMesh(geo, mat, N * 3); this.mesh.frustumCulled = false; this.mesh.renderOrder = -900; this.mesh.visible = false; this.mesh.name = 'raketen'
  }
  /** Rakete steigt eine halbe Sekunde und blüht bei (x, y) im Bildraum auf. Erfüllt sich beim Knall. `real`: unabhängig von der Zeitlupe */
  async shoot(x: number, y: number, size: number, color: THREE.ColorRepresentation, tip: THREE.ColorRepresentation, o: { kind?: number; real?: boolean; power?: number } = {}) {
    const s = this.shots[this.next++ % N]!, run = s.run = Symbol('rakete'), opts = { real: o.real ?? false }
    s.x = x; s.y = y; s.size = size; s.kind = o.kind ?? this.next % 3; s.color.set(color); s.tip.set(tip); s.power = 0; s.age = -RISE; this.mesh.visible = true
    await this.clock.tween(RISE, (t) => { if (s.run === run) s.age = -RISE * (1 - t) - 1e-3 }, linear, opts)
    if (s.run !== run) return
    s.power = o.power ?? Math.min(1, 0.55 + 0.35 * size); this.glow.copy(s.color).lerp(s.tip, 0.35)
    void this.clock.tween(BLOOM, (t) => { if (s.run === run) s.age = t * BLOOM }, linear, opts).then(() => { if (s.run === run) s.age = 99 })
  }
  update(dt: number, time: number) {
    if (!this.mesh.visible) return
    let want = 0, live = false
    const m = new THREE.Matrix4(), put = (i: number, s: Shot, part: number, x: number, y: number, w: number, h: number) => {
      m.makeScale(w, h, 1).setPosition(x - MIDDLE, EDGE - y, 0); this.mesh.setMatrixAt(i, m); this.aShot.setXYZW(i, s.age, part, s.kind, s.size); this.aColor.setXYZ(i, s.color.r, s.color.g, s.color.b); this.aTip.setXYZ(i, s.tip.r, s.tip.g, s.tip.b) }
    this.shots.forEach((s, k) => {
      const i = k * 3, up = s.age < 0, on = s.age < BLOOM, R = 120 * s.size, foot = SEA + 6; if (on) live = true
      if (on && !up) want = Math.max(want, s.power * Math.min(1, s.age / 0.05) * Math.exp(-s.age * 2.6))
      put(i, s, 0, s.x, s.y, on && !up ? R * ROOM : 0, on && !up ? R * ROOM : 0)
      put(i + 1, s, 1, s.x - 10, (s.y + foot) / 2, on && up ? 13 : 0, on && up ? (foot - s.y) / 2 : 0)
      // Das Spiegelbild liegt gestaucht unter der Wasserlinie
      put(i + 2, s, 2, s.x, SEA + (SEA - s.y) * 0.34 + 8, on && !up ? R * 0.9 * ROOM : 0, on && !up ? -R * 0.42 * ROOM : 0)
    })
    this.heat = want * (reducedMotion() ? 0.6 : 1); this.u.uTime.value = time % 600; void dt
    this.mesh.instanceMatrix.needsUpdate = this.aShot.needsUpdate = this.aColor.needsUpdate = this.aTip.needsUpdate = true
    if (!live) { this.mesh.visible = false; this.heat = 0 }
  }
}
