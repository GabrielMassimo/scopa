import * as THREE from 'three'
import { reducedMotion } from '../../core/util.ts'
import { SHEET_VERTEX, sheet } from '../salon/backdrop.ts'
import { type Box, KEEP, picture, VALUE_NOISE } from '../salon/pictures.ts'
import { HARBOUR } from './spots.ts'

export const vec4 = (b: Box) => new THREE.Vector4(b.x, b.y, b.w, b.h)
const LAMPS = 2, BOATS = 4

/** Der gemalte Hafen: Wasser glitzert, Boote schaukeln, Fenster flackern, der Leuchtturm dreht sich. */
export class Harbour {
  readonly mesh: THREE.Mesh
  readonly ready: Promise<unknown>
  /** r Himmel, g Wasser, b brennende Lichter */
  readonly mask: THREE.Texture
  readonly u
  constructor(renderer: THREE.WebGLRenderer) {
    const pic = picture(renderer, 'porto/hafen.webp', { must: true }), mask = picture(renderer, 'porto/masken.png', { data: true, must: true }), H = HARBOUR
    this.ready = Promise.all([pic.ready, mask.ready]); this.mask = mask.tex
    this.u = {
      tPic: { value: pic.tex }, tMask: { value: mask.tex }, uPic: { value: vec4(H.picture) }, uBeacon: { value: new THREE.Vector2(...H.beacon) },
      uLamps: { value: Array.from({ length: LAMPS }, (_, i) => new THREE.Vector2(...(H.lanterns[i] ?? [-9999, -9999]))) },
      uBoats: { value: Array.from({ length: BOATS }, (_, i) => { const b = H.boats[i]; return b ? vec4(b) : new THREE.Vector4(-9999, 0, 1, 1) }) },
      uTime: { value: 0 }, uTurn: { value: 0 }, uLevel: { value: 1 }, uHeat: { value: 0 }, uGlow: { value: new THREE.Color() },
    }
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false, vertexShader: SHEET_VERTEX,
      fragmentShader: `
        uniform sampler2D tPic, tMask; uniform vec4 uPic, uBoats[${BOATS}]; uniform vec2 uBeacon, uLamps[${LAMPS}]; uniform float uTime, uTurn, uLevel, uHeat; uniform vec3 uGlow; varying vec2 vP; ${KEEP}${VALUE_NOISE}
        const float SEA = ${H.sea.toFixed(1)}, QUAY = ${H.quay.toFixed(1)};
        // Neben dem Bild geht die Küste gespiegelt weiter, für sehr breite Bildschirme
        vec2 at(vec2 p){ vec2 q = (p - uPic.xy) / uPic.zw; return vec2(1.0 - abs(mod(q.x, 2.0) - 1.0), 1.0 - q.y); }
        void main(){
          vec2 p = vP;
          // Boote heben und senken sich, das Wasser ringsum geht weich mit. Laternenpfosten und alles auf der Kaimauer bleiben stehen
          float firm = smoothstep(7.0, 24.0, min(abs(p.x - ${H.posts[0].toFixed(1)}), abs(p.x - ${H.posts[1].toFixed(1)}))) * (1.0 - smoothstep(412.0, 436.0, p.y));
          for (int i = 0; i < ${BOATS}; i++) {
            vec4 b = uBoats[i]; vec2 c = b.xy + b.zw * 0.5, q = abs(p - c) / (b.zw * 0.5); if (max(q.x, q.y) > 1.35) continue;
            float w = (1.0 - smoothstep(0.85, 1.35, q.x)) * (1.0 - smoothstep(0.85, 1.35, q.y)) * firm, s = float(i) * 2.3 + 1.0, a = 0.011 * sin(uTime * 0.71 + s) * w;
            p -= c; p = vec2(p.x + a * p.y, p.y - a * p.x) + c; p.y += w * 2.4 * sin(uTime * 0.93 + s * 1.7);
          }
          vec4 m = texture2D(tMask, at(p)); float deep = clamp((p.y - SEA) / (QUAY - SEA), 0.0, 1.0);
          if (m.g > 0.6) { // Spiegelungen zittern, vorn stärker als am Horizont. An Booten und Seilen läuft es aus, sonst flimmern ihre Kanten
            float n = sNoise(vec2(p.x * 0.012 + uTime * 0.13, p.y * mix(0.9, 0.28, deep) - uTime * 0.8)) - 0.5, n2 = sNoise(vec2(p.x * 0.05 - uTime * 0.2, p.y * mix(1.6, 0.6, deep) + uTime * 0.5)) - 0.5;
            vec2 to = p + vec2((n * 9.0 + n2 * 4.0) * mix(0.25, 1.0, deep), n2 * 1.6 * deep) * smoothstep(0.6, 1.0, m.g); vec4 there = texture2D(tMask, at(to));
            if (there.g > 0.5) { p = to; m = there; }
          }
          vec2 uv = at(p); vec3 c = texture2D(tPic, clamp(uv, 0.001, 0.999)).rgb;
          // Weit außen und nach oben läuft alles sanft ins Dunkel
          float side = abs((vP.x - uPic.x) / uPic.z - 0.5); c *= mix(1.0, 0.42, smoothstep(0.42, 0.75, side)) * smoothstep(-0.25, 0.06, 1.0 - uv.y);
          float open = max(m.r, m.g), lamp = 0.0; for (int i = 0; i < ${LAMPS}; i++) { vec2 d = (vP - uLamps[i]) * vec2(1.0, 0.8); lamp += exp(-dot(d, d) / 26000.0); }
          lamp = min(lamp, 1.0); vec2 cell = floor(p / 9.0);
          float flick = 1.0 + 0.05 * lamp * (sNoise(vec2(uTime * 3.1, 2.0)) - 0.5) + m.b * 0.28 * (sNoise(vec2(uTime * 0.9 + sHash(cell) * 40.0, sHash(cell + 3.0) * 9.0)) - 0.5);
          // Beim Dimmen gehen die Lichter aus, Himmel und Meer behalten ihr Nachtblau
          float lit = clamp(mix(uLevel, uLevel * uLevel, max(lamp, m.b)), 0.0, 1.0); vec3 night = mix(c * vec3(0.10, 0.13, 0.22), c * vec3(0.34, 0.42, 0.62), open);
          c = mix(night, c * flick, lit) * (1.0 + 0.4 * max(uLevel - 1.0, 0.0));
          // Leuchtturm: zwei flache Lichtbahnen, von der Seite gesehen werden sie beim Drehen kürzer und länger. In der Stille vor dem Settebello übernimmt dessen Lichtkegel
          { vec2 d = vP - uBeacon; float face = cos(uTurn), reach = 520.0 * abs(face), x = d.x * sign(face), wide = 3.0 + x * 0.085;
            float beam = step(0.0, x) * (1.0 - smoothstep(reach * 0.55, reach, x)) * (1.0 - smoothstep(wide - 1.5, wide + 1.5, abs(d.y + x * 0.05)));
            float eye = exp(-dot(d, d) / mix(60.0, 300.0, pow(abs(sin(uTurn)), 12.0)));
            c += vec3(0.95, 0.72, 0.36) * (beam * m.r * 0.10 * smoothstep(0.1, 0.5, abs(face)) * smoothstep(0.15, 0.6, uLevel) + eye * (0.5 + 1.1 * pow(abs(sin(uTurn)), 12.0))); }
          c = keepPaint(c);
          if (uHeat > 0.001) { // Feuerwerk: Himmel hellt auf, das Wasser trägt die Farbe in Streifen heran, Kanten bekommen Licht
            float streak = smoothstep(0.52, 0.78, sNoise(vec2(p.x * 0.018, p.y * mix(0.8, 0.26, deep) - uTime * 1.1)));
            c += uGlow * uHeat * (m.r * 0.035 + m.g * (0.05 + 0.42 * streak * mix(1.0, 0.55, deep))) + c * uGlow * uHeat * 1.7 * (1.0 - open);
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
    const r = H.picture
    this.mesh = new THREE.Mesh(sheet(-1700, -760, 4424, Math.max(r.y + r.h, 660) + 1100), mat)
    this.mesh.name = 'hafen'; this.mesh.frustumCulled = false; this.mesh.renderOrder = -1000
  }
  update(time: number, level: number, heat: number, glow: THREE.Color) {
    const u = this.u, still = reducedMotion()
    u.uTime.value = still ? 3 : time % 600; u.uTurn.value = still ? 0.9 : (time * 0.55) % (Math.PI * 200); u.uLevel.value = level; u.uHeat.value = heat; u.uGlow.value.copy(glow)
  }
}
