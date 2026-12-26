import * as THREE from 'three'
import { BACK, CEIL, FLOOR, G, SIDE, WIN } from './dims.ts'
import { atlasTexture, noiseTexture, tileTexture } from './textures.ts'

const f = (n: number) => n.toFixed(4)
/** Gedachte Lichter: Ort, Reichweite, Farbe * Stärke, Richtung (Kegel, w = Kosinus des Rands, -1 = rundum), Gruppe */
interface Lamp { at: [number, number, number]; reach: number; color: string; power: number; dir?: [number, number, number]; cone?: number; group: number }
export const LAMPS: Lamp[] = [
  { at: [-2.2, 12.5, -2.6], reach: 17, color: '#ffc98a', power: 1.5, dir: [0.05, -1, 0.05], cone: 0.42, group: G.lamp },
  { at: [17, 25, -54], reach: 13, color: '#ffb566', power: 2.3, dir: [0, -1, 0], cone: 0.35, group: G.bar },
  { at: [33, 25, -54], reach: 13, color: '#ffb566', power: 2.3, dir: [0, -1, 0], cone: 0.35, group: G.bar },
  { at: [-20.5, 21, -76.5], reach: 9, color: '#ffae5c', power: 1.5, group: G.wall },
  { at: [20.5, 21, -76.5], reach: 9, color: '#ffae5c', power: 1.5, group: G.wall },
  { at: [34, 20, -70], reach: 11, color: '#ff9a3c', power: 1.1, group: G.shelf },
  { at: [-11.5, 4.6, -57], reach: 7, color: '#ffb05e', power: 1.5, group: G.candle },
  { at: [-45, 24, -52], reach: 11, color: '#ffa552', power: 1.3, group: G.wall },
]
const N = LAMPS.length

/** Werte, die alle Materialien des Raums teilen */
export function makeShared() {
  return {
    uTime: { value: 0 }, tNoise: { value: noiseTexture() }, tAtlas: { value: atlasTexture() }, tTile: { value: tileTexture() },
    uLP: { value: LAMPS.map((l) => new THREE.Vector4(...l.at, l.reach)) },
    uLD: { value: LAMPS.map((l) => { const d = new THREE.Vector3(...(l.dir ?? [0, -1, 0])).normalize(); return new THREE.Vector4(d.x, d.y, d.z, l.dir ? l.cone! : -1) }) },
    uLC: { value: LAMPS.map((l) => new THREE.Color(l.color).multiplyScalar(l.power)) },
    /** Helligkeit je Lichtgruppe */
    uGroup: { value: [1, 1, 1, 1, 1] as number[] },
    uAmb: { value: 1 },
    uMoon: { value: new THREE.Color(0.2, 0.3, 0.52) }, uMoonDir: { value: new THREE.Vector3(0.24, 0.42, -0.87).normalize() },
    /** Lavaschein durchs Fenster und seine Richtung */
    uLava: { value: new THREE.Color(0, 0, 0) }, uLavaDir: { value: new THREE.Vector3(0.05, 0.16, -1).normalize() },
    uShake: { value: 0 },
    /** 1 = Kamera schaut steil von oben: Der Lavaschein reicht dann bis unter den Tisch */
    uSteep: { value: 0 },
  }
}
export type Shared = ReturnType<typeof makeShared>

/** Kehrwert der Tiefe steckt im Alphakanal, daraus rechnet lens.ts die Unschärfe */
// Ungültige Rechenwerte abfangen: Ein einziger Bildpunkt würde sonst durch die Unschärfe zum schwarzen Fleck
export const DEPTH_OUT = 'vec3 safe(vec3 c){ float s = c.r + c.g + c.b; return s >= 0.0 && s < 600.0 ? c : vec3(0.02, 0.014, 0.01); } float roomDepth(float viewZ){ return clamp(4.0 / max(-viewZ, 4.0), 0.0, 1.0); }'
/** Durchsichtiges lässt die gespeicherte Tiefe stehen */
export const KEEP_DEPTH = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const
export const ADD_DEPTH = { ...KEEP_DEPTH, blendDst: THREE.OneFactor } as const

