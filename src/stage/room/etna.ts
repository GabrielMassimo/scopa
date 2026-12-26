import * as THREE from 'three'
import { clamp, lerp, makeRandom, reducedMotion, smooth } from '../../core/util.ts'
import { OUT } from './dims.ts'
import { ADD_DEPTH, KEEP_DEPTH, type Shared } from './shader.ts'
import { roughFields } from './textures.ts'

const W = 480, H = 280, PEAK = 51, GX = 190, GD = 150
/** Malt den Berg einmal aus einem Höhenfeld: Schnee, Rinnen, Lavabahnen, Lichter der Dörfer */
function paint() {
  const [n1, n2] = roughFields(), r = makeRandom(8)
  const at = (f: Float32Array, u: number, v: number) => { u = (((u % 1) + 1) % 1) * 256; v = (((v % 1) + 1) % 1) * 256; const x = Math.floor(u) & 255, y = Math.floor(v) & 255, a = u - Math.floor(u), b = v - Math.floor(v), x1 = (x + 1) & 255, y1 = (y + 1) & 255; return lerp(lerp(f[y * 256 + x]!, f[y * 256 + x1]!, a), lerp(f[y1 * 256 + x]!, f[y1 * 256 + x1]!, a), b) }
  const half = OUT.half, deep = 210, h = new Float32Array(GX * GD)
  for (let j = 0; j < GD; j++) for (let i = 0; i < GX; i++) {
    const x = (i / (GX - 1)) * 2 * half - half, z = (j / (GD - 1)) * deep, dx = x - OUT.craterX, dz = (z - 128) * 0.95, d = Math.hypot(dx, dz), t = clamp(1 - d / 172)
    let v = PEAK * 1.14 * t ** 2.15
    const ang = Math.atan2(dx, -dz), gully = 1 - Math.abs(at(n1, ang * 0.55 + 0.5, d * 0.0035) * 2 - 1) // Rinnen laufen vom Gipfel weg
    v += (gully - 0.6) * 11 * t * (1 - t) * smooth(6, 40, d) + (at(n2, x * 0.011, z * 0.011) - 0.5) * 11 * (1 - t) * smooth(0, 60, d) + (at(n1, x * 0.03, z * 0.03) - 0.5) * 3
    v += 7 * Math.exp(-(((x + 34) / 11) ** 2) - ((z - 88) / 14) ** 2) + 5 * Math.exp(-(((x - 46) / 9) ** 2) - ((z - 82) / 12) ** 2) // Nebenkrater
    v += (5.5 + 5 * at(n2, x * 0.006, 0.3)) * Math.exp(-(((z - 20) / 13) ** 2)) * smooth(-14, -48, x) + 5.5 * Math.exp(-(((z - 14) / 12) ** 2)) * smooth(52, 92, x) // Vorgebirge an der Küste
    if (d < 9) v = Math.min(v, PEAK - 1.6 + Math.abs(dx) * 0.2 + at(n1, x * 0.2, 0.1) * 1.6)
    h[j * GX + i] = v * smooth(0, 7, z)
  }
  const color = new Uint8Array(W * H * 4), data = new Uint8Array(W * H * 4), top = new Float32Array(W)
  const L = new THREE.Vector3(0.78, 0.5, -0.38).normalize()
  const flows = [[-12, 72, 0.4], [20, 62, 1.7], [-33, 84, 2.9], [5, 50, 4.1], [40, 70, 5.3]] as const
  const flowAt = (x: number, z: number) => {
    let mask = 0, s1 = 0; if (z < 36) return [0, 0] as const
    for (const [drift, len, ph] of flows) {
      const s = (126 - z) / len; if (s < 0 || s > 1) continue
      const cx = OUT.craterX + drift * s ** 1.25 + (Math.sin(s * 9 + ph) * 2.4 + Math.sin(s * 21 + ph * 3) * 1.1 + (at(n2, s * 0.8, ph) - 0.5) * 9) * Math.min(1, s * 3), w = 0.75 + 1.5 * s + 1.3 * at(n1, s * 2, ph * 0.7)
      const m = clamp(1.25 - Math.abs(x - cx) / w) * smooth(1, 0.82, s); if (m > mask) { mask = m; s1 = s }
    }
    return [mask, s1] as const
  }
  for (let px = 0; px < W; px++) {
    const gx = (px / (W - 1)) * (GX - 1), i0 = Math.min(GX - 2, Math.floor(gx)), fx = gx - i0, x = (px / (W - 1)) * 2 * half - half; let ymax = 0
    for (let k = 0; k < 320; k++) {
      const gz = (k / 319) * (GD - 1), j0 = Math.min(GD - 2, Math.floor(gz)), fz = gz - j0, a = j0 * GX + i0, z = (gz / (GD - 1)) * deep
      const v = lerp(lerp(h[a]!, h[a + 1]!, fx), lerp(h[a + GX]!, h[a + GX + 1]!, fx), fz), y = Math.min(H - 1, (v / OUT.tall) * H)
      if (y <= ymax) continue
      const nx = -(h[a + 1]! - h[a]!) / ((2 * half) / GX), nz = -(h[a + GX]! - h[a]!) / (deep / GD), len = Math.hypot(nx, 1, nz)
      const lit = Math.max(0, (nx * L.x + L.y + nz * L.z) / len), grain = at(n1, x * 0.045, z * 0.045), fine = at(n2, x * 0.16, z * 0.16)
      const snow = smooth(20, 33, v + (grain - 0.5) * 26 + (fine - 0.5) * 9 - Math.abs(nx) * 3), haze = Math.exp(-v / 13) * 0.75
      const kd = 0.08 + 1.05 * lit ** 1.4, rock = 0.62 + 0.6 * fine
      let cr = lerp(0.045 * rock, 0.40, snow) * kd, cg = lerp(0.052 * rock, 0.48, snow) * kd, cb = lerp(0.066 * rock, 0.64, snow) * kd
      cr = lerp(cr, 0.030, haze); cg = lerp(cg, 0.047, haze); cb = lerp(cb, 0.078, haze)
      const [m, s] = flowAt(x, z), face = clamp(0.25 + 0.75 * Math.max(0, (nx * -(x - OUT.craterX) * 0.02 + 0.35 - nz * 0.5) / len) + snow * 0.3)
      for (let yy = Math.floor(ymax); yy <= y; yy++) { const o = (yy * W + px) * 4; color[o] = Math.sqrt(cr) * 255; color[o + 1] = Math.sqrt(cg) * 255; color[o + 2] = Math.sqrt(cb) * 255; color[o + 3] = 255; data[o] = m * 255; data[o + 1] = s * 255; data[o + 3] = face * 255 }
      ymax = y
    }
    top[px] = ymax
  }
  // Rand weich auslaufen lassen
  for (let px = 0; px < W; px++) { const o = (Math.min(H - 1, Math.floor(top[px]!) + 1) * W + px) * 4; for (let k = 0; k < 4; k++) { color[o + k] = k < 3 ? color[o - W * 4 + k]! : Math.round((top[px]! % 1) * 255); data[o + k] = data[o - W * 4 + k]! } }
  // Lichter: Uferstraße, Städtchen, einzelne Höfe am Hang
  const lamp = (x: number, y: number, s: number, e: number) => {
    const cx = ((x + half) / (2 * half)) * W, cy = (y / OUT.tall) * H
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const qx = Math.round(cx) + i, qy = Math.round(cy) + j; if (qx < 0 || qx >= W || qy < 0 || qy >= H) continue; const o = (qy * W + qx) * 4 + 2; data[o] = Math.min(255, data[o]! + 255 * e * Math.exp(-((qx - cx) ** 2 + (qy - cy) ** 2) / (s * s))) }
  }
  for (const [cx, w, cnt, y0, y1] of [[-60, 18, 30, 1, 7], [-30, 12, 26, 0.6, 3.4], [-12, 9, 9, 0.6, 1.6], [24, 13, 24, 0.6, 3], [44, 10, 16, 0.6, 2.4], [68, 11, 20, 0.8, 5], [-22, 16, 7, 6, 11], [32, 18, 7, 5, 10]] as const)
    for (let i = 0; i < cnt; i++) { const g = (r() + r() + r()) / 1.5 - 1; lamp(cx + g * w, lerp(y0, y1, r() ** 1.8), 0.8 + r() * 0.5, 0.35 + 0.65 * r() ** 2) }
  const make = (d: Uint8Array) => { const t = new THREE.DataTexture(d, W, H); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t }
  return { color: make(color), data: make(data) }
}

