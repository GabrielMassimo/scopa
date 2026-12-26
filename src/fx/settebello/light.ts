import * as THREE from 'three'
import { CARD_H, CARD_T, CARD_W } from '../../cards/geometry.ts'
import { COIN_R, COINS, SPOTS } from './places.ts'

const flat = (w: number, h: number, sx = 1, sy = 1) => new THREE.PlaneGeometry(w, h, sx, sy).rotateX(-Math.PI / 2)

/** Glanzhaut dicht über dem Kartenbild: Lichtstreif, Glühen einzelner Münzen und die leeren Mulden, aus denen sie kamen. */
export function makeSkin() {
  const u = {
    uMap: { value: null as THREE.Texture | null }, uBend: { value: new THREE.Vector3(0, 0, 1) }, uSweep: { value: -1 }, uSheen: { value: 0 }, uTime: { value: 0 },
    uSpot: { value: SPOTS }, uR: { value: COIN_R }, uLit: { value: new Array<number>(COINS).fill(0) }, uHole: { value: new Array<number>(COINS).fill(0) }, uHeat: { value: 0 }, uLiquid: { value: 0 },
  }
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `uniform vec3 uBend; varying vec2 vUv;
      void main(){ vUv = uv; vec3 p = position; float k = uBend.y;
        if (abs(k) > 1e-4) { vec2 d = uBend.xz; float s = dot(p.xz, d), a = s * k; vec2 side = p.xz - d * s; float y = p.y; p.xz = side + d * (sin(a) / k - y * sin(a)); p.y = (1.0 - cos(a)) / k + y * cos(a); }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uSweep, uSheen, uTime, uR, uHeat, uLiquid; uniform vec2 uSpot[${COINS}]; uniform float uLit[${COINS}], uHole[${COINS}]; varying vec2 vUv;
      // Nur ganze Zahlen, sonst rundet die Grafikeinheit an Zellgrenzen verschieden und es entstehen Nähte
      float hash(vec2 p){ float a = mod(p.x * 127.0 + p.y * 311.0, 289.0); a = mod((a * 34.0 + 1.0) * a, 289.0); a = mod((a * 34.0 + 1.0) * a, 289.0); return a / 289.0; }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      // Oberfläche des flüssigen Goldes, in sich verzogen, damit sie zäh fließt
      float melt(vec2 p){ p += vec2(0.0, uTime * 0.75); p += 0.85 * vec2(noise(p * 1.2 + uTime * 0.7), noise(p * 1.1 - uTime * 0.5 + 4.0)); return noise(p) * 0.7 + noise(p * 2.1 + 7.0) * 0.3; }
      void main(){
        vec2 card = vec2(${CARD_W.toFixed(2)}, ${CARD_H.toFixed(2)}), e = abs(vUv - 0.5) * card - card * 0.5 + 0.075;
        float mask = 1.0 - smoothstep(-0.012, 0.0, length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.075); if (mask <= 0.0) discard;
        vec3 c = texture2D(uMap, vUv).rgb; float yl = min(c.r, c.g * 1.25) - c.b * 1.35, gold = smoothstep(0.1, 0.34, yl);
        float s = dot(vUv * card, normalize(vec2(0.42, 1.0))) / 1.85, d = (s - uSweep);
        float streak = exp(-d * d / 0.006) + 0.5 * exp(-(d + 0.13) * (d + 0.13) / 0.0007);
        vec3 add = vec3(1.0, 0.66, 0.24) * streak * uSheen * (0.1 + 1.5 * gold); float cover = 0.0;
        for (int i = 0; i < ${COINS}; i++) {
          vec2 q = (vUv - uSpot[i]) * card / uR; float r = length(q); if (r > 2.2) continue;
          float in1 = 1.0 - smoothstep(0.95, 1.02, r), h = uHole[i];
          add += vec3(1.0, 0.56, 0.12) * uLit[i] * (in1 * (0.1 + 0.9 * gold) + 0.35 * exp(-max(r - 1.0, 0.0) * 5.0) * (1.0 - in1));
          // Mulde: dunkler Grund, Schatten von oben, flüssiges Gold glimmt am Rand
          float wall = smoothstep(0.5, 1.0, r), shade = smoothstep(-0.9, 0.7, -q.y);
          float wave = 0.5 + 0.5 * sin(q.x * 5.0 + uTime * 5.0 + float(i) * 2.0) * sin(q.y * 4.0 - uTime * 4.0);
          vec3 pit = vec3(0.075, 0.03, 0.008) * (0.25 + 1.1 * shade) + vec3(1.0, 0.4, 0.05) * uHeat * (0.03 + 0.12 * wave * (1.0 - wall) + 0.5 * pow(wall, 4.0) + 1.5 * exp(-(r - 0.95) * (r - 0.95) * 400.0));
          add = mix(add, pit, in1 * h); add += vec3(1.0, 0.5, 0.1) * h * uHeat * 0.3 * exp(-max(r - 1.0, 0.0) * 9.0) * (1.0 - in1);
          cover = max(cover, in1 * h);
        }
        if (uLiquid > 0.01) {
          // Es quillt aus den Mulden, frisst sich über die Karte und zieht sich genauso wieder zurück
          float far = 9.0; for (int i = 0; i < ${COINS}; i++) far = min(far, length((vUv - uSpot[i]) * card));
          float front = uLiquid * 1.18 - 0.62 * clamp(far / 0.42, 0.0, 1.0) - 0.42 * noise(vUv * card * 5.0), wet = smoothstep(0.0, 0.05, front);
          if (wet > 0.0) {
            vec2 w = vUv * card * 2.1; float h = melt(w), hx = melt(w + vec2(0.06, 0.0)), hy = melt(w + vec2(0.0, 0.06));
            float lip = (1.0 - smoothstep(0.02, 0.16, front)) * 0.6; vec3 n = normalize(vec3((h - hx) * 13.0, (h - hy) * 13.0, 1.0));
            // Gemalte Spiegelung wie poliertes Metall: warmer Himmel, dunkler Horizont, helles Lampenband
            float l = clamp(0.5 + n.y * 0.55 - n.x * 0.32 + lip * 0.3, 0.0, 1.0);
            vec3 g = mix(vec3(0.16, 0.055, 0.008), vec3(0.62, 0.27, 0.035), smoothstep(0.04, 0.36, l));
            g = mix(g, vec3(0.3, 0.115, 0.014), smoothstep(0.38, 0.46, l) * (1.0 - smoothstep(0.46, 0.56, l)));
            g = mix(g, vec3(1.0, 0.64, 0.17), smoothstep(0.5, 0.74, l)); g += vec3(1.0, 0.8, 0.45) * pow(smoothstep(0.74, 0.97, l), 2.0) * 1.1;
            g += vec3(1.0, 0.34, 0.04) * (lip * 1.1 + 0.1);
            add = mix(add, g * 0.9, wet); cover = mix(cover, 1.0, wet);
          }
        }
        gl_FragColor = vec4(add * mask, cover * mask);
      }`,
  })
  // Abstand steckt in den Ecken, damit die Biegung ihn mitnimmt
  const front = flat(CARD_W, CARD_H, 6, 14).translate(0, CARD_T / 2 + 0.003, 0), mesh = new THREE.Mesh(front, m); mesh.renderOrder = 5
  // Rückseite, nur für die eine Umdrehung aus flüssigem Gold
  const back = new THREE.Mesh(front.clone().rotateZ(Math.PI), m); back.renderOrder = 5; back.visible = false
  return { mesh, back, u }
}