/** Wo fällt Licht aus Richtung `dir` durchs Sprossenfenster? */
export const WINDOW = `
float windowMask(vec3 p, vec3 dir, float soft){
  if (dir.z > -0.02) return 0.0;
  float t = (${f(BACK)} - p.z) / dir.z; if (t < 0.0) return 0.0;
  vec2 w = p.xy + dir.xy * t; float s = soft * (0.25 + t * 0.022);
  float d = w.y < ${f(WIN.spring)} ? max(abs(w.x) - ${f(WIN.w)}, ${f(WIN.sill)} - w.y) : length(vec2(w.x, w.y - ${f(WIN.spring)})) - ${f(WIN.w)};
  float m = 1.0 - smoothstep(-s, s, d);
  float bx = min(abs(w.x), min(abs(abs(w.x) - ${f(WIN.w / 2)}), 9.0)), by = abs(fract((w.y - ${f(WIN.spring)}) / 7.67 + 0.5) - 0.5) * 7.67;
  m *= mix(1.0, smoothstep(0.35 - s, 0.35 + s, bx), 0.9) * mix(1.0, smoothstep(0.35 - s, 0.35 + s, by), 0.9);
  return m;
}`
const LIGHT = `
float sq(float x){ return x * x; }
#define NL ${N}
uniform vec4 uLP[NL]; uniform vec4 uLD[NL]; uniform vec3 uLC[NL]; uniform float uGroup[5]; uniform float uAmb, uTime; uniform vec3 uMoon, uMoonDir, uLava, uLavaDir; uniform float uSteep;
const int LG[NL] = int[NL](${LAMPS.map((l) => l.group).join(', ')});
${WINDOW}
// Was sich in blanken Flächen spiegelt: Fenster, Regal, Lampen, dunkler Raum
vec3 mirror(vec3 p, vec3 r, float soft){
  vec3 c = mix(vec3(0.012, 0.009, 0.008), vec3(0.03, 0.018, 0.01), smoothstep(-0.4, 0.7, r.y)) * uAmb;
  float w = windowMask(p, r, soft); c += w * (uMoon * 0.75 + uLava * 1.3);
  if (r.z < -0.02) { float t = (${f(BACK + 2)} - p.z) / r.z; vec2 q = p.xy + r.xy * t; float s = 1.0 + soft * 3.0;
    c += vec3(0.95, 0.46, 0.13) * uGroup[3] * 0.55 * smoothstep(23.0 - s, 24.0 + s, q.x) * smoothstep(46.0 + s, 45.0 - s, q.x) * smoothstep(8.0 - s, 9.0 + s, q.y) * smoothstep(39.0 + s, 37.0 - s, q.y); }
  for (int i = 1; i < NL; i++) { vec3 d = normalize(uLP[i].xyz - p); c += uLC[i] * uGroup[LG[i]] * pow(max(dot(d, r), 0.0), mix(900.0, 40.0, min(soft, 1.0))) * 1.2; }
  return c;
}
// Messing und Chrom brauchen etwas zum Spiegeln: warme Lampe vorn oben, schmaler Streif vom Regal, kühler vom Fenster
vec3 studio(vec3 r){
  vec3 c = vec3(0.95, 0.56, 0.24) * uGroup[1] * smoothstep(0.72, 0.97, dot(r, vec3(0.10, 0.56, 0.82))) * 0.9;
  c += vec3(0.95, 0.50, 0.18) * uGroup[1] * exp(-sq((r.x - 0.66) / 0.10)) * smoothstep(-0.55, 0.1, r.y) * 0.75;
  c += (uMoon * 1.5 + uLava * 1.6) * exp(-sq((r.x + 0.74) / 0.09)) * smoothstep(-0.5, 0.0, r.y);
  return c + vec3(0.050, 0.030, 0.016) * uAmb * (0.5 + 0.5 * r.y);
}
vec3 shade(vec3 p, vec3 n, vec3 v, vec3 alb, float gloss, float metal, float wrap){
  vec3 dif = vec3(0.0), spc = vec3(0.0); float pw = mix(6.0, 220.0, gloss * gloss);
  for (int i = 0; i < NL; i++) {
    vec3 d = uLP[i].xyz - p; float r2 = dot(d, d); vec3 l = d * inversesqrt(r2); float reach = uLP[i].w;
    float a = reach * reach / (r2 + reach * reach * 0.35); a *= a < 0.02 ? a / 0.02 : 1.0;
    if (uLD[i].w > -0.5) a *= smoothstep(uLD[i].w, uLD[i].w + 0.4, dot(-l, uLD[i].xyz));
    if (i == 0 && p.y < -0.2) { vec2 q = p.xz + d.xz * (-p.y / d.y); a *= smoothstep(6.2, 8.2, length(q)); } // Schatten der Tischplatte
    vec3 c = uLC[i] * uGroup[LG[i]] * a;
    dif += c * max((dot(n, l) + wrap) / (1.0 + wrap), 0.0);
    spc += c * pow(max(dot(n, normalize(l + v)), 0.0), pw) * (0.25 + gloss * 2.2);
  }
  // Mond und Lava fallen durchs Fenster und zeichnen die Sprossen auf Boden und Wände
  dif += uMoon * 2.1 * windowMask(p, uMoonDir, 1.0) * max(dot(n, uMoonDir), 0.0);
  float lw = windowMask(p, uLavaDir, 2.2); float near = 1.0 / (1.0 + pow(max(0.0, p.z - ${f(BACK)}) / 34.0, 2.0));
  dif += uLava * (lw * (0.25 + 1.7 * max(dot(n, uLavaDir), 0.0)) + near * (0.20 + 0.45 * max(dot(n, normalize(vec3(-p.x, 8.0 - p.y, ${f(BACK + 1)} - p.z))), 0.0)) + 0.05 + uSteep * 0.55 * smoothstep(20.0, -30.0, p.z));
  // Widerschein der Bucht an der Decke
  if (n.y < -0.4) { float k = texture2D(tNoise, p.xz * vec2(0.012, 0.03) + uTime * vec2(0.02, 0.05)).r * texture2D(tNoise, p.xz * vec2(0.02, 0.02) - uTime * 0.03).g; dif += (uLava * 1.6 + uMoon * 0.16) * near * smoothstep(0.12, 0.5, k) * exp(-abs(p.x) / 26.0); }
  // Umgebung, in den Ecken dunkler
  vec3 e = 1.0 - abs(n); float ao = 1.0 - 0.6 * exp(-(p.y - ${f(FLOOR)}) / 4.0) * e.y - 0.45 * exp(-(${f(CEIL)} - p.y) / 9.0) * e.y - 0.35 * exp(-(${f(SIDE)} - abs(p.x)) / 7.0) * e.x - 0.35 * exp(-(p.z - ${f(BACK)}) / 6.0) * e.z;
  dif += mix(vec3(0.030, 0.021, 0.016), vec3(0.018, 0.021, 0.030), 0.5 + 0.5 * n.y) * uAmb * 1.5 * ao;
  float fr = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  vec3 f0 = mix(vec3(0.045), alb, metal), F = f0 + max(vec3(gloss * gloss) - f0, 0.0) * fr;
  vec3 rf = reflect(-v, n), env = gloss > 0.2 ? mirror(p, rf, 0.1 + (1.0 - gloss) * 2.2) + studio(rf) * metal : vec3(0.0);
  return alb * dif * (1.0 - metal * 0.85) + (spc + env * (0.4 + 1.8 * gloss)) * F;
}`
export const NOISE_PARS = 'uniform sampler2D tNoise;'
const FOG = `vec3 haze(vec3 c, float dist){ return mix(c, vec3(0.012, 0.0125, 0.017) * uAmb + uLava * 0.02, 1.0 - exp(-dist * 0.0042)); }`

