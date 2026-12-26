// Kleiner Kartensatz fürs Handy: src/assets/cards/klein/klein-<karte>.webp in 448 x 726.
// Spart dem Handy Ladezeit und rund die Hälfte des Grafikspeichers. Nach make-cards.mjs einmal laufen lassen.
// node scripts/small-cards.mjs
import { mkdirSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const dir = join(dirname(fileURLToPath(import.meta.url)), '../src/assets/cards'), out = join(dir, 'klein')
mkdirSync(out, { recursive: true })
const names = readdirSync(dir).filter((f) => f.endsWith('.webp'))
await Promise.all(names.map((f) => sharp(join(dir, f)).resize(448, 726, { kernel: 'lanczos3', fit: 'fill' }).webp({ quality: f === 'back.webp' ? 74 : 86, smartSubsample: true, effort: 6 }).toFile(join(out, `klein-${f}`))))
const sum = (d, list) => (list.reduce((a, f) => a + statSync(join(d, f)).size, 0) / 1e6).toFixed(2)
console.log(names.length, 'Karten:', sum(dir, names), 'MB auf', sum(out, names.map((f) => `klein-${f}`)), 'MB')
