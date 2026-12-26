import * as THREE from 'three'

/**
 * Spiegelwelt für Metall, die einen Verlust der Grafik übersteht: Handys werfen sie im Hintergrund gern weg.
 * Danach wird sie neu berechnet und in dieselbe Textur kopiert, damit alle Materialien sie weiter benutzen können.
 */
export function keepEnv(renderer: THREE.WebGLRenderer, make: () => THREE.WebGLRenderTarget): THREE.Texture {
  const rt = make()
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    const fresh = make()
    renderer.initRenderTarget(rt); renderer.copyTextureToTexture(fresh.texture, rt.texture); fresh.dispose()
  })
  return rt.texture
}
