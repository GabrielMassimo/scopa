import * as THREE from 'three'

/** Stellgrößen einer Karte für alle Effekte. Jede Karte hat ihre eigenen. */
export interface CardUniforms {
  /** Biegung: x,z = Richtung (Länge 1), y = Krümmung (1/Radius, + biegt die Enden nach oben) */
  uBend: { value: THREE.Vector3 }
  /** Verdrehung entlang der langen Achse, Bogenmaß je Einheit */
  uTwist: { value: number }
  /** Leuchten der Goldflächen (nur Ori), 0..4 */
  uGold: { value: number }
  /** Farbiger Schein am Rand, rgb * Stärke */
  uRim: { value: THREE.Color }
  /** 0..1: Karte wird zu flüssigem Gold */
  uMelt: { value: number }
  /** 0..1: Karte verbrennt zu Glut */
  uBurn: { value: number }
  uBurnColor: { value: THREE.Color }
  /** Helligkeit, 1 = normal (nicht spielbare Karten etwas dunkler) */
  uTone: { value: number }
  uTime: { value: number }
}
export const makeUniforms = (time: { value: number }): CardUniforms => ({
  uBend: { value: new THREE.Vector3(0, 0, 1) }, uTwist: { value: 0 }, uGold: { value: 0 }, uRim: { value: new THREE.Color(0, 0, 0) },
  uMelt: { value: 0 }, uBurn: { value: 0 }, uBurnColor: { value: new THREE.Color(1, 0.35, 0.05) }, uTone: { value: 1 }, uTime: time,
})

const BEND_PARS = `
uniform vec3 uBend; uniform float uTwist;
void bendCard(inout vec3 p, inout vec3 n) {
  if (abs(uTwist) > 1e-4) {
    float a = uTwist * p.z, c = cos(a), s = sin(a);
    p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y); n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y);
  }
  float k = uBend.y;
  if (abs(k) > 1e-4) {
    vec2 d = uBend.xz; float s = dot(p.xz, d), a = s * k, sa = sin(a), ca = cos(a);
    vec2 side = p.xz - d * s; float y = p.y;
    p.xz = side + d * (sa / k - y * sa); p.y = (1.0 - ca) / k + y * ca;
    float ns = dot(n.xz, d), ny = n.y; vec2 nside = n.xz - d * ns;
    n.xz = nside + d * (ns * ca - ny * sa); n.y = ns * sa + ny * ca;
  }
}`
const NOISE = `
float cHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cHash(i), cHash(i + vec2(1, 0)), f.x), mix(cHash(i + vec2(0, 1)), cHash(i + vec2(1, 1)), f.x), f.y); }
float cFbm(vec2 p){ return cNoise(p) * 0.55 + cNoise(p * 2.1 + 3.7) * 0.3 + cNoise(p * 4.3 + 9.1) * 0.15; }`

