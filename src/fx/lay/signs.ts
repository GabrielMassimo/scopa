// Zeichen der vier Asse aus Licht: Adlerschwingen, Weinkrone, Klinge, Ranken.
import * as THREE from 'three'
import type { Pose } from '../../cards/card.ts'
import { makeRandom, rnd } from '../../core/util.ts'
import type { Fx } from '../context.ts'
import { BLEND, CAFE, NOISE, Pool, show, TAU, V } from './kit.ts'

type Sign = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
const sign = (geometry: () => THREE.BufferGeometry, uniforms: Record<string, number>, vertexShader: string, fragmentShader: string, extra: THREE.ShaderMaterialParameters = {}) => {
  let g: THREE.BufferGeometry | null = null
  return new Pool<Sign>(() => {
    g ??= geometry()
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader, fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), ...extra }))
    m.frustumCulled = false; m.renderOrder = 14
    return m
  })
}
const U = (m: Sign, k: string, v: number) => { m.material.uniforms[k]!.value = v }
const place = (m: Sign, to: Pose, y = 0) => { m.position.set(to.pos.x, y, to.pos.z); m.quaternion.copy(to.quat); m.scale.setScalar(to.scale) }

// ---------- Adler (Asso di Ori): goldene Schwingen, öffnen sich einmal und vergehen als Federn ----------
const wings = sign(() => {
  const strip = new THREE.PlaneGeometry(2, 1, 2, 10), g = new THREE.InstancedBufferGeometry(), list: number[] = [], r = makeRandom(5)
  g.setIndex(strip.index); g.setAttribute('position', strip.attributes.position!)
  // Decken zuletzt: Sie liegen über den Schwungfedern
  for (const [layer, n] of [[0, 13], [1, 11], [2, 8]] as const) for (const side of [1, -1]) for (let i = 0; i < n; i++) list.push(side, layer, i / (n - 1), r())
  g.setAttribute('aF', new THREE.InstancedBufferAttribute(new Float32Array(list), 4)); g.instanceCount = list.length / 4
  return g
}, { uOpen: 0, uGone: 0, uBeat: 0, uTime: 0 }, `
  attribute vec4 aF; uniform float uOpen, uGone, uBeat, uTime; varying vec2 vQ; varying float vLayer, vFade, vO, vSeed;
  void main(){
    float side = aF.x, layer = aF.y, o = aF.z; vSeed = aF.w; vLayer = layer; vO = o;
    float open = clamp(uOpen * 1.35 - o * 0.35, 0.0, 1.35);
    vec2 S = vec2(0.5, -0.3), W = mix(vec2(0.62, -0.75), vec2(1.3, -0.95), open), T = mix(vec2(0.66, -0.55), vec2(2.05, -0.72), open);
    vec2 base = o < 0.55 ? mix(S, W, o / 0.55) : mix(W, T, (o - 0.55) / 0.45);
    float ang = mix(0.06 + 0.1 * o, mix(0.1, 1.75, pow(o, 1.45)), open), len = mix(0.85, 1.55, sin(min(1.0, o * 1.05) * 1.75)) * (layer < 0.5 ? 1.0 : layer < 1.5 ? 0.6 : 0.34) * mix(0.55, 1.0, min(open, 1.0));
    float u = position.y + 0.5, w = (layer < 0.5 ? 0.15 : 0.13) * (1.0 + 0.25 * o); vQ = vec2(position.x, u);
    float g = clamp(uGone * 1.7 - vSeed * 0.7, 0.0, 1.0); vFade = 1.0 - g;
    ang += (vSeed - 0.5) * 2.4 * g; vec2 d = vec2(sin(ang), cos(ang)), n = vec2(d.y, -d.x);
    float bow = 0.16 * u * u * len; vec2 p = base + d * u * len + n * (position.x * w + bow * (0.5 - o));
    p += vec2(sin(1.2 + o), cos(1.2 + o) * 0.4) * g * (0.5 + vSeed) + vec2(sin(uTime * 4.0 + vSeed * 30.0), cos(uTime * 3.0 + vSeed * 20.0)) * 0.1 * g;
    float r = p.x - 0.5; float y = 0.1 + layer * 0.03 + o * 0.012 + r * (0.32 + uBeat * 0.4) * min(open, 1.0) + 0.05 * (1.0 - position.x * position.x) + g * (0.5 + vSeed * 0.9);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x * side, y, p.y, 1.0);
  }`, `
  varying vec2 vQ; varying float vLayer, vFade, vO, vSeed; uniform float uOpen, uGone;
  void main(){
    float u = vQ.y, v = vQ.x, w = min(1.0, 0.35 + u * 5.0) * sqrt(max(0.0, 1.0 - pow(u, 7.0))), e = abs(v) / max(w, 1e-3), aa = fwidth(e) * 1.2;
    float body = smoothstep(1.0, 1.0 - aa - 0.04, e); if (body <= 0.003) discard;
    float rim = smoothstep(0.62, 0.97, e), shaft = smoothstep(0.13, 0.02, abs(v)), barb = 0.82 + 0.18 * sin((u * 46.0 + abs(v) * 9.0));
    vec3 deep = vec3(0.62, 0.23, 0.025), gold = vec3(1.25, 0.66, 0.14), pale = vec3(1.9, 1.35, 0.6);
    vec3 c = mix(deep, gold, smoothstep(0.0, 0.9, u) * 0.75 + 0.12 * vLayer) * barb; c = mix(c, pale, max(rim * 0.55 * (0.4 + 0.6 * u), shaft * 0.8));
    c *= 0.75 + 0.5 * (1.0 - vFade) + 0.7 * smoothstep(0.3, 0.0, abs(uOpen - 0.75)) ;
    float a = body * smoothstep(0.0, 0.35, vFade) * smoothstep(0.0, 0.12, u + 0.04) * min(1.0, uOpen * 5.0) * 0.9;
    gl_FragColor = vec4(c * a, a * mix(0.4, 0.92, vFade));
  }`, BLEND)
