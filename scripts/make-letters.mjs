// Umrisse der Titelschrift für plastische 3D-Buchstaben (three.js FontLoader-Format), nur die nötigen Zeichen.
import { readFileSync, writeFileSync } from 'node:fs'
import wawoff from 'wawoff2'
import * as ot from 'opentype.js'
const parse = ot.parse ?? ot.default.parse
const ttf = await wawoff.decompress(readFileSync('node_modules/@fontsource/bodoni-moda/files/bodoni-moda-latin-900-normal.woff2'))
const font = parse(ttf.buffer.slice(ttf.byteOffset, ttf.byteOffset + ttf.byteLength))
const keep = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÀÈÉÌÒÙabcdefghijklmnopqrstuvwxyz0123456789+-=:!?.,’ '
const k = 1000 / font.unitsPerEm, r = (v) => Math.round(v * k), glyphs = {}
for (const ch of keep) {
  const g = font.charToGlyph(ch); if (!g || g.index === 0) continue
  const o = []
  for (const c of g.path.commands) {
    if (c.type === 'M') o.push('m', r(c.x), r(c.y)); else if (c.type === 'L') o.push('l', r(c.x), r(c.y))
    else if (c.type === 'Q') o.push('q', r(c.x), r(c.y), r(c.x1), r(c.y1)); else if (c.type === 'C') o.push('b', r(c.x), r(c.y), r(c.x1), r(c.y1), r(c.x2), r(c.y2))
  }
  const b = g.getBoundingBox(); glyphs[ch] = { ha: r(g.advanceWidth), x_min: r(b.x1), x_max: r(b.x2), o: o.join(' ') }
}
writeFileSync('src/assets/bodoni-900.json', JSON.stringify({ glyphs, familyName: 'Bodoni Moda', ascender: r(font.ascender), descender: r(font.descender), underlinePosition: -100, underlineThickness: 50, boundingBox: { xMin: 0, xMax: 1000, yMin: r(font.descender), yMax: r(font.ascender) }, resolution: 1000, original_font_information: { format: 0 } }))
console.log('Zeichen:', Object.keys(glyphs).join(''), 'S beginnt mit', glyphs.S.o.slice(0, 60))