function patch(m: THREE.MeshStandardMaterial, u: CardUniforms, kind: 'face' | 'back' | 'edge', gold: boolean) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${BEND_PARS}\nvarying vec2 vCard;`)
      .replace('#include <beginnormal_vertex>', `vec3 bentP = position; vec3 objectNormal = vec3(normal); bendCard(bentP, objectNormal); vCard = uv;`)
      .replace('#include <begin_vertex>', `vec3 transformed = bentP;`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vCard; uniform float uGold, uMelt, uBurn, uTone, uTime; uniform vec3 uRim, uBurnColor; float cGold = 0.0, cHot = 0.0;\n${NOISE}`)
      // Etwas feinere Verkleinerungsstufe als üblich: Die feinen Drucklinien bleiben auf dem Handy scharf
      .replace('#include <map_fragment>', `${kind === 'edge' ? '' : 'diffuseColor *= texture2D(map, vMapUv, -0.7);'}
        ${kind === 'face' && gold ? `{ // Gelbe Druckfarbe der Ori wird zu Blattgold. Nur das warme Münzgold (make-cards.mjs, INK.gold), nicht Stoffgelb und Haut:
          // das Verhältnis der Farben entscheidet, damit es auch an weichen Kanten zu Schwarz stimmt.
          vec3 c = diffuseColor.rgb; float gr = c.g / max(c.r, 0.002), br = c.b / max(c.r, 0.002);
          cGold = smoothstep(0.012, 0.07, c.r) * smoothstep(0.2, 0.36, gr) * (1.0 - smoothstep(0.57, 0.67, gr)) * (1.0 - smoothstep(0.1, 0.2, br));
          // Blattgold: leicht wolkig, hell genug für die dunkle Umgebung des Cafés
          float leaf = 0.92 + 0.22 * cNoise(vCard * vec2(26.0, 42.0)) + 0.1 * cNoise(vCard * vec2(90.0, 146.0));
          diffuseColor.rgb = mix(c, c * vec3(1.62, 1.5, 1.9) * leaf, cGold); cGold *= 0.86;
        }` : ''}
        if (uBurn > 0.0) {
          float b = cFbm(vCard * vec2(5.0, 8.0) + 1.7) * 0.75 + 0.25 * length(vCard - 0.5);
          float e = b - uBurn * 1.12 + 0.02; if (e < 0.0) discard;
          cHot = 1.0 - smoothstep(0.0, 0.09, e); diffuseColor.rgb *= 1.0 - 0.9 * (1.0 - smoothstep(0.03, 0.2, e));
        }
        float cMelt = 0.0;
        if (uMelt > 0.0) {
          float f = cFbm(vCard * vec2(3.0, 4.5) + vec2(0.0, uTime * 0.35));
          cMelt = smoothstep(0.0, 0.28, uMelt * 1.3 - f);
          vec3 g = mix(vec3(0.78, 0.36, 0.05), vec3(1.0, 0.76, 0.28), cFbm(vCard * 4.0 - vec2(uTime * 0.25, uTime * 0.4)));
          diffuseColor.rgb = mix(diffuseColor.rgb, g, cMelt); cGold = max(cGold, cMelt);
        }
        diffuseColor.rgb *= uTone;`)
      // Papier unter der Lampe: Lichter weich auslaufen lassen, damit Weiß nicht glüht und Druckfarben nicht ausbleichen
      .replace('#include <opaque_fragment>', `if (uGold + uMelt + uBurn < 0.001) { float top = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
          if (top > 0.9) outgoingLight *= (0.9 + 0.16 * (1.0 - exp(-(top - 0.9) / 0.16))) / top; }
        #include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.5, cGold);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.45 * (1.0 - smoothstep(1.3, 2.2, uTone)), cGold);`) // stark aufgehellt (uTone) würde Metall die Farbe umkehren
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float fres = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.5);
        vec2 ed = min(vCard, 1.0 - vCard) * vec2(1.0, 1.62); float frame = 1.0 - smoothstep(0.0, 0.07, min(ed.x, ed.y));
        totalEmissiveRadiance += uRim * (frame * 1.4 + fres * 0.8 + 0.05);
        totalEmissiveRadiance += vec3(1.0, 0.62, 0.16) * cGold * uGold;
        totalEmissiveRadiance += vec3(1.0, 0.45, 0.08) * cMelt * uMelt * (0.35 + 1.1 * pow(cFbm(vCard * 5.0 + vec2(uTime * 0.6, -uTime * 0.3)), 2.0));
        totalEmissiveRadiance += uBurnColor * cHot * 6.0;`)
  }
  m.customProgramCacheKey = () => `karte-${kind}-${gold ? 1 : 0}`
}

export function makeCardMaterials(face: THREE.Texture, back: THREE.Texture, gold: boolean, u: CardUniforms) {
  const f = new THREE.MeshStandardMaterial({ map: face, roughness: 0.86, metalness: 0, envMapIntensity: 0.6 })
  const b = new THREE.MeshStandardMaterial({ map: back, roughness: 0.82, metalness: 0, envMapIntensity: 0.6 })
  const e = new THREE.MeshStandardMaterial({ color: 0xe9e0cf, roughness: 0.8 })
  patch(f, u, 'face', gold); patch(b, u, 'back', false); patch(e, u, 'edge', false)
  return [f, b, e] as const
}
/** Schatten müssen die Biegung mitmachen */
export function makeDepthMaterial(u: CardUniforms) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  d.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uBend: u.uBend, uTwist: u.uTwist })
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${BEND_PARS}`)
      .replace('#include <begin_vertex>', `vec3 transformed = position; vec3 dn = vec3(0.0, 1.0, 0.0); bendCard(transformed, dn);`)
  }
  d.customProgramCacheKey = () => 'karte-tiefe'
  return d
}