/** Öffnet sich ab jetzt. `size` 1 = Spannweite rund 6,5 */
export function eagle(fx: Fx, to: Pose, size: number, dur: number) {
  return show(fx, wings, dur, (m) => { place(m, to); m.scale.multiplyScalar(size); m.renderOrder = 17 }, (m, t) => {
    const s = t * dur, o = Math.min(1, s / 0.34), open = 1 + 2.4 * (o - 1) ** 3 + 1.4 * (o - 1) ** 2
    U(m, 'uOpen', Math.max(0, open)); U(m, 'uTime', s); U(m, 'uBeat', 0.9 * Math.sin(Math.min(1, s / 0.6) * Math.PI) - 0.35 * Math.min(1, s / 0.6))
    const g = Math.max(0, (t - 0.46) / 0.54); U(m, 'uGone', g); m.position.y = 0.02
  })
}

// ---------- Weinkrone (Asso di Coppe) ----------
const crowns = sign(() => new THREE.CylinderGeometry(1, 1, 1, 132, 12, true).translate(0, 0.5, 0), { uT: 0, uH: 1.3, uSeed: 0 }, `
  uniform float uT, uH, uSeed; varying vec3 vN, vW; varying vec2 vQ; varying float vF;
  vec3 at(float a, float v){
    float f = pow(0.5 + 0.5 * cos(a * 12.0 + 1.6 * sin(a * 2.0 + uSeed)), 2.2) * (0.65 + 0.35 * sin(a * 5.0 + uSeed * 3.0));
    float rise = uT < 0.34 ? 1.0 - pow(1.0 - uT / 0.34, 2.0) : 1.0 - pow((uT - 0.34) / 0.66, 1.7);
    float h = uH * rise * (0.42 + 0.58 * f * smoothstep(0.0, 0.25, uT) + 0.08 * sin(a * 3.0 + uSeed));
    float out_ = 0.16 + 0.75 * (1.0 - pow(1.0 - uT, 2.0)), flare = v * v * (0.12 + 0.42 * uT + 0.2 * f * uT);
    vec2 r = vec2(0.52, 0.83) + out_ + flare; return vec3(cos(a) * r.x, h * v, sin(a) * r.y);
  }
  void main(){
    float a = uv.x * 6.28318, v = uv.y; vec3 p = at(a, v), pa = at(a + 0.02, v) - p, pv = at(a, v + 0.03) - p; vF = 0.0;
    vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * cross(pv + vec3(0.0, 1e-4, 0.0), pa)); vQ = vec2(a, v); gl_Position = projectionMatrix * viewMatrix * w;
  }`, `
  uniform float uT, uSeed; varying vec3 vN, vW; varying vec2 vQ; ${CAFE}${NOISE}
  void main(){
    float n = vnoise(vec2(vQ.x * 7.0, vQ.y * 2.6 - uT * 3.0) + uSeed); float tear = smoothstep(0.42, 1.0, uT) * 1.15; if (n * 0.75 + 0.25 * (1.0 - vQ.y) < tear) discard;
    vec3 v = normalize(cameraPosition - vW), nn = normalize(vN); if (dot(nn, v) < 0.0) nn = -nn;
    nn = normalize(nn + 0.35 * vec3(vnoise(vQ * vec2(9.0, 5.0)) - 0.5, 0.0, vnoise(vQ * vec2(8.0, 6.0) + 7.0) - 0.5));
    float thin = pow(1.0 - max(dot(nn, v), 0.0), 2.0); vec3 c = cafe(nn, v, vW, mix(vec3(0.1, 0.002, 0.009), vec3(0.24, 0.006, 0.02), vQ.y), 0.95);
    c += vec3(0.24, 0.006, 0.018) * (0.08 + 0.7 * vQ.y * vQ.y) + vec3(1.0, 0.55, 0.42) * smoothstep(0.93, 1.0, vQ.y) * 0.3;
    float a = mix(0.72, 0.95, thin) * smoothstep(0.0, 0.05, uT) * (1.0 - smoothstep(0.8, 1.0, uT)); gl_FragColor = vec4(c * a, a);
  }`, BLEND)
