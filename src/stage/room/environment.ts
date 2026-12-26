import * as THREE from 'three'

/** Spiegelwelt für Messing, Marmor und Kartengold: die Lichter des Cafés, stark vereinfacht */
export function makeEnvironment(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene(), trash: { dispose(): void }[] = []
  const add = (g: THREE.BufferGeometry, color: [number, number, number], at: [number, number, number], look = false, side: THREE.Side = THREE.DoubleSide) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), side, toneMapped: false }), o = new THREE.Mesh(g, m)
    o.position.set(...at); if (look) o.lookAt(0, 0, 0); scene.add(o); trash.push(g, m); return o
  }
  // Raum: oben warmes Dunkel, unten fast schwarz
  const dome = new THREE.SphereGeometry(30, 24, 16), p = dome.attributes.position!, col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 30, up = Math.max(0, y), side = 1 - Math.abs(y); col.set([0.012 + 0.022 * side + 0.018 * up, 0.012 + 0.018 * side + 0.012 * up, 0.014 + 0.018 * side + 0.012 * up], i * 3) }
  dome.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const dm = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }); scene.add(new THREE.Mesh(dome, dm)); trash.push(dome, dm)
  // Messinglampe über dem Tisch: heller Kern, goldener Schirm
  const lamp: [number, number, number] = [-2, 6, -2]
  add(new THREE.CircleGeometry(1.25, 24), [19, 13, 7.2], lamp, true); add(new THREE.RingGeometry(1.25, 2.1, 28), [2.6, 1.5, 0.55], [-2.02, 6.06, -2.02], true)
  // Sprossenfenster mit Nachtblau
  for (let x = 0; x < 4; x++) for (let y = 0; y < 5; y++) add(new THREE.PlaneGeometry(1.35, 1.45), [0.34 + y * 0.05, 0.56 + y * 0.09, 1.05 + y * 0.16], [(x - 1.5) * 1.65, 0.6 + y * 1.75, -13])
  // Flaschenregal rechts, Wandkugeln, grüner Schirm, Tischlämpchen links
  const glass: [number, number, number][] = [[3.2, 1.5, 0.35], [0.5, 1.3, 0.45], [2.8, 0.7, 0.2], [3.6, 2.1, 0.7]]
  for (let i = 0; i < 12; i++) add(new THREE.PlaneGeometry(0.42, 1.5), glass[i % 4]!, [10.5, 1.4 + Math.floor(i / 6) * 2.3, -7 + (i % 6) * 0.95], true)
  for (const x of [-5.2, 5.2]) add(new THREE.SphereGeometry(0.42, 12, 8), [9, 5.6, 2.6], [x, 4.4, -11.5])
  add(new THREE.PlaneGeometry(2.6, 0.8), [0.12, 1.15, 0.55], [7, 7.5, 2], true); add(new THREE.PlaneGeometry(1.6, 0.5), [6, 3.9, 1.8], [7, 6.9, 2], true)
  add(new THREE.SphereGeometry(0.6, 12, 8), [6, 3.6, 1.5], [-10, 2.2, -4]); add(new THREE.PlaneGeometry(5, 2.2), [0.24, 0.15, 0.07], [-9, 3, 7], true)
  const pm = new THREE.PMREMGenerator(renderer), map = pm.fromScene(scene, 0.012, 0.1, 60)
  pm.dispose(); for (const t of trash) t.dispose()
  return map
}