// sq statt pow: pow() ist für negative Werte nicht festgelegt, auf dem iPhone gäbe es schwarze Flächen
const PARS = `uniform sampler2D tNoise; uniform float uTime, uGlow, uFount, uHeat, uFlow, uFlash; uniform vec2 uFlashAt;
const vec2 CR = vec2(${OUT.craterX.toFixed(1)}, ${(OUT.horizon + PEAK - 1).toFixed(1)}); const float HZ = ${OUT.horizon.toFixed(1)};
float sq(float x){ return x * x; }
`
const VIEW = `
uniform sampler2D tColor, tData; varying vec2 vQ;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 sky(vec2 p, float stars){
  float h = max(p.y - HZ, 0.0) / 120.0; vec3 c = mix(vec3(0.062, 0.098, 0.165), vec3(0.008, 0.014, 0.038), pow(min(h, 1.0), 0.55));
  c += vec3(0.05, 0.07, 0.10) * exp(-length(p - vec2(120.0, HZ + 95.0)) / 60.0);
  float band = exp(-sq((p.y - HZ - 92.0 + p.x * 0.75) / 26.0)), mw = texture2D(tNoise, p * 0.011 + 0.3).r; c += vec3(0.020, 0.024, 0.040) * band * smoothstep(0.3, 0.8, mw);
  // Sterne
  for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 0.22 : 0.42) + float(k) * 7.3, id = floor(q), g = fract(q) - 0.5; float s = hash(id + 3.1), lim = 0.72 - 0.16 * band;
    if (s > lim) { vec2 o = (vec2(hash(id + 9.7), hash(id + 5.3)) - 0.5) * 0.6; float b = pow((s - lim) / (1.0 - lim), 3.0), d = length(g - o); c += stars * smoothstep(0.0, 0.12, h) * mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.86, 0.66), hash(id + 1.7)) * (0.25 + 2.4 * b) * smoothstep(k == 0 ? 0.10 : 0.13, 0.0, d) * (0.75 + 0.25 * sin(uTime * (1.0 + 3.0 * s) + s * 90.0)); } }
  // Dünne Wolkenbänke im Mondlicht
  float w = texture2D(tNoise, vec2(p.x * 0.0035 + uTime * 0.0007, p.y * 0.020)).r * texture2D(tNoise, vec2(p.x * 0.009 - uTime * 0.0005, p.y * 0.045)).g; c += (vec3(0.045, 0.062, 0.095) + vec3(0.5, 0.09, 0.02) * uGlow * exp(-length((p - CR) * vec2(1.0, 1.4)) / 60.0)) * smoothstep(0.24, 0.5, w) * exp(-h * 2.0);
  return c;
}
vec3 beyond(vec2 p, float stars){
  vec3 c = sky(p, stars); vec2 d = p - CR; float r = length(d);
  vec3 ash = mix(vec3(1.22), vec3(0.42, 0.17, 0.13), min(1.0, uGlow)); c *= ash; // Aschehimmel schluckt das Nachtblau
  // Ruhende Rauchfahne, unten von der Glut angehaucht
  float x = max(d.x, 0.0), yc = 9.0 * sqrt(x * 0.42 + 0.02) + 1.5 * sin(x * 0.12 - uTime * 0.25), wd = 1.7 + x * 0.24, n = texture2D(tNoise, vec2(d.x * 0.014 - uTime * 0.012, d.y * 0.022 - uTime * 0.004)).r, m = texture2D(tNoise, vec2(d.x * 0.035 - uTime * 0.022, d.y * 0.05)).b;
  float pl = exp(-sq((d.y - yc) / wd)) * smoothstep(-3.5, 0.5, d.x) * smoothstep(-2.5, 1.0, d.y) * smoothstep(0.18, 0.75, n * 0.75 + m * 0.35 + 0.22 * exp(-x / 14.0)) * exp(-x / 85.0);
  c = mix(c, vec3(0.11, 0.135, 0.19) + vec3(1.0, 0.27, 0.05) * (0.55 * exp(-r / 5.5) + 1.4 * uGlow * exp(-r / 22.0)), pl * 0.75);
  float pulse = 0.72 + 0.28 * sin(uTime * 0.9) * sin(uTime * 0.37 + 1.0);
  c += vec3(1.0, 0.19, 0.025) * ((1.15 * exp(-r / 3.2) + 0.16 * exp(-r / 11.0)) * pulse * smoothstep(-5.0, 0.5, d.y) + uGlow * (0.60 * exp(-r / 13.0) + 0.17 * exp(-r / 48.0)));
  c += vec3(0.09, 0.11, 0.24) * uFlash * exp(-length(p - uFlashAt) / 24.0);
  vec2 uv = vec2((p.x + ${OUT.half.toFixed(1)}) / ${(OUT.half * 2).toFixed(1)}, (p.y - HZ) / ${OUT.tall.toFixed(1)});
  if (uv.y < 1.0) {
    vec4 k = texture2D(tColor, uv), t = texture2D(tData, uv); vec3 g = k.rgb * k.rgb * 0.78 * ash; float far = exp(-r / 30.0);
    g += (k.rgb * k.rgb * 3.4 + 0.035) * vec3(1.0, 0.13, 0.018) * uGlow * t.a * (1.5 * far + 0.16) + g * uFlash * vec3(0.7, 0.8, 1.3) * 0.7;
    // Lavaströme: vorn gelb, dahinter dunkelrote Kruste mit glühenden Rissen
    float run = smoothstep(t.g - 0.02, t.g + 0.07, uFlow * 1.06), crust = texture2D(tNoise, vec2(p.x * 0.09, t.g * 2.6 - uTime * 0.06)).b, front = exp(-abs(uFlow * 1.06 - t.g) * 9.0) * step(uFlow, 0.985);
    float m2 = smoothstep(0.25, 0.8, t.r) * run * uHeat; g = mix(g, vec3(0.05, 0.004, 0.001), m2 * 0.6); g += m2 * mix(vec3(1.0, 0.10, 0.010), vec3(2.2, 0.80, 0.12), clamp(front + (1.0 - t.g) * 0.45 * uFount + smoothstep(0.55, 0.8, crust) * 0.6, 0.0, 1.0)) * (0.55 + 0.75 * crust); g += vec3(0.9, 0.13, 0.015) * smoothstep(0.0, 0.5, t.r) * run * uHeat * 0.3;
    g += vec3(1.25, 0.24, 0.03) * smoothstep(0.35, 0.9, t.r) * smoothstep(0.26, 0.02, t.g) * (0.35 + 0.9 * crust) * pulse; float tw = 0.78 + 0.22 * sin(uTime * 2.2 + p.x * 9.0); g += vec3(1.0, 0.60, 0.24) * t.b * 2.3 * tw;
    c = mix(c, g, k.a);
  }
  return c;
}
void main(){
  vec2 p = vQ; vec3 c;
  if (p.y >= HZ) c = beyond(p, 1.0);
  else { // Bucht: gestauchtes Spiegelbild mit Wellen
    float d = HZ - p.y, z = log(d + 0.35); float a = texture2D(tNoise, vec2(p.x * 0.010 / (0.5 + d * 0.05), z * 0.9 - uTime * 0.018)).b - 0.5, b = texture2D(tNoise, vec2(p.x * 0.028 / (0.5 + d * 0.05), z * 2.3 + uTime * 0.031)).b - 0.5;
    vec2 q = vec2(p.x + (a * 5.0 + b * 7.0) * (0.35 + d * 0.13), HZ + d * (1.75 + a * 1.6) + b * (1.0 + d * 0.7)); vec3 r0 = beyond(q, 0.0), r1 = beyond(q + vec2(b * 6.0, 1.5 + d * 0.9), 0.0);
    c = (r0 * 0.55 + r1 * 0.35) * mix(0.85, 0.5, smoothstep(0.0, 24.0, d)) + vec3(0.003, 0.006, 0.012);
    c += vec3(0.42, 0.52, 0.72) * smoothstep(0.17, 0.36, a + b * 0.8) * exp(-sq((p.x - 34.0) / (9.0 + d * 0.9))) * 0.6;           // Mondglitzer
    c += vec3(1.0, 0.17, 0.02) * uGlow * smoothstep(0.02, 0.30, a + b * 0.7) * exp(-sq((p.x - CR.x) / (11.0 + d * 1.0))) * (0.7 + 0.9 * uFount); // Feuerstraße
  }
  float side = smoothstep(150.0, 120.0, abs(p.x)); gl_FragColor = vec4(c * side, 0.0115);
}`