/** Sieben breite Lichtstrahlen hinter der Karte, langsam drehend */
export function makeRays() {
  const u = { uPower: { value: 0 }, uTurn: { value: 0 }, uOpen: { value: 1 } }
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uPower, uTurn, uOpen; varying vec2 vP;
      void main(){ float r = length(vP), a = atan(vP.y, vP.x); if (r > 1.0) discard;
        float big = 0.5 + 0.5 * cos((a + uTurn) * 7.0), fine = 0.5 + 0.5 * cos((a - uTurn * 0.7) * 17.0 + 1.3), thin = 0.5 + 0.5 * cos((a + uTurn * 1.6) * 31.0);
        float beam = pow(big, 5.0) * (0.55 + 0.45 * fine) + 0.22 * pow(fine, 9.0) + 0.08 * pow(thin, 12.0);
        float reach = 1.0 - smoothstep(0.12, uOpen, r); float core = exp(-r * r * 11.0);
        vec3 col = mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.74, 0.34), reach);
        gl_FragColor = vec4(col * (beam * reach * reach * 0.85 + core * 0.18) * uPower, 1.0); }`,
  })
  const mesh = new THREE.Mesh(flat(2, 2), m); mesh.position.y = -0.4; mesh.renderOrder = 2
  return { mesh, u }
}

/** Lichtschweife der kreisenden Münzen: ein schmales Band auf der Bahn, hell direkt hinter jeder Münze */
export function makeTrail() {
  const u = { uPhase: { value: 0 }, uPower: { value: 0 }, uLength: { value: 0.6 } }
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vP; varying float vY; void main(){ vP = position.xz; vY = uv.y * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uPhase, uPower, uLength; varying vec2 vP; varying float vY;
      void main(){ float f = fract((uPhase - atan(vP.y, vP.x)) / 6.2831853 * ${COINS}.0); float tail = max(0.0, 1.0 - f / uLength); tail *= tail;
        float w = 0.25 + 0.75 * tail, y = abs(vY) / w; float a = tail * (exp(-y * y * 5.0) * 0.55 + exp(-y * y * 60.0) * 0.8) * uPower;
        if (a < 0.003) discard; gl_FragColor = vec4(mix(vec3(1.0, 0.4, 0.06), vec3(1.0, 0.8, 0.45), tail) * a, 1.0); }`,
  })
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true), m); mesh.frustumCulled = false; mesh.renderOrder = 8
  return { mesh, u }
}

/** Vierzackige Glanzpunkte, einer je Münze, immer zur Kamera gedreht */
export function makeGlints() {
  const g = new THREE.BufferGeometry(), size = new THREE.BufferAttribute(new Float32Array(COINS), 1), pos = new THREE.BufferAttribute(new Float32Array(COINS * 3), 3)
  size.usage = pos.usage = THREE.DynamicDrawUsage
  g.setAttribute('position', pos); g.setAttribute('aSize', size)
  const u = { uScale: { value: 1 } }
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aSize; uniform float uScale; varying float vS; void main(){ vS = aSize; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vS; void main(){ if (vS <= 0.001) discard; vec2 p = abs(gl_PointCoord * 2.0 - 1.0); float r = length(p);
      float star = exp(-p.x * 26.0) * pow(max(0.0, 1.0 - p.y), 2.5) + exp(-p.y * 26.0) * pow(max(0.0, 1.0 - p.x), 2.5), a = star * 1.6 + exp(-r * r * 40.0) * 1.2;
      if (a < 0.004) discard; gl_FragColor = vec4(vec3(1.0, 0.82, 0.5) * a, 1.0); }`,
  })
  const mesh = new THREE.Points(g, m); mesh.frustumCulled = false; mesh.renderOrder = 22
  return { mesh, u, pos, size }
}