/** Das eine Material für fast alles im Raum. `tile` = Fliesenboden, `loose` = wackelt bei Erschütterung */
export function roomMaterial(sh: Shared, opt: { tile?: boolean; loose?: boolean; floorShade?: THREE.Texture } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...sh, tFloor: { value: opt.floorShade ?? null } }, side: THREE.DoubleSide,
    defines: { ...(opt.tile ? { TILE: 1 } : {}), ...(opt.loose ? { LOOSE: 1 } : {}) },
    vertexShader: `
      attribute vec3 aColor; attribute vec4 aMat; varying vec3 vP, vN, vC; varying vec2 vT; varying vec4 vM; varying float vZ;
      #ifdef LOOSE
      attribute vec4 aPivot; uniform float uShake, uTime;
      #endif
      void main(){
        vec3 p = position, n = normal;
        #ifdef LOOSE
        float a = uShake * 0.09 * sin(uTime * (19.0 + aPivot.w * 5.0) + aPivot.w * 9.0) + 0.004 * sin(uTime * 0.9 + aPivot.w * 5.0), c = cos(a), s = sin(a);
        vec2 q = p.xy - aPivot.xy; p.xy = aPivot.xy + vec2(c * q.x - s * q.y, s * q.x + c * q.y); n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y);
        #endif
        vP = p; vN = n; vC = aColor; vM = aMat; vT = uv; vec4 mv = viewMatrix * vec4(p, 1.0); vZ = mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vP, vN, vC; varying vec2 vT; varying vec4 vM; varying float vZ;
      uniform sampler2D tNoise, tAtlas, tTile, tFloor;
      ${LIGHT}
      ${FOG}
      ${DEPTH_OUT}
      void main(){
        vec3 n = normalize(vN), v = normalize(cameraPosition - vP), alb = vC; if (dot(n, v) < 0.0) n = -n;
        float gloss = vM.x, metal = vM.y, wrap = 0.12; vec3 add = vec3(0.0);
        #ifdef TILE
          alb = texture2D(tTile, vP.xz / 7.8).rgb; float wear = texture2D(tNoise, vP.xz * 0.013).r;
          gloss = mix(0.45, 0.74, wear); alb = mix(vec3(dot(alb, vec3(0.3, 0.55, 0.15))) * vec3(1.06, 0.95, 0.8), alb, 0.62) * (0.26 + 0.34 * wear); alb *= texture2D(tFloor, (vP.xz - vec2(${f(-SIDE)}, ${f(BACK)})) / vec2(${f(SIDE * 2)}, 124.0)).r;
          vec4 bump = texture2D(tNoise, vP.xz * 0.06); n = normalize(n + vec3(bump.r - 0.5, 0.0, bump.g - 0.5) * 0.05);
        #else
          int kind = int(vM.w + 0.5); vec4 pic = texture2D(tAtlas, vT);
          if (kind == 1) { float g = texture2D(tNoise, vec2(vT.x * 0.6, vT.y * 5.0)).r, h = texture2D(tNoise, vec2(vT.x * 1.5, vT.y * 26.0)).b; alb *= 0.45 + 0.75 * g + 0.35 * (h - 0.5); gloss *= 0.8 + 0.4 * g; }
          else if (kind == 2) { alb = pic.rgb * vC; add = pic.rgb * vM.z; }
          else if (kind == 3) { vec4 q = texture2D(tNoise, vT * 0.9 + 0.2 * texture2D(tNoise, vT * 0.4).rg); float w = pow(1.0 - abs(q.r * 2.0 - 1.0), 9.0); alb = mix(alb * (0.75 + 0.5 * q.g), vec3(0.42, 0.33, 0.22), w * 0.5); }
          else if (kind == 4) { alb *= 0.7 + 0.6 * texture2D(tNoise, vT * 3.0).r; wrap = 0.25; }
          else if (kind == 7) { // Rückwand des Regals, von unten beleuchtet
            float k = fract((vP.y - 9.6) / 7.75), bx = fract((vP.x - 23.6) / 7.467) - 0.5; add = vC * uGroup[3] * (0.16 + 0.95 * exp(-k * 2.6)) * (1.0 - 1.9 * bx * bx) * (0.75 + 0.5 * texture2D(tNoise, vP.xy * 0.05).r); alb = vec3(0.1); }
          else if (kind == 5) { // Tapete mit verblichenem Muster
            vec2 q = vec2(abs(n.x) > 0.5 ? vP.z : vP.x, vP.y) / vec2(5.2, 6.8); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 c = fract(q) - 0.5; float a = atan(c.x, c.y), l = length(c * vec2(1.25, 1.0));
            float m = smoothstep(0.03, 0.0, abs(l - 0.24 - 0.11 * cos(a * 4.0)) - 0.02) + smoothstep(0.03, 0.0, l - 0.07 - 0.03 * cos(a * 8.0)); float w = texture2D(tNoise, vP.xy * 0.02 + vP.z * 0.013).r;
            alb = mix(alb, vec3(0.22, 0.17, 0.08), clamp(m, 0.0, 1.0) * 0.17 * (0.4 + w)) * (0.55 + 0.7 * w); gloss += 0.08 * m; }
          else if (kind == 6) { wrap = 0.35; float fz = pow(1.0 - max(dot(n, v), 0.0), 2.0); alb *= 0.6 + 1.6 * fz; }
          else alb *= 0.85 + 0.3 * texture2D(tNoise, vT * 0.8).r;
          if (kind != 2 && kind != 7) add = vC * vM.z * (vM.z > 0.2 ? 0.1 + 0.9 * uGroup[2] : 1.0); // Lampen dimmen mit
        #endif
        vec3 c = shade(vP, n, v, alb, clamp(gloss, 0.0, 1.0), metal, wrap) + add;
        gl_FragColor = vec4(safe(haze(c, -vZ)), roomDepth(vZ));
      }`,
  })
}
/** Flaschen: dunkles Glas, durchleuchtet vom Regal, mit Lichtkante */
export function bottleMaterial(sh: Shared) {
  return new THREE.ShaderMaterial({
    uniforms: { ...sh },
    vertexShader: `
      attribute vec4 aGlass; varying vec3 vP, vN, vC; varying float vZ, vH; varying vec2 vS; uniform float uShake, uTime;
      void main(){
        vC = aGlass.rgb; float seed = aGlass.a; vH = position.y; vS = vec2(seed, position.y);
        vec3 p = position; float a = uShake * 0.07 * sin(uTime * (31.0 + seed * 17.0) + seed * 40.0); p.x += a * p.y; p.z += a * 0.5 * p.y;
        vec4 w = instanceMatrix * vec4(p, 1.0); vP = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vec4 mv = viewMatrix * w; vZ = mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vP, vN, vC; varying float vZ, vH; varying vec2 vS; uniform sampler2D tNoise;
      ${LIGHT}
      ${FOG}
      ${DEPTH_OUT}
      void main(){
        vec3 n = normalize(vN), v = normalize(cameraPosition - vP); float nv = max(dot(n, v), 0.0);
        float back = vP.z < -70.0 ? 1.0 : 0.16, fill = 3.0 + 1.5 * fract(vS.x * 5.3); vec3 lightCol = vec3(1.0, 0.66, 0.34) * uGroup[3] * back;
        // Durchlicht: Mitte leuchtet in der Farbe des Inhalts, der Rand bricht dunkel weg, ganz außen eine helle Kante
        float body = smoothstep(0.16, 0.85, nv); vec3 tint = mix(vC * vC * 1.6 + vC * 0.35, vC * 0.45 + 0.05, smoothstep(fill - 0.08, fill + 0.08, vH));
        vec3 c = tint * lightCol * body * (1.25 - 0.13 * vH) * (0.6 + 0.8 * fract(vS.x * 3.7));
        c += lightCol * (vC * 0.5 + 0.35) * smoothstep(0.30, 0.10, nv) * smoothstep(-0.02, 0.06, nv) * (n.x > 0.0 ? 0.5 : 0.28);
        float label = smoothstep(0.75, 0.85, vH) * smoothstep(2.7, 2.6, vH) * step(0.3, vS.x);
        vec3 paper = mix(vec3(0.42, 0.33, 0.19), vec3(0.20, 0.05, 0.04), step(0.72, fract(vS.x * 7.0))); paper *= 0.55 + 0.45 * step(0.35, fract(vH * 1.1 + 0.3));
        vec3 lab = shade(vP, n, v, paper, 0.2, 0.0, 0.2) + paper * lightCol * 0.10;
        c += shade(vP, n, v, vC * 0.05, 0.9, 0.0, 0.0); c = mix(c, lab, label); if (vH > 6.0) c = mix(c, shade(vP, n, v, vec3(0.10, 0.03, 0.02), 0.4, 0.0, 0.1), 0.85);
        gl_FragColor = vec4(safe(haze(c, -vZ)), roomDepth(vZ));
      }`,
  })
}
