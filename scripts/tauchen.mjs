// Sucht in einer Szene des Labors, was sichtbar durch etwas anderes hindurchgeht: Dinge unter der Tischplatte und Karten, die einander schneiden.
// node scripts/tauchen.mjs <szene> [--port 5183] [--ab 0] [--bis 8] [--format hoch|quer] [--mehr "ort=porto"] [--tief 0.04] [--karten]
// Ausgabe je Ding: von wann bis wann, wie tief (Tischeinheiten, eine Karte ist 1 breit) und wie viel davon verschluckt ist.
import { open } from './browser.mjs'
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1] }
const scene = process.argv[2], wide = arg('format', 'hoch') === 'quer', from = Number(arg('ab', 0)), to = Number(arg('bis', 8)), deep = Number(arg('tief', 0.04)), pairs = process.argv.includes('--karten')
const page = await open({ w: wide ? 1280 : 402, h: wide ? 760 : 874, dpr: 0.5, touch: !wide })
/** Läuft in der Seite: misst nach jedem Schritt alle sichtbaren Netze */
const probe = (deep, pairs) => {
  const { fx } = window.lab, { scene, rig } = fx.stage, found = new Map(), TABLE = fx.world.group, R = 46
  const mul = (e, x, y, z) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14], e[3] * x + e[7] * y + e[11] * z + e[15]]
  const label = (m) => { const mat = m.material, key = (o) => { for (const [n, l] of Object.entries(window.lab.names ?? {})) if (l === o) return n; return '' }; return key(mat) || mat.name || `${m.geometry.type.replace('Geometry', '')}/${mat.type.replace('Material', '')}${mat.uniforms?.uLight ? '#' + mat.uniforms.uLight?.value?.getHexString?.() : ''}` }
  const note = (name, t, depth, share) => { const o = found.get(name) ?? { von: t, bis: t, tief: 0, anteil: 0, bilder: 0 }; o.bis = t; o.bilder++; if (depth > o.tief) { o.tief = depth; o.bei = t }; o.anteil = Math.max(o.anteil, share); found.set(name, o) }
  const samples = new WeakMap()
  const points = (g) => { let s = samples.get(g); if (!s) { const p = g.getAttribute('position'), n = Math.min(p.count, 420); s = []; for (let k = 0; k < n; k++) { const i = n === p.count ? k : Math.floor(((k * 0.6180339887) % 1) * p.count); s.push(p.getX(i), p.getY(i), p.getZ(i)) } samples.set(g, s) } return s }
  const look = (m, world, name, t) => {
    const s = points(m.geometry), cam = rig.camera.position, view = rig.camera.matrixWorldInverse.elements, pro = rig.camera.projectionMatrix.elements; let min = 0, under = 0, seen = 0
    for (let i = 0; i < s.length; i += 3) {
      const [x, y, z] = mul(world, s[i], s[i + 1], s[i + 2]), v = mul(view, x, y, z), c = mul(pro, v[0], v[1], v[2])
      if (c[3] <= 0 || Math.abs(c[0]) > c[3] || Math.abs(c[1]) > c[3]) continue
      seen++; if (y >= -0.004 || y < -9) continue
      // Wo der Blick die Platte trifft: Nur dort, wo Tisch ist, wird etwas verschluckt
      const k = cam.y / (cam.y - y), hz = cam.z + (z - cam.z) * k
      if (window.lab.edge !== undefined && hz < window.lab.edge) continue
      under++; min = Math.min(min, y)
    }
    if (-min > deep && seen) note(name, t, -min, under / seen)
  }
  const cards = fx.cards.map((c) => ({ c, name: `Karte ${c.id}` }))
  window.lab.tauchen = (t) => {
    scene.updateMatrixWorld(true)
    const own = new Set(cards.map(({ c }) => c.root))
    const walk = (o) => {
      if (!o.visible || o === TABLE || o === rig.camera || own.has(o)) return
      if (o.isMesh && o.material.depthTest !== false && o.material.colorWrite !== false && o.material.visible !== false && o.geometry.getAttribute('position')) {
        const e = o.matrixWorld.elements
        if (o.isInstancedMesh) { const a = o.instanceMatrix.array; for (let i = 0; i < Math.min(o.count, 60); i++) { const w = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let v = 0; for (let k = 0; k < 4; k++) v += e[k * 4 + r] * a[i * 16 + c * 4 + k]; w[c * 4 + r] = v } look(o, w, `${label(o)}[${o.count > 12 ? '*' : i}]`, t) } } else look(o, e, label(o), t)
      }
      for (const k of o.children) walk(k)
    }
    walk(scene)
    const quads = []
    for (const { c, name } of cards) {
      if (c.root.position.y < -9 || !c.root.visible) continue
      const e = c.mesh.matrixWorld.elements, q = [[-0.5, -0.81], [0.5, -0.81], [0.5, 0.81], [-0.5, 0.81]].map(([x, z]) => mul(e, x, 0, z))
      const low = Math.min(...q.map((p) => p[1])); if (-low > deep && low > -9) { const view = rig.camera.matrixWorldInverse.elements, pro = rig.camera.projectionMatrix.elements, on = q.some((p) => { const v = mul(view, p[0], p[1], p[2]), s = mul(pro, v[0], v[1], v[2]); return Math.abs(s[0]) < s[3] && Math.abs(s[1]) < s[3] }); if (on) note(name, t, -low, q.filter((p) => p[1] < 0).length / 4) }
      quads.push({ name, q, n: [e[4], e[5], e[6]], inv: c.mesh.matrixWorld.clone().invert().elements, scale: c.root.scale.x })
    }
    if (!pairs) return
    const cut = (a, b) => { // Kanten von a durch die Fläche von b
      let worst = 0
      for (let i = 0; i < 4; i++) { const p = mul(b.inv, ...a.q[i].slice(0, 3)), r = mul(b.inv, ...a.q[(i + 1) % 4].slice(0, 3)); if (p[1] * r[1] >= 0) continue; const k = p[1] / (p[1] - r[1]), x = p[0] + (r[0] - p[0]) * k, z = p[2] + (r[2] - p[2]) * k; if (Math.abs(x) < 0.47 && Math.abs(z) < 0.78) worst = Math.max(worst, Math.min(Math.abs(p[1]), Math.abs(r[1])) * b.scale) }
      return worst
    }
    for (let i = 0; i < quads.length; i++) for (let j = i + 1; j < quads.length; j++) { const a = quads[i], b = quads[j], d = Math.max(cut(a, b), cut(b, a)); if (d > deep) note(`${a.name} × ${b.name}`, t, d, 1) }
  }
  window.lab.found = () => [...found].map(([name, o]) => ({ name, ...o }))
}
try {
  await page.goto(`http://localhost:${arg('port', '5183')}/lab/labor.html?szene=${scene}&q=low&${arg('mehr', '')}`)
  const t0 = Date.now()
  while (!(await page.eval('window.lab?.ready === true'))) { if (Date.now() - t0 > 40000) throw new Error('Labor nicht bereit: ' + page.errors.slice(0, 5).join('\n')); await page.wait(150) }
  await page.eval(`(${probe})(${deep}, ${pairs})`)
  await page.eval(`window.lab.edge = (await import('/src/stage/camera.ts')).framing(innerWidth / innerHeight).edgeZ; window.lab.run()`)
  // Jedes zweite Bild reicht, so dauert eine Szene nur Sekunden
  const list = JSON.parse(await page.eval(`return (async () => { for (let t = 0; t < ${to}; t += 1 / 30) { await window.lab.step(1 / 30); if (t >= ${from}) window.lab.tauchen(t); if (window.lab.state().fertigBei !== null && t > window.lab.state().fertigBei + 0.5) break } return JSON.stringify(window.lab.found()) })()`))
  const r = (x) => x.toFixed(2)
  console.log(`== ${scene} ${wide ? 'quer' : 'hoch'} ${arg('mehr', '')}  ${await page.eval('window.lab.state().fertigBei === null ? "läuft noch" : "fertig bei " + window.lab.state().fertigBei.toFixed(2)')}`)
  for (const o of list.sort((a, b) => b.tief - a.tief).slice(0, Number(arg('zeilen', 25)))) console.log(`  ${o.name.padEnd(44)} ${r(o.von)}–${r(o.bis)} s  tief ${r(o.tief)} bei ${r(o.bei)}  verschluckt ${Math.round(o.anteil * 100)} %  (${o.bilder} Bilder)`)
  if (!list.length) console.log('  nichts')
  if (page.errors.length) console.log('FEHLER:\n' + [...new Set(page.errors)].slice(0, 5).join('\n'))
} finally { await page.close() }
