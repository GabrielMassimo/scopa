// Bild für die Vorschau, wenn jemand den Link verschickt: das Café mit der Kartenschachtel. Braucht den laufenden Entwicklungsserver.
// node scripts/make-preview.mjs [--port 5183]
import sharp from 'sharp'
import { readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { open } from './browser.mjs'
const i = process.argv.indexOf('--port'), port = i < 0 ? 5183 : process.argv[i + 1], raw = join(tmpdir(), 'scopa-vorschau.png')
const page = await open({ w: 1200, h: 630, dpr: 2, touch: false })
try {
  await page.goto(`http://localhost:${port}/`)
  for (let n = 0; n < 300 && !(await page.eval('!!window.spiel && !!document.querySelector(".schachtel")')); n++) await page.wait(100)
  // Nur die Schachtel, groß und in der Mitte
  await page.eval(`document.head.append(Object.assign(document.createElement('style'), { textContent: '.auslage { display: block !important; } .auslage > :not(.schachtel) { display: none !important; } .schachtel { --p: 2.05px !important; position: absolute !important; left: 50%; bottom: 34px; margin: 0 !important; translate: -50% 0; }' })); return 1`)
  await page.wait(1500); await page.shot(raw)
  const { size } = await sharp(readFileSync(raw)).resize(1200, 630).jpeg({ quality: 84, mozjpeg: true }).toFile('public/vorschau.jpg')
  console.log(`public/vorschau.jpg, ${Math.round(size / 1024)} KB`)
} finally { await page.close(); rmSync(raw, { force: true }) }
