import * as THREE from 'three'
import { BACK, G } from './dims.ts'
import { ADD_DEPTH, WINDOW, type Shared } from './shader.ts'

/** Lichthöfe und Dunst: ein Schwung weicher Scheiben, die Kegel der Barlampen und der Schein im Fenster */
export function createGlow(sh: Shared) {
  // x, y, z, Größe, Farbe, Stärke, Gruppe, Art (0 Hof, 1 Lichtkegel, 2 Dunst vor dem Fenster)
  const list: [number, number, number, number, number, string, number, number, number][] = [
    [-20.5, 21, BACK + 6, 9, 9, '#ff9d45', 0.24, G.wall, 0], [20.5, 21, BACK + 6, 9, 9, '#ff9d45', 0.24, G.wall, 0], [-44, 24, -52, 10, 10, '#ff9d45', 0.26, G.wall, 0],
    [17, 24.6, -53, 7, 7, '#ffa64d', 0.2, G.bar, 0], [33, 24.6, -53, 7, 7, '#ffa64d', 0.2, G.bar, 0],
    [17, 15.6, -54, 9.5, 10, '#ffb869', 0.085, G.bar, 1], [33, 15.6, -54, 9.5, 10, '#ffb869', 0.085, G.bar, 1],
    [-11.5, 4.4, -56, 8, 8, '#ff9a42', 0.24, G.candle, 0], [34.8, 22, BACK + 7, 17, 22, '#ff9234', 0.05, G.shelf, 0],
    [0, 13, BACK + 7, 24, 27, '#ffffff', 1, 5, 2], [0, 6, BACK + 26, 34, 24, '#ffffff', 0.5, 5, 2],
  ]
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2)
  g.index = q.index; g.setAttribute('position', q.attributes.position!); g.instanceCount = list.length
  const at = new Float32Array(list.length * 3), size = new Float32Array(list.length * 2), col = new Float32Array(list.length * 3), kind = new Float32Array(list.length * 2), c = new THREE.Color()
  list.forEach((l, i) => { at.set([l[0], l[1], l[2]], i * 3); size.set([l[3], l[4]], i * 2); c.set(l[5]).multiplyScalar(l[6]); col.set([c.r, c.g, c.b], i * 3); kind.set([l[7], l[8]], i * 2) })
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 3)); g.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 2)); g.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3)); g.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 2))
  const m = new THREE.ShaderMaterial({
    ...ADD_DEPTH, uniforms: { ...sh },
    vertexShader: `
      attribute vec3 aAt, aCol; attribute vec2 aSize, aKind; uniform float uGroup[5]; varying vec2 vQ; varying vec3 vC; varying float vK; varying vec3 vP;
      void main(){ vQ = position.xy; vK = aKind.y; vC = aCol * (aKind.x < 4.5 ? uGroup[int(aKind.x + 0.5)] : 1.0); vP = aAt + vec3(position.xy * aSize, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tNoise; uniform float uTime; uniform vec3 uMoon, uLava; varying vec2 vQ; varying vec3 vC; varying float vK; varying vec3 vP;
      ${WINDOW}
      void main(){
        float r = length(vQ), a; vec3 c = vC; float n = texture2D(tNoise, vP.xy * vec2(0.012, 0.018) + vec2(uTime * 0.006, -uTime * 0.013)).r;
        if (vK < 0.5) a = pow(max(0.0, 1.0 - r), 2.4) + 0.5 * pow(max(0.0, 1.0 - r), 9.0);
        else if (vK < 1.5) { float w = 0.34 + 0.6 * (0.5 - 0.5 * vQ.y); a = smoothstep(w, w * 0.35, abs(vQ.x)) * smoothstep(-1.0, -0.1, vQ.y) * smoothstep(1.0, 0.85, vQ.y) * (0.4 + 1.1 * n); }
        else { a = pow(max(0.0, 1.0 - r), 1.5) * (0.35 + 1.0 * n); c *= uMoon * 0.045 + uLava * 0.03; }
        if (a < 0.001) discard; gl_FragColor = vec4(c, a);
      }`,
  })
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 10; return mesh
}
