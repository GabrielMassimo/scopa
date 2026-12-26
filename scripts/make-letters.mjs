// Umrisse der Schilderschrift für plastische 3D-Lettern (three.js FontLoader-Format), nur die nötigen Zeichen.
// Schrift: Rakkas, Copyright 2016 Zeynep Akay, SIL Open Font License 1.1 (https://openfontlicense.org). Der Hinweis steht auch in der erzeugten Datei.
// node scripts/make-letters.mjs [rakkas-latin-400-normal.woff2]
import { readFileSync, writeFileSync } from 'node:fs'
import wawoff from 'wawoff2'
import * as ot from 'opentype.js'
const parse = ot.parse ?? ot.default.parse
const ttf = await wawoff.decompress(readFileSync(process.argv[2] ?? 'node_modules/@fontsource/rakkas/files/rakkas-latin-400-normal.woff2'))
const font = parse(ttf.buffer.slice(ttf.byteOffset, ttf.byteOffset + ttf.byteLength))
// Titel der Auszählung, Sieg und Niederlage, Ziffern
const words = ['Carte', 'Ori', 'Settebello', 'Primiera', 'Scope', 'Napola', 'Re Bello', 'Punti', 'Vittoria!', 'Peccato!', 'Pari!']
const keep = new Set([...words.join(''), ...'0123456789+-–'])
const k = 1000 / font.unitsPerEm, r = (v) => Math.round(v * k), glyphs = {}
for (const ch of keep) {
  const g = font.charToGlyph(ch); if (!g || g.index === 0) { console.warn('fehlt:', ch); continue }
  const o = []
  for (const c of g.path.commands) {
    if (c.type === 'M') o.push('m', r(c.x), r(c.y)); else if (c.type === 'L') o.push('l', r(c.x), r(c.y))
    else if (c.type === 'Q') o.push('q', r(c.x), r(c.y), r(c.x1), r(c.y1)); else if (c.type === 'C') o.push('b', r(c.x), r(c.y), r(c.x1), r(c.y1), r(c.x2), r(c.y2))
  }
  const b = g.getBoundingBox(); glyphs[ch] = { ha: r(g.advanceWidth), x_min: r(b.x1), x_max: r(b.x2), o: o.join(' ') }
}
// Unterschneidung der vorkommenden Paare
const kern = {}
for (const w of [...words, ...Array.from({ length: 100 }, (_, i) => String(i))]) for (let i = 1; i < w.length; i++) {
  const v = r(font.getKerningValue(font.charToGlyph(w[i - 1]), font.charToGlyph(w[i]))); if (v) kern[w[i - 1] + w[i]] = v
}
const box = font.charToGlyph('E').getBoundingBox(), cap = r(box.y2), digit = r(font.charToGlyph('1').getBoundingBox().y2)
writeFileSync('src/assets/rakkas.json', JSON.stringify({
  license: 'Rakkas, Copyright 2016 Zeynep Akay, SIL Open Font License 1.1', cap, digit, kern, glyphs, familyName: 'Rakkas', ascender: r(font.ascender), descender: r(font.descender), underlinePosition: -100, underlineThickness: 50,
  boundingBox: { xMin: 0, xMax: 1000, yMin: r(font.descender), yMax: r(font.ascender) }, resolution: 1000, original_font_information: { format: 0 },
}))
console.log('Zeichen:', Object.keys(glyphs).join(''), 'Versalhöhe', cap, 'Ziffern', digit, 'Paare', Object.keys(kern).length)
