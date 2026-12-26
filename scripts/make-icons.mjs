// Rastert public/icon.svg zu den App-Zeichen in public/icons. node scripts/make-icons.mjs
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
const pub = join(dirname(fileURLToPath(import.meta.url)), '../public'), svg = readFileSync(join(pub, 'icon.svg'))
mkdirSync(join(pub, 'icons'), { recursive: true })
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  const info = await sharp(svg, { density: 144 }).resize(size, size, { kernel: 'lanczos3' }).flatten({ background: '#0c0c0e' }).png({ compressionLevel: 9 }).toFile(join(pub, `icons/${name}.png`))
  console.log(`${name}.png ${size} x ${size}, ${Math.round(info.size / 1024)} KB`)
}
