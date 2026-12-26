import * as THREE from 'three'
import { CARD_H, CARD_T, CARD_W } from '../../cards/geometry.ts'
import { COIN_R, COINS, SPOTS } from './places.ts'

const flat = (w: number, h: number, sx: number, sy: number) => new THREE.PlaneGeometry(w, h, sx, sy).rotateX(-Math.PI / 2)

/** Haut dicht über dem Kartenbild: gedruckte Münzen ohne Lampenglanz, die Löcher, aus denen die echten kommen, und das flüssige Gold, das daraus quillt und erstarrt. */
export function makeSkin() {
  const u = {
    uMap: { value: null as THREE.Texture | null }, uBend: { value: new THREE.Vector3(0, 0, 1) }, uTime: { value: 0 },
    uSpot: { value: SPOTS }, uR: { value: COIN_R }, uHole: { value: new Array<number>(COINS).fill(0) },
    /** 0..1: Münzen als matte Druckfarbe, sonst brennt ihr Metall im Lampenkegel aus */ uPrint: { value: 0 }, /** Licht auf dem Papier */ uLight: { value: 1 },
    /** 0..1: Gold läuft über die Karte */ uLiquid: { value: 0 },
    /** 0..1: erstarrt zur geprägten Platte */ uCast: { value: 0 },
    /** Wo der Lichtstreif über das Metall läuft */ uSheen: { value: -1 },
  }
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `uniform vec3 uBend; varying vec2 vUv;
      void main(){ vUv = uv; vec3 p = position; float k = uBend.y;
        if (abs(k) > 1e-4) { vec2 d = uBend.xz; float s = dot(p.xz, d), a = s * k; vec2 side = p.xz - d * s; float y = p.y; p.xz = side + d * (sin(a) / k - y * sin(a)); p.y = (1.0 - cos(a)) / k + y * cos(a); }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uTime, uR, uPrint, uLight, uLiquid, uCast, uSheen; uniform vec2 uSpot[${COINS}]; uniform float uHole[${COINS}]; varying vec2 vUv;
      // Nur ganze Zahlen, sonst rundet die Grafikeinheit an Zellgrenzen verschieden und es entstehen Nähte
      float hash(vec2 p){ float a = mod(p.x * 127.0 + p.y * 311.0, 289.0); a = mod((a * 34.0 + 1.0) * a, 289.0); a = mod((a * 34.0 + 1.0) * a, 289.0); return a / 289.0; }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      // Oberfläche des flüssigen Goldes, in sich verzogen, damit sie zäh fließt
      float melt(vec2 p){ p += vec2(0.0, uTime * 0.75); p += 0.85 * vec2(noise(p * 1.2 + uTime * 0.7), noise(p * 1.1 - uTime * 0.5 + 4.0)); return noise(p) * 0.7 + noise(p * 2.1 + 7.0) * 0.3; }
      float ink(vec2 uv){ return dot(texture2D(uMap, uv).rgb, vec3(0.3, 0.5, 0.2)); }
      void main(){
        vec2 card = vec2(${CARD_W.toFixed(2)}, ${CARD_H.toFixed(2)}), e = abs(vUv - 0.5) * card - card * 0.5 + 0.075;
        float edge = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.075, px = fwidth(vUv.x) + 1e-4;
        float mask = 1.0 - smoothstep(-0.012, 0.0, edge); if (mask <= 0.0) discard;
        vec3 c = texture2D(uMap, vUv, -0.7).rgb; float gr = c.g / max(c.r, 0.002), br = c.b / max(c.r, 0.002);
        float cover = uPrint * smoothstep(0.012, 0.07, c.r) * smoothstep(0.2, 0.36, gr) * (1.0 - smoothstep(0.57, 0.67, gr)) * (1.0 - smoothstep(0.1, 0.2, br));
        c *= vec3(1.25, 1.12, 1.0) * uLight;
        for (int i = 0; i < ${COINS}; i++) {
          vec2 q = (vUv - uSpot[i]) * card / uR; float r = length(q), h = uHole[i]; if (r > 1.1 || h <= 0.0) continue;
          // Ausgestanztes Loch: dunkler Grund, harter Schatten der oberen Kante, Rand in Tusche
          float in1 = 1.0 - smoothstep(1.0 - px / uR, 1.0 + px / uR, r) , shade = smoothstep(0.86, 0.9, length(q + vec2(-0.05, 0.17)));
          vec3 pit = mix(vec3(0.115, 0.036, 0.012), vec3(0.018, 0.006, 0.003), max(shade, smoothstep(0.9, 0.94, r)));
          float k = in1 * h; c = mix(c, pit, k / max(k + cover * (1.0 - k), 1e-4)); cover = k + cover * (1.0 - k);
        }
        if (uLiquid > 0.01) {
          // Es quillt aus den Löchern und frisst sich über die Karte
          float far = 9.0; for (int i = 0; i < ${COINS}; i++) far = min(far, length((vUv - uSpot[i]) * card));
          float front = uLiquid * 1.18 - 0.62 * clamp(far / 0.42, 0.0, 1.0) - 0.42 * noise(vUv * card * 5.0), wet = smoothstep(0.0, 0.02, front);
          if (wet > 0.0) {
            vec2 w = vUv * card * 2.1; float h = melt(w), hx = melt(w + vec2(0.06, 0.0)), hy = melt(w + vec2(0.0, 0.06));
            float soft = 1.0 - uCast, lip = (1.0 - smoothstep(0.02, 0.16, front)) * 0.6; vec3 n = vec3((h - hx) * 13.0 * soft, (h - hy) * 13.0 * soft, 1.0);
            float print = 1.0;
            if (uCast > 0.0) {
              // Erstarrt: das Kartenbild steht als Prägung im Blech, dazu ein erhabener Rand
              vec2 t = vec2(0.006, 0.006 / 1.62); float a = ink(vUv); n.xy += uCast * 1.5 * vec2(ink(vUv - vec2(t.x, 0.0)) - ink(vUv + vec2(t.x, 0.0)), ink(vUv - vec2(0.0, t.y)) - ink(vUv + vec2(0.0, t.y)));
              float rim = smoothstep(0.052, 0.044, -edge) , groove = smoothstep(0.062, 0.056, -edge) - rim; print = mix(1.0, mix(0.34, 1.0, smoothstep(0.05, 0.5, a)) * (1.0 - 0.6 * groove), uCast);
              // Blech spiegelt den Raum in schrägen Bändern
              float d = dot(vUv - 0.5, vec2(0.62, 1.0)) * 1.5; n.y += uCast * (0.42 * sin(d * 5.2 + 0.7) + 0.22 * sin(d * 13.0 + 2.0));
            }
            n = normalize(n);
            // Gemalte Spiegelung wie poliertes Metall: dunkler Horizont, warmer Himmel, helles Lampenband
            float l = clamp(0.5 + n.y * 0.55 - n.x * 0.32 + lip * 0.3, 0.0, 1.0);
            vec3 g = mix(vec3(0.13, 0.042, 0.007), vec3(0.56, 0.225, 0.026), smoothstep(0.17, 0.25, l));
            g = mix(g, vec3(0.3, 0.115, 0.014), smoothstep(0.41, 0.45, l) * (1.0 - smoothstep(0.48, 0.52, l)) * soft);
            g = mix(g, vec3(0.93, 0.56, 0.12), smoothstep(0.55, 0.64, l)); g = mix(g, vec3(1.0, 0.86, 0.55), smoothstep(0.80, 0.86, l));
            // Harter Lichtstreif über dem Blech
            float s = dot(vUv * card, normalize(vec2(0.55, 1.0))) / 1.8 - uSheen; g = mix(g, vec3(1.0, 0.83, 0.45), uCast * (smoothstep(0.075, 0.068, abs(s)) + smoothstep(0.016, 0.01, abs(s + 0.13))) * 0.85 * print * print);
            g = mix(g * print, vec3(0.05, 0.017, 0.006), smoothstep(-0.02 - px, -0.02 + px, edge) * uCast);
            c = mix(c, g, wet / max(wet + cover * (1.0 - wet), 1e-4)); cover = mix(cover, 1.0, wet);
          }
        }
        cover *= mask; gl_FragColor = vec4(c * cover, cover);
      }`,
  })
  // Abstand steckt in den Ecken, damit die Biegung ihn mitnimmt
  const mesh = new THREE.Mesh(flat(CARD_W, CARD_H, 6, 14).translate(0, CARD_T / 2 + 0.003, 0), m); mesh.renderOrder = 5
  return { mesh, u }
}
