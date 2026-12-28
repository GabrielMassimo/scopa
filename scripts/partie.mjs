// Spielt mit echten Klicks im unsichtbaren Browser und prüft dabei, dass Bild und Spielstand zusammenpassen.
// node scripts/partie.mjs [--port 5183] [--format hoch|quer] [--sekunden 50] [--tempo 14] [--nach ordner] [--ort porto]
import { open } from './browser.mjs'
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1] }
const wide = arg('format', 'hoch') === 'quer', limit = Number(arg('sekunden', 50)) * 1000, speed = Number(arg('tempo', 14)), out = arg('nach')
const page = await open({ w: wide ? 1280 : 402, h: wide ? 760 : 874, dpr: 1, touch: false })
const click = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }) }
const seen = { zuege: 0, haende: 0, partien: 0, optionen: 0 }
try {
  await page.goto(`http://localhost:${arg('port', '5183')}/`)
  if (arg('ort')) { await page.eval(`(localStorage.setItem('scopa-einstellungen', JSON.stringify({ place: '${arg('ort')}' })), 1)`); await page.goto(`http://localhost:${arg('port', '5183')}/`) }
  const t0 = Date.now()
  while (!(await page.eval('!!window.spiel'))) { if (Date.now() - t0 > 30000) throw new Error('Spiel startet nicht: ' + page.errors.join('\n')); await page.wait(150) }
  await page.eval(`return import('/src/game/rules.ts').then((m) => { window.regeln = m; return 1 })`)
  await page.eval(`window.spiel.fx.clock.speed = ${speed}`)
  let last = '', lastChange = Date.now()
  while (Date.now() - t0 < limit && seen.partien < 1) {
    const s = await page.eval(`return (() => { const g = window.spiel, i = g.input, d = g.dir, st = i.state;
      const b = [...document.querySelectorAll('button')].filter((e) => e.getClientRects().length && !e.closest('[inert],[aria-hidden=true],[data-ab],dialog:not([open])')).map((e) => e.textContent.trim() || e.getAttribute('aria-label') || '');
      if (!st) return { warten: true, b, key: JSON.stringify([d.table, d.hands, b]) };
      const same = JSON.stringify(st.table) === JSON.stringify(d.table) && JSON.stringify(st.hands) === JSON.stringify(d.hands) && JSON.stringify(st.piles.map((p) => p.length)) === JSON.stringify(d.piles.map((p) => p.length)) && st.deck.length === d.deck.length;
      const L = g.fx.layout, off = d.table.map((id, k) => d.card(id).root.position.distanceTo(L.table(d.table)[k].pos)).filter((x) => x > 0.35).length;
      // Karten mit mehreren Möglichkeiten gezielt spielen, sie sind selten
      const wahl = window.regeln ? d.hands[0].find((id) => window.regeln.takeOptions(st.table, id, st.rules).filter((o) => o.length).length > 1) : undefined;
      const c = d.card(wahl ?? d.hands[0][Math.floor(Math.random() * d.hands[0].length)]).root.position.clone().project(g.fx.stage.rig.camera), r = g.fx.stage.renderer.domElement.getBoundingClientRect();
      return { b, same, off, sel: i.sel, opts: i.opts.length, x: r.left + (c.x * .5 + .5) * r.width, y: r.top + (.5 - c.y * .5) * r.height, key: JSON.stringify([d.table, d.hands, i.sel]) } })()`)
    if (s.key !== last) { last = s.key; lastChange = Date.now() } else if (Date.now() - lastChange > 9000) throw new Error('Hängt: ' + JSON.stringify(s))
    if (!s.warten) {
      if (!s.same) throw new Error('Bild und Spielstand passen nicht zusammen: ' + s.key)
      if (s.sel === null) { await click(s.x, s.y); await page.wait(30) }
      if (await page.eval('window.spiel.input.sel !== null')) { if (await page.eval('window.spiel.input.opts.length > 1')) { if (out && !seen.optionen) { await page.wait(400); await page.shot(`${out}/wahl.png`) } seen.optionen++; const vor = await page.eval('window.spiel.input.opt'); await page.eval(`document.querySelector('.moeglich[aria-pressed=false]')?.click()`); if ((await page.eval('window.spiel.input.opt')) !== vor) seen.gewechselt = (seen.gewechselt ?? 0) + 1 }
        await page.eval('window.spiel.input.play()'); seen.zuege++ }
    } else {
      const go = s.b.find((t) => /^(Noch eine Partie|Neue Partie|Weiter|Spielen|Neu)/i.test(t))
      if (go) { if (/^Weiter\b/i.test(go)) seen.haende++; if (s.b.some((t) => /^(Menü|Zum Menü|Hauptmenü)/i.test(t)) && s.b.some((t) => /Noch eine Partie/i.test(t)) && seen.zuege) { seen.partien++; if (out) await page.shot(`${out}/ende.png`); break }
        if (out && seen.haende < 2) await page.shot(`${out}/knopf-${seen.haende}.png`)
        await page.click(`text=${go}`) }
    }
    await page.wait(25)
  }
  console.log(JSON.stringify(seen), 'Speicher:', await page.eval('JSON.stringify({ t: spiel.fx.stage.renderer.info.memory, kinder: spiel.fx.stage.scene.children.length, offen: spiel.fx.clock.pending })'))
  console.log(page.errors.length ? 'FEHLER:\n' + [...new Set(page.errors)].slice(0, 8).join('\n') : 'keine Fehler in der Konsole')
} catch (e) { console.log(JSON.stringify(seen)); console.log('ABBRUCH', e.message, '\n', [...new Set(page.errors)].slice(0, 6).join('\n')); process.exitCode = 1; if (out) await page.shot(`${out}/abbruch.png`) } finally { await page.close() }