export function crown(fx: Fx, to: Pose, height: number, dur: number) {
  return show(fx, crowns, dur, (m) => { place(m, to, 0.004); U(m, 'uH', height); U(m, 'uSeed', rnd(0, 9)); m.renderOrder = 17 }, (m, t) => U(m, 'uT', t))
}

// ---------- Klinge (Asso di Spade): Spitze im Ursprung, steckt senkrecht ----------
const LONG = 2.15
const swords = sign(() => {
  const parts: [THREE.BufferGeometry, number][] = []
  const blade = new THREE.CylinderGeometry(1, 1, LONG, 4, 26, true).rotateY(Math.PI / 4), p = blade.attributes.position!
  for (let i = 0; i < p.count; i++) { const h = Math.max(0, p.getY(i) / LONG + 0.5), w = Math.min(1, (h / 0.16) ** 0.75) * (0.115 + 0.03 * h); p.setXYZ(i, p.getX(i) * w * 1.414, h * LONG, p.getZ(i) * w * 0.32) }
  blade.scale(1, 1, 1); parts.push([blade, 0])
  const guard = new THREE.CylinderGeometry(0.05, 0.05, 0.86, 10, 14).rotateZ(Math.PI / 2), q = guard.attributes.position!
  for (let i = 0; i < q.count; i++) { const x = q.getX(i) / 0.43; q.setXYZ(i, q.getX(i), q.getY(i) * (1 + 0.7 * x * x) + LONG + 0.03 - 0.12 * x * x, q.getZ(i) * (1 + 0.7 * x * x)) }
  parts.push([guard, 1], [new THREE.CylinderGeometry(0.055, 0.045, 0.42, 10, 6).translate(0, LONG + 0.26, 0), 1], [new THREE.SphereGeometry(0.095, 12, 9).translate(0, LONG + 0.52, 0), 1])
  const pos: number[] = [], nor: number[] = [], part: number[] = []
  for (const [e, k] of parts) { const f = e.index ? e.toNonIndexed() : e; if (k === 0) f.computeVertexNormals(); pos.push(...(f.attributes.position!.array as Float32Array)); nor.push(...(f.attributes.normal!.array as Float32Array)); for (let i = 0; i < f.attributes.position!.count; i++) part.push(k) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1))
  return g
}, { uRing: 0, uTime: 0, uGone: 0, uHeat: 1 }, `
  attribute float aPart; uniform float uRing, uTime; varying vec3 vN, vW, vP; varying float vPart;
  void main(){ vec3 p = position; vPart = aPart; vP = p; float h = p.y * 0.5; p.x += uRing * sin(uTime * 62.0) * h * h * 0.16; p.z += uRing * sin(uTime * 47.0) * h * h * 0.06;
    vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`, `
  uniform float uGone, uHeat, uTime; varying vec3 vN, vW, vP; varying float vPart; ${CAFE}${NOISE}
  void main(){
    float h = vP.y / 2.75, cutoff = uGone * 1.25 - 0.12, e = h - cutoff + (vnoise(vP.xy * vec2(26.0, 14.0)) - 0.5) * 0.16; if (e < 0.0) discard;
    vec3 v = normalize(cameraPosition - vW), n = normalize(vN); if (dot(n, v) < 0.0) n = -n; float f = pow(1.0 - max(dot(n, v), 0.0), 2.0);
    vec3 steel = vec3(0.42, 0.52, 0.72), gold = vec3(0.95, 0.52, 0.12); float groove = smoothstep(0.022, 0.008, abs(vP.x)) * step(0.35, vP.y);
    vec3 c = cafe(n, v, vW, mix(steel, gold, vPart), 0.85);
    if (vPart < 0.5) { float q = abs(vP.x) / (0.115 + 0.03 * vP.y / 2.15); c = c * (vP.x > 0.0 ? 0.55 : 1.25) + vec3(0.1, 0.18, 0.5) * f * uHeat; c += vec3(0.75, 0.95, 1.5) * smoothstep(0.74, 1.0, q) * uHeat; c *= 1.0 - 0.55 * groove; c += vec3(0.8, 1.05, 1.7) * exp(-vP.y * 3.4) * uHeat; }
    else { float w = step(2.2, vP.y) * step(vP.y, 2.6); c = mix(c, c * vec3(0.42, 0.1, 0.1) * (0.7 + 0.5 * step(0.5, fract(vP.y * 14.0 + vP.x * 5.0))), w) + vec3(1.0, 0.5, 0.12) * 0.08 * uHeat; }
    c += vec3(0.7, 1.0, 2.2) * smoothstep(0.09, 0.0, e) * step(0.01, uGone); gl_FragColor = vec4(c, 1.0);
  }`)
