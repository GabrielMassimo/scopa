import * as THREE from 'three'

/** Spiegelwelt am Hafen: tiefblauer Himmel, warmer Streifen am Horizont, eine Laterne links, die Lichter der Stadt */
export function makeHarbourLight(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene(), trash: { dispose(): void }[] = []
  const add = (g: THREE.BufferGeometry, color: [number, number, number], at: [number, number, number], look = false) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), side: THREE.DoubleSide, toneMapped: false }), o = new THREE.Mesh(g, m)
    o.position.set(...at); if (look) o.lookAt(0, 0, 0); scene.add(o); trash.push(g, m)
  }
  const dome = new THREE.SphereGeometry(30, 24, 24), p = dome.attributes.position!, col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 30, up = Math.max(0, y), low = Math.exp(-((y - 0.05) ** 2) / 0.012) * Math.max(0, 0.3 - p.getZ(i) / 30)
    col.set([0.012 + 0.010 * up + 0.26 * low, 0.016 + 0.022 * up + 0.12 * low, 0.026 + 0.055 * up + 0.07 * low], i * 3)
  }
  dome.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const dm = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }); scene.add(new THREE.Mesh(dome, dm)); trash.push(dome, dm)
  // Dieselbe Lampe wie im Café, damit Karten und Münzen gleich hell bleiben
  add(new THREE.CircleGeometry(1.25, 24), [19, 13.4, 7.8], [-2, 6, -2], true); add(new THREE.RingGeometry(1.25, 2.0, 28), [2.2, 1.4, 0.6], [-2.02, 6.06, -2.02], true)
  add(new THREE.SphereGeometry(0.42, 12, 8), [9, 5.6, 2.6], [-5.2, 4.4, -11.5]); add(new THREE.SphereGeometry(0.3, 12, 8), [7, 5.6, 3.2], [6.5, 3.2, -12])
  for (let i = 0; i < 9; i++) add(new THREE.PlaneGeometry(0.28, 0.4), [3.4, 2.1, 0.8], [-11 + i * 1.1, 1.2 + (i % 3) * 0.6, -11 + (i % 2)], true)
  add(new THREE.PlaneGeometry(9, 5), [0.30, 0.46, 0.82], [4, 7, -13])
  const pm = new THREE.PMREMGenerator(renderer), map = pm.fromScene(scene, 0.012, 0.1, 60)
  pm.dispose(); for (const t of trash) t.dispose()
  return map
}
