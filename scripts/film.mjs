// Bildfolge einer Animation als Kontaktbogen, mit angehaltener Uhr Bild für Bild gerechnet.
// node scripts/film.mjs <szene> --port 5183 --von 0 --bis 4 --bilder 12 --format hoch|quer --nach bild.png [--spalten 6] [--breite 300] [--qualitaet high] [--mehr "a=1&b=2"] [--einzeln]
// Szenen: siehe lab/labor.ts. --bei 0.5,1.2,2 nimmt genau diese Zeitpunkte. --einzeln legt jedes Bild auch in voller Größe ab.
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
import { open } from './browser.mjs'
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1] }
const scene = process.argv[2], port = arg('port', '5183'), wide = arg('format', 'hoch') === 'quer'
const from = Number(arg('von', 0)), to = Number(arg('bis', 4)), n = Number(arg('bilder', 12))
const times = arg('bei') ? arg('bei').split(',').map(Number) : Array.from({ length: n }, (_, i) => from + ((to - from) * i) / Math.max(1, n - 1))
const out = resolve(arg('nach', `${tmpdir()}/film-${scene}.png`)), w = wide ? 1280 : 402, h = wide ? 760 : 874
const page = await open({ w, h, dpr: Number(arg('dpr', wide ? 1 : 1.5)), touch: !wide })
try {
  await page.goto(`http://localhost:${port}/lab/labor.html?szene=${scene}&q=${arg('qualitaet', 'high')}&${arg('mehr', '')}`)
  const t0 = Date.now()
  while (!(await page.eval('window.lab?.ready === true'))) { if (Date.now() - t0 > 40000) throw new Error('Labor nicht bereit: ' + page.errors.slice(0, 5).join('\n')); await page.wait(150) }
  await page.eval('window.lab.run()')
  const cellW = Number(arg('breite', wide ? 420 : 230)), cellH = Math.round((cellW * h) / w), shots = []
  let now = 0
  mkdirSync(dirname(out), { recursive: true })
  for (const t of times) {
    await page.eval(`window.lab.step(${Math.max(0, t - now)})`); now = t
    const file = process.argv.includes('--einzeln') ? out.replace(/\.png$/, `-${t.toFixed(2)}.png`) : `${out}.tmp.png`
    await page.shot(file)
    const label = Buffer.from(`<svg width="${cellW}" height="22"><rect width="62" height="22" fill="#000a"/><text x="6" y="16" font-family="Arial" font-size="14" fill="#fff">${t.toFixed(2)} s</text></svg>`)
    shots.push(await sharp(await sharp(file).toBuffer()).resize(cellW, cellH).composite([{ input: label, left: 0, top: 0 }]).png().toBuffer())
  }
  const cols = Math.min(shots.length, Number(arg('spalten', wide ? 3 : 6))), rows = Math.ceil(shots.length / cols)
  await sharp({ create: { width: cols * (cellW + 6), height: rows * (cellH + 6), channels: 3, background: '#222' } })
    .composite(shots.map((input, i) => ({ input, left: (i % cols) * (cellW + 6), top: Math.floor(i / cols) * (cellH + 6) }))).png().toFile(out)
  console.log(out)
  console.log('fertig nach Ablauf:', await page.eval('JSON.stringify(window.lab.state())'))
  if (page.errors.length) console.log('FEHLER:\n' + [...new Set(page.errors)].slice(0, 8).join('\n'))
} finally { await page.close(); try { (await import('node:fs')).rmSync(`${out}.tmp.png`, { force: true }) } catch {} }