/** Klinge fährt von oben an `foot` in den Marmor. `fall` Sekunden bis zum Einschlag, danach schwingt sie nach. */
export function sword(fx: Fx, foot: THREE.Vector3, tilt: THREE.Euler, fall: number, dur: number) {
  const dir = V(0, 1, 0).applyEuler(tilt)
  return show(fx, swords, dur, (m) => { m.rotation.copy(tilt); m.scale.setScalar(1); m.renderOrder = 13 }, (m, t) => {
    const s = t * dur, u = Math.min(1, s / fall), after = Math.max(0, s - fall)
    m.position.copy(foot).addScaledVector(dir, 5.2 * (1 - u * u) - 0.2)
    U(m, 'uTime', s); U(m, 'uRing', u < 1 ? 0 : Math.exp(-after * 5.5)); U(m, 'uHeat', u < 1 ? 1.1 : 0.55 + 0.9 * Math.exp(-after * 7)); U(m, 'uGone', Math.max(0, (t - 0.62) / 0.38))
  })
}

// ---------- Ranken (Asso di Bastoni) ----------
const vines = sign(() => {
  const r = makeRandom(11), R = (a: number, b: number) => a + (b - a) * r(), pos: number[] = [], nor: number[] = [], mid: number[] = [], late: number[] = [], col: number[] = [], idx: number[] = []
  const put = (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Vector3, l: number, rgb: [number, number, number]) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); mid.push(c.x, c.y, c.z); late.push(l); col.push(...rgb); return pos.length / 3 - 1 }
  const leaf = (root: THREE.Vector3, yaw: number, size: number, l: number) => {
    const g = 0.75 + r() * 0.5, lift = R(0.25, 0.7), rows: number[][] = []
    for (let i = 0; i <= 5; i++) { const u = i / 5, w = 0.34 * Math.sin(Math.PI * u ** 0.75) ** 0.85 + 0.004, line: number[] = []
      for (const v of [-1, 0, 1]) {
        const q = V(v * w, 0.05 * Math.abs(v) + lift * u * (1 - 0.55 * u) + 0.02, u).multiplyScalar(size).applyAxisAngle(V(0, 1, 0), yaw).add(root), n = V(-v * 0.45, 1, -lift * (1 - 1.1 * u)).normalize().applyAxisAngle(V(0, 1, 0), yaw)
        line.push(put(q, n, root, Math.min(0.97, l + u * 0.03), v === 0 ? [0.3 * g, 0.42 * g, 0.13 * g] : [0.07 * g, 0.21 * g, 0.045 * g]))
      } rows.push(line) }
    for (let i = 0; i < 5; i++) for (let k = 0; k < 2; k++) { const a = rows[i]![k]!, b = rows[i]![k + 1]!, c = rows[i + 1]![k]!, d = rows[i + 1]![k + 1]!; idx.push(a, b, c, b, d, c) }
  }
  const N = 8
  for (let k = 0; k < N; k++) {
    // Start unter der Karte, dann nach außen, am Ende eingerollt
    let a = (k / N) * TAU + R(-0.18, 0.18); const curl = (k % 2 ? 1 : -1) * R(0.7, 1.1), edge = 0.97 * Math.min(0.5 / Math.max(1e-3, Math.abs(Math.cos(a))), 0.81 / Math.max(1e-3, Math.abs(Math.sin(a)))), p = V(Math.cos(a) * edge, -0.07, Math.sin(a) * edge), pts = [p.clone()], long = R(0.105, 0.145), n = 15
    for (let i = 1; i <= n; i++) { const u = i / n; a += curl * (0.05 + 0.75 * u ** 3.2) + Math.sin(i * 1.3 + k) * 0.12 * (1 - u); p.x += Math.cos(a) * long * (1 - 0.35 * u); p.z += Math.sin(a) * long * (1 - 0.35 * u); p.y = 0.03 - 0.06 * (1 - u) ** 6 + 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 1.5 * R(0.75, 1.1) + 0.06 * u; pts.push(p.clone()) }
    const curve = new THREE.CatmullRomCurve3(pts), seg = 44, rad = 6, fr = curve.computeFrenetFrames(seg), first = pos.length / 3
    for (let i = 0; i <= seg; i++) { const u = i / seg, c = curve.getPointAt(u), w = 0.052 * (1 - u) ** 0.7 + 0.01
      for (let j = 0; j <= rad; j++) { const t = (j / rad) * TAU, d = fr.normals[i]!.clone().multiplyScalar(Math.cos(t)).addScaledVector(fr.binormals[i]!, Math.sin(t)); put(c.clone().addScaledVector(d, w), d, c, u * 0.92, [0.26 - 0.16 * u, 0.17 + 0.07 * u, 0.07]) } }
    for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const q = first + i * (rad + 1) + j; idx.push(q, q + 1, q + rad + 1, q + 1, q + rad + 2, q + rad + 1) }
    for (let i = 2; i < 8; i++) { const u = 0.2 + i * 0.088 + R(-0.02, 0.02), c = curve.getPointAt(u), t = curve.getTangentAt(u), s = i % 2 ? 1 : -1; leaf(c, Math.atan2(t.x, t.z) + s * R(0.7, 1.15), R(0.3, 0.44) * (1 - 0.35 * u), u * 0.92) }
  }
  const g = new THREE.BufferGeometry()
  for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['aMid', mid, 3], ['aLate', late, 1], ['aCol', col, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n))
  g.setIndex(idx); return g
}, { uGrow: 0, uGlow: 0, uTime: 0 }, `
  attribute vec3 aMid, aCol; attribute float aLate; uniform float uGrow, uTime; varying vec3 vN, vW, vC; varying float vTip;
  void main(){
    float k = clamp((uGrow * 1.16 - aLate) / 0.16, 0.0, 1.0), pop = k * (1.0 + 0.9 * (1.0 - k) * k); vTip = (1.0 - k) * step(0.001, k);
    vec3 p = mix(aMid, position, pop); p.y += 0.02 * sin(uTime * 9.0 + aLate * 9.0) * aLate;
    vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vC = aCol; gl_Position = projectionMatrix * viewMatrix * w;
  }`, `
  uniform float uGlow; varying vec3 vN, vW, vC; varying float vTip; ${CAFE}
  void main(){
    vec3 v = normalize(cameraPosition - vW), n = normalize(vN); if (dot(n, v) < 0.0) n = -n;
    vec3 c = cafe(n, v, vW, vC, 0.45); c += vec3(0.8, 0.85, 0.22) * (vTip * 0.7 + uGlow * 0.25 * pow(1.0 - max(dot(n, v), 0.0), 2.0));
    gl_FragColor = vec4(c, 1.0);
  }`)
/** Ranken schießen heraus, stehen kurz, ziehen sich zurück */
export function tendrils(fx: Fx, to: Pose, size: number, dur: number) {
  return show(fx, vines, dur, (m) => { place(m, to); m.scale.multiplyScalar(size); m.renderOrder = 0 }, (m, t) => {
    const s = t * dur, up = 1 - (1 - Math.min(1, s / 0.4)) ** 2.6, down = Math.max(0, (t - 0.6) / 0.4) ** 1.7
    U(m, 'uGrow', up * (1 - down)); U(m, 'uTime', s); U(m, 'uGlow', Math.exp(-s * 3.5))
  })
}
