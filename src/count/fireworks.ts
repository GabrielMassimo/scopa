// Gezeichnetes Feuerwerk über dem Ätna, draußen vor dem Fenster: Raketen, die zu Strahlenkränzen aufspringen. Liegt zwischen Raum und Gegner.
import * as THREE from 'three'
import info from '../assets/salon/raum.json'
import type { Fx } from '../fx/context.ts'
import { SHEET_VERTEX, sheet } from '../stage/salon/backdrop.ts'
import { KEEP, picture } from '../stage/salon/pictures.ts'
import { INK } from './paint.ts'

const N = 5, G = info.scheiben
let mat: THREE.ShaderMaterial | null = null
const material = () => (mat ??= new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false, vertexShader: SHEET_VERTEX,
  uniforms: {
    tGlass: { value: null }, uInk: { value: new THREE.Color(INK) }, uGlass: { value: new THREE.Vector4(G.x, G.y, G.w, G.h) }, uFrom: { value: new THREE.Vector2(...(info.krater as [number, number])) },
    /** Ort im Bildraum, Alter in Sekunden (unter 0 = steigt noch), Größe */
    uShot: { value: Array.from({ length: N }, () => new THREE.Vector4(0, 0, 9, 1)) }, uColor: { value: Array.from({ length: N }, () => new THREE.Color()) }, uTip: { value: Array.from({ length: N }, () => new THREE.Color()) },
  },
  fragmentShader: `uniform sampler2D tGlass; uniform vec4 uGlass, uShot[${N}]; uniform vec3 uColor[${N}], uTip[${N}]; uniform vec2 uFrom; uniform vec3 uInk; varying vec2 vP; ${KEEP}
    float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / max(dot(d, d), 1e-3), 0.0, 1.0)); }
    vec3 col; float cov, e;
    /** Gezeichneter Strich: Farbe mit Tuschekontur. d = Abstand zum Rand in Bildpunkten des Raums */
    void stroke(float d, vec3 c){ float line = smoothstep(e, -e, d - 2.2), k = smoothstep(e, -e, d); col = mix(col, uInk, line); col = mix(col, c, k); cov = max(cov, line); }
    void main(){
      vec2 g = (vP - uGlass.xy) / uGlass.zw; float glass = texture2D(tGlass, vec2(g.x, 1.0 - g.y)).r; if (glass < 0.02) discard;
      col = vec3(0.0); cov = 0.0; e = fwidth(vP.x);
      for (int i = 0; i < ${N}; i++) {
        vec4 s = uShot[i]; float t = s.z; if (t > 1.5) continue;
        if (t < 0.0) { // Rakete zieht einen Strich hinter sich her
          float u = 1.0 + t / 0.5; vec2 foot = vec2(mix(uFrom.x, s.x, 0.7), uFrom.y + 70.0), head = mix(foot, s.xy, 1.0 - (1.0 - u) * (1.0 - u)), tail = mix(foot, head, max(0.0, u - 0.22) / max(u, 0.01));
          stroke(seg(vP, head, tail) - 2.4, uTip[i]); continue; }
        float R = 84.0 * s.w, u = clamp(t / 1.5, 0.0, 1.0), go = 1.0 - pow(1.0 - min(1.0, t / 0.75), 3.0), back = pow(clamp((t - 0.42) / 1.0, 0.0, 1.0), 1.4);
        vec2 q = vP - s.xy - vec2(0.0, 26.0 * u * u); float r = length(q), ang = atan(q.y, q.x) + s.x;
        // Beim Knall hellt der Himmel kurz in zwei harten Stufen auf
        float halo = (1.0 - smoothstep(0.0, 0.24, u)) * (step(r, R * 0.75 * go) * 0.16 + step(r, R * 1.25 * go) * 0.12); col = mix(col, uColor[i], cov < 0.01 ? 1.0 : halo * (1.0 - cov)); cov = max(cov, halo);
        for (int j = 0; j < 2; j++) {
          float n = j == 0 ? 12.0 : 8.0, reach = j == 0 ? 1.0 : 0.56, w = 6.2831853 / n, f = (fract(ang / w + float(j) * 0.5) - 0.5) * w; vec2 h = r * vec2(cos(f), sin(f));
          float r1 = R * reach * go, r0 = R * reach * max(0.16, back) * min(1.0, go * 1.4), th = (j == 0 ? 4.2 : 3.2) * (1.0 - 0.55 * u);
          if (r0 < r1) stroke(seg(h, vec2(r0, 0.0), vec2(r1, 0.0)) - th * smoothstep(r0 - 2.0, r1, h.x), j == 0 ? uColor[i] : uTip[i]);
          float dot1 = (j == 0 ? 6.0 : 4.0) * (1.0 - u * u); if (dot1 > 0.6) stroke(length(h - vec2(r1, 0.0)) - dot1, uTip[i]);
        }
      }
      if (cov < 0.004) discard; gl_FragColor = vec4(keepPaint(col), cov * glass);
    }`,
}))
/** Netz zum Vorabübersetzen */
export const warmFireworks = () => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material())

export class Fireworks {
  /** Nur im Café. Wo der Himmel offen ist, malt der Ort seine Raketen selbst (world.rocket) */
  private mesh: THREE.Mesh | null = null
  private fx: Fx
  private next = 0
  constructor(fx: Fx) {
    this.fx = fx; if (fx.world.rocket) return
    const m = material(), glass = picture(fx.stage.renderer, 'scheiben.png', { data: true }); m.uniforms.tGlass!.value = glass.tex
    for (const s of m.uniforms.uShot!.value as THREE.Vector4[]) s.z = 9
    this.mesh = new THREE.Mesh(sheet(G.x, G.y, G.w, G.h), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -900
    fx.world.guest.mesh.parent!.add(this.mesh)
  }
  /** Rakete steigt eine halbe Sekunde und springt bei (x, y) im Bildraum auf. Das Versprechen erfüllt sich beim Knall. */
  async shoot(x: number, y: number, size: number, color: THREE.ColorRepresentation, tip: THREE.ColorRepresentation) {
    const { clock, audio, world } = this.fx, own = Symbol('rakete')
    if (!this.mesh) { audio.play('whoosh', { gain: 0.3, rate: 1.7, pan: (x - 512) / 900 }); await world.rocket?.(x, y, size, color, tip); audio.play('stamp', { gain: 0.45, rate: 0.6 + size * 0.1, pan: (x - 512) / 900 }); return }
    const i = this.next++ % N, u = (this.mesh.material as THREE.ShaderMaterial).uniforms, s = (u.uShot!.value as THREE.Vector4[])[i]!
    ;(u.uColor!.value as THREE.Color[])[i]!.set(color); (u.uTip!.value as THREE.Color[])[i]!.set(tip); s.set(x, y, -0.5, size)
    audio.play('whoosh', { gain: 0.3, rate: 1.7, pan: 0.4 })
    await clock.tween(0.5, (t) => { s.z = -0.5 * (1 - t) - 1e-3 }, undefined, { owner: own })
    audio.play('stamp', { gain: 0.45, rate: 0.6 + size * 0.1, pan: 0.4 })
    void clock.tween(1.5, (t) => { if (s.x === x && s.y === y) s.z = t * 1.5 }).then(() => { if (s.x === x && s.y === y) s.z = 9 })
  }
  dispose() { if (!this.mesh) return; const m = this.mesh.material as THREE.ShaderMaterial; (m.uniforms.tGlass!.value as THREE.Texture | null)?.dispose(); m.uniforms.tGlass!.value = null; this.mesh.removeFromParent(); this.mesh.geometry.dispose() }
}