export interface Etna { readonly group: THREE.Group; /** Lichtstärke im Raum, 0 = Ruhe */ readonly light: number; readonly active: boolean; readonly tremble: number; erupt(power: number): void; update(dt: number, time: number): void }
export function createEtna(sh: Shared, particles: number): Etna {
  const tex = paint(), group = new THREE.Group(), v2 = () => new THREE.Vector2()
  const u = { uTime: sh.uTime, tNoise: sh.tNoise, tColor: { value: tex.color }, tData: { value: tex.data }, uGlow: { value: 0 }, uFount: { value: 0 }, uHeat: { value: 0 }, uFlow: { value: 0 }, uFlash: { value: 0 }, uFlashAt: { value: v2() }, uCloud: { value: 0 }, uVeil: { value: 0 }, uBolt: { value: -1 } }
  const view = new THREE.Mesh(new THREE.PlaneGeometry(300, 230).translate(0, 75, OUT.z), new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 vQ; void main(){ vQ = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: PARS + VIEW }))
  view.renderOrder = 5; group.add(view) // nach den Wänden, damit nur der Fensterausschnitt gerechnet wird

  const quads = (n: number, fill: (i: number) => number[]) => {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2), d = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) d.set(fill(i), i * 4)
    g.index = q.index; g.setAttribute('position', q.attributes.position!); g.setAttribute('aD', new THREE.InstancedBufferAttribute(d, 4)); g.instanceCount = n; return g
  }
  // Aschewolke: Ballen, die auseinanderquellen, unten von der Lava beleuchtet
  const r = makeRandom(99), N = 46
  const cloud = new THREE.Mesh(quads(N, (i) => { const s = 1 - i / (N - 1); return [s, (r() * 2 - 1) * (0.55 + 0.45 * r()), r(), 0.8 + r() * 0.6] }), new THREE.ShaderMaterial({
    ...KEEP_DEPTH, uniforms: u,
    vertexShader: `${PARS} attribute vec4 aD; uniform float uCloud, uVeil; varying vec2 vQ, vW; varying float vA, vS, vH;
      void main(){ float s = aD.x, g = clamp((uCloud * 1.32 - s) / 0.42, 0.0, 1.0); g = 1.0 - (1.0 - g) * (1.0 - g); vQ = position.xy; vS = aD.z; vH = s;
        float neck = 3.0 + 44.0 * pow(s, 1.5); vec2 c = CR + vec2(aD.y * neck * (0.35 + 0.65 * g) + s * s * 9.0 * uCloud + sin(uTime * 0.4 + aD.z * 9.0) * 0.8, 1.0 + s * 58.0 * (0.35 + 0.65 * g) + (1.0 - abs(aD.y)) * 9.0 * s);
        float size = (6.0 + 17.0 * s) * aD.w * (0.35 + 0.65 * g) * (1.0 + 0.12 * uCloud); vA = smoothstep(0.0, 0.3, g) * uVeil; vW = c + position.xy * size; gl_Position = projectionMatrix * viewMatrix * vec4(vW, ${(OUT.z + 6).toFixed(1)}, 1.0); }`,
    fragmentShader: `${PARS} varying vec2 vQ, vW; varying float vA, vS, vH;
      void main(){ float d = length(vQ); if (d > 1.0 || vA < 0.004) discard; vec2 q = vQ * 0.17 + vS * 13.0 + vec2(0.0, -uTime * 0.022); float n = texture2D(tNoise, q).r, m = texture2D(tNoise, q * 2.7 + uTime * 0.012).g; float bil = n * 0.62 + m * 0.38;
        float a = smoothstep(1.0, 0.55, d + (0.5 - bil) * 0.62) * vA; if (a < 0.01) discard;
        vec2 e = vec2(0.03, 0.0); vec3 nor = normalize(vec3(vQ * 1.1 + vec2(n - texture2D(tNoise, q + e.xy).r, n - texture2D(tNoise, q + e.yx).r) * 4.0, 0.65));
        vec2 to = CR + vec2(0.0, 2.0 + 16.0 * uFount) - vW; float dist = length(to), lit = max(0.0, dot(nor, normalize(vec3(to, 16.0)))), fall = exp(-dist / 34.0);
        vec3 c = vec3(0.026, 0.023, 0.026) * (0.4 + 1.3 * bil) + vec3(0.046, 0.047, 0.058) * max(0.0, dot(nor, vec3(0.62, 0.66, 0.42))) * (0.5 + bil);
        c += uGlow * (vec3(1.30, 0.17, 0.018) * lit * fall * 1.9 + vec3(0.30, 0.030, 0.005) * fall + vec3(1.6, 0.30, 0.03) * pow(1.0 - bil, 5.0) * exp(-dist / 11.0) * 1.1) * (0.35 + bil);
        float fd = length(uFlashAt - vW); c += uFlash * vec3(0.34, 0.38, 0.72) * exp(-fd / 15.0) * (0.3 + 1.1 * max(0.0, dot(nor, normalize(vec3(uFlashAt - vW, 6.0))))) * (0.4 + bil);
        gl_FragColor = vec4(c, a * 0.94); }`,
  }))
  cloud.renderOrder = 7
  // Lavafontäne: fünf Strahlen, die ineinanderlaufen, vor der Wolke
  const jets = new THREE.Mesh(new THREE.PlaneGeometry(76, 84).translate(OUT.craterX, OUT.horizon + PEAK + 38, OUT.z + 8), new THREE.ShaderMaterial({
    ...ADD_DEPTH, uniforms: u, vertexShader: 'varying vec2 vQ; void main(){ vQ = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${PARS} varying vec2 vQ;
      void main(){ vec2 d = vQ - CR; float heat = 0.0, edge = 0.0;
        for (int j = 0; j < 5; j++) { float fj = float(j), side = fj - 2.0, an = side * 0.155 + 0.03 * sin(uTime * 3.1 + fj * 2.0), len = (66.0 - 10.0 * abs(side)) * uFount * (0.88 + 0.12 * sin(uTime * 6.0 + fj * 4.1));
          vec2 a = vec2(sin(an), cos(an)); float al = dot(d, a), pe = dot(d, vec2(a.y, -a.x)) - side * al * al * 0.0032; if (al < -1.5 || al > len) continue;
          float t = max(al, 0.0) / len, wj = 1.3 + max(al, 0.0) * 0.115; vec2 q = vec2(pe * 0.045 / (0.5 + t), al * 0.0105 - uTime * 0.62) + fj * 0.31; float n = texture2D(tNoise, q).r, m = texture2D(tNoise, q * vec2(3.1, 2.3) - vec2(0.0, uTime * 0.5)).b;
          float core = exp(-sq(pe / wj) * 1.4) * smoothstep(1.0, 0.3, t + (0.5 - n) * 0.75), rag = smoothstep(0.26, 0.72, n * 0.55 + m * 0.5 + 0.36 * (1.0 - t));
          heat += core * rag * (j == 2 ? 1.0 : 0.62); edge = max(edge, core * rag); }
        float k = clamp(heat * 0.72, 0.0, 1.0); vec3 c = mix(vec3(1.0, 0.085, 0.006), mix(vec3(1.5, 0.36, 0.03), vec3(2.3, 1.25, 0.30), smoothstep(0.55, 1.0, k)), smoothstep(0.10, 0.62, k));
        gl_FragColor = vec4(c, clamp(edge * 1.5, 0.0, 1.0) * min(1.0, uFount * 2.0)); }`,
  }))
  jets.renderOrder = 8
  // Glühende Brocken auf Wurfbahnen
  const B = Math.round(340 * Math.max(0.45, particles))
  const bombs = new THREE.Mesh(quads(B, () => [r(), r() * 2 - 1, r(), r()]), new THREE.ShaderMaterial({
    ...ADD_DEPTH, uniforms: u,
    vertexShader: `${PARS} attribute vec4 aD; varying vec2 vQ; varying float vI, vL;
      void main(){ float P = 1.5 + aD.x * 1.7, t = fract(uTime / P + aD.z), s = t * P; vec2 v = vec2(aD.y * (0.35 + 0.65 * abs(aD.y)) * 24.0, (26.0 + 37.0 * aD.w) * (0.45 + 0.55 * uFount) * (1.0 - 0.25 * abs(aD.y))); float gr = 30.0;
        vec2 c = CR + v * s - vec2(0.0, 0.5 * gr * s * s), w = v - vec2(0.0, gr * s); float ground = CR.y - 1.5 - abs(c.x - CR.x) * 0.55; float sp = length(w); vec2 dir = w / max(sp, 0.1);
        float big = 0.36 + 0.75 * aD.x * aD.x * aD.x; vQ = position.xy; vL = t; vI = smoothstep(0.02, 0.5, uFount) * step(ground, c.y) * smoothstep(1.0, 0.7, t) * (0.6 + aD.x); vec2 p = c + dir * position.y * (big + sp * 0.062) + vec2(dir.y, -dir.x) * position.x * big;
        gl_Position = vI < 0.004 ? vec4(0.0, 0.0, 9.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, ${(OUT.z + 9).toFixed(1)}, 1.0); }`,
    fragmentShader: `varying vec2 vQ; varying float vI, vL; void main(){ float a = pow(max(0.0, 1.0 - abs(vQ.x)), 1.4) * smoothstep(-1.0, 0.7, vQ.y) * smoothstep(1.0, 0.75, vQ.y); vec3 c = mix(vec3(2.8, 1.15, 0.22), vec3(1.5, 0.19, 0.015), smoothstep(0.1, 0.65, vL)); gl_FragColor = vec4(c * vI, a); }`,
  }))
  bombs.renderOrder = 8
  // Blitze in der Aschewolke: fünf fertige Verästelungen
  const pos: number[] = [], id: number[] = [], across: number[] = [], ends: THREE.Vector2[] = []
  const strand = (k: number, x: number, y: number, a: number, len: number, w: number, depth: number) => {
    const steps = Math.max(4, Math.round(len / 2.2)); let px = x, py = y
    for (let i = 0; i < steps; i++) {
      a += (r() - 0.5) * 1.15; const nx = px + Math.cos(a) * (len / steps), ny = py + Math.sin(a) * (len / steps), t0 = w * (1 - i / steps) + 0.05, t1 = w * (1 - (i + 1) / steps) + 0.05, ox = -Math.sin(a), oy = Math.cos(a)
      for (const [vx, vy, e] of [[px + ox * t0, py + oy * t0, 1], [px - ox * t0, py - oy * t0, -1], [nx + ox * t1, ny + oy * t1, 1], [nx + ox * t1, ny + oy * t1, 1], [px - ox * t0, py - oy * t0, -1], [nx - ox * t1, ny - oy * t1, -1]] as const) { pos.push(vx, vy, OUT.z + 11); id.push(k); across.push(e) }
      if (depth < 2 && i > 0 && r() < 0.34) strand(k, nx, ny, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), len * (0.3 + r() * 0.25), w * 0.55, depth + 1)
      px = nx; py = ny
    }
    if (!depth) ends[k] = new THREE.Vector2((x + px) / 2, (y + py) / 2)
  }
  const cy = OUT.horizon + PEAK
  for (const [k, x, y, a, l] of [[0, -9, 20, 0.4, 26], [1, 14, 34, 2.4, 28], [2, -4, 46, -0.5, 30], [3, 20, 24, 1.9, 26], [4, 3, 12, 1.4, 30]] as const) strand(k, OUT.craterX + x, cy + y, a, l, 0.42, 0)
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('aId', new THREE.Float32BufferAttribute(id, 1)); bg.setAttribute('aSide', new THREE.Float32BufferAttribute(across, 1))
  const bolts = new THREE.Mesh(bg, new THREE.ShaderMaterial({ ...ADD_DEPTH, side: THREE.DoubleSide, uniforms: u, vertexShader: 'attribute float aId, aSide; uniform float uBolt; varying float vS; void main(){ vS = aSide; gl_Position = abs(aId - uBolt) > 0.5 ? vec4(0.0, 0.0, 9.0, 1.0) : projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float uFlash; varying float vS; void main(){ gl_FragColor = vec4(vec3(1.3, 1.5, 2.5) * uFlash, 1.0 - 0.6 * abs(vS)); }' }))
  bolts.renderOrder = 9
  const extra = [cloud, jets, bombs, bolts]; for (const m of [view, ...extra]) m.frustumCulled = false; group.add(...extra)

  let age = -1, power = 0, light = 0, boltT = 0, boltNext = 0, primed = 0
  const near = (o: { value: number }, to: number, up: number, down: number, dt: number) => { o.value += (to - o.value) * (1 - Math.exp(-(to > o.value ? up : down) * dt)) }
  return {
    group, get light() { return light }, get active() { return age >= 0 }, get tremble() { return age < 0 ? 0 : u.uFount.value },
    erupt(p) {
      p = clamp(p, 0.15, 1); power = age >= 0 ? Math.max(p, power * 0.8) : p
      if (age < 0) { u.uCloud.value = u.uFlow.value = 0 } // sonst wächst der laufende Ausbruch einfach weiter
      age = age >= 0 && age < 5 ? 0.3 : 0; boltNext = 0.75; for (const m of extra) m.visible = true
    },
    update(dt, time) {
      if (age < 0) { if (primed < 3) primed++; else if (extra[0]!.visible) for (const m of extra) m.visible = false; return }
      age += dt; const a = age, P = power, calm = reducedMotion()
      // Grollen, dann der Schlag bei 0,35 s, volle Kraft bis 3 s, langsames Verglühen bis etwa 6,5 s
      const rumble = smooth(0, 0.3, a) * 0.28, burst = smooth(0.33, 0.45, a), pulse = calm ? 1 : 0.9 + 0.1 * Math.sin(time * 11) * Math.sin(time * 4.3)
      near(u.uGlow, (rumble * (1 - burst) + burst * (1 + 0.35 * Math.exp(-(a - 0.4) * 3)) * (1 - smooth(2.9, 6, a))) * (0.35 + 0.65 * P) * pulse, 16, 6, dt)
      near(u.uFount, burst * (1.0 + 0.16 * Math.exp(-(a - 0.45) * 2.5)) * (1 - smooth(2.6, 4.7, a)) * P * (calm ? 0.45 : 1), 9, 5, dt)
      u.uCloud.value = Math.max(u.uCloud.value, (1 - (1 - clamp((a - 0.4) / 4.6)) ** 2.4) * (0.45 + 0.55 * P))
      near(u.uVeil, burst * (1 - smooth(4.9, 7, a)), 12, 6, dt)
      u.uFlow.value = Math.max(u.uFlow.value, (1 - (1 - clamp((a - 0.75) / 3.4)) ** 1.7) * (0.4 + 0.6 * P)); near(u.uHeat, burst * (1 - smooth(3.9, 6.6, a)), 12, 6, dt)
      // Blitze: höchstens zwei je Sekunde
      boltT += dt
      if (!calm && P > 0.35 && a > boltNext && a < 4.3) { boltT = 0; boltNext = a + 0.52 + 0.5 * Math.abs(Math.sin(a * 17)); const k = Math.floor(a * 7.7) % 5; u.uBolt.value = u.uCloud.value > [0.3, 0.55, 0.75, 0.45, 0.2][k]! ? k : 4; u.uFlashAt.value.copy(ends[u.uBolt.value]!) }
      u.uFlash.value = calm || a < 0.7 ? 0 : 1.5 * Math.exp(-boltT * 9) * (boltT > 0.07 && boltT < 0.11 ? 0.35 : 1)
      light = u.uGlow.value * (calm ? 0.8 : 0.84 + 0.16 * Math.sin(time * 17) * Math.sin(time * 7.1 + 1) + 0.06 * Math.sin(time * 41))
      if (a > 7.6) { age = -1; power = light = 0; for (const k of ['uGlow', 'uFount', 'uHeat', 'uFlow', 'uFlash', 'uCloud', 'uVeil'] as const) u[k].value = 0; u.uBolt.value = -1; for (const m of extra) m.visible = false }
    },
  }
}
