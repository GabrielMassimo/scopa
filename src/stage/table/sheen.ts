import type * as THREE from 'three'

/** Deckelt den Glanz eines Materials, damit Porzellan, Silber und Messing glitzern, aber nicht als Blendfleck ins Glühen laufen */
export function capSheen<M extends THREE.MeshStandardMaterial>(m: M, max: number): M {
  const v = max.toFixed(2)
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ float top = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); if (top > ${v} * 0.6) outgoingLight *= (${v} * 0.6 + ${v} * 0.4 * (1.0 - exp(-(top - ${v} * 0.6) / (${v} * 0.4)))) / top; }
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => `glanz-${v}`
  return m
}
