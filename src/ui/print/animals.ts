// Wappentiere der Gegner als Linolschnitt und der Schriftzug: eine dunkle Platte, eine rote Platte, Weiß ist Papier.
import wordmarkFile from '../../assets/salon/scopa.svg?raw'
import { INK, type Ink } from './tools.ts'

interface AnimalInks { body?: Ink; paper?: Ink }
/** Der Elefant von Catania, trägt den Obelisken und vergisst nichts */
export const elephant = (o: AnimalInks & { cloth?: Ink } = {}) => { const c = INK[o.body ?? 'tusche'], W = INK[o.paper ?? 'papier'], cloth = INK[o.cloth ?? 'rot']; return `<svg viewBox="-4 -22 184 170" aria-hidden="true">
<g fill="${c}"><path d="M111 36 116-8l6.5-9 6.8 8.6L136 36z"/>
<path d="M60 37c-17 0-29 14-30 32-.8 21-3 33-13.5 35-5.5 1-8.5-3-6.5-8.5C2 98-.5 111 8 116.5c16 8.5 34-3 37.5-23.5l6.5 2c4 8 9 10.5 14 9.5l-2.5 36 25.5.5 2-22.5c12 3.5 26 3.5 37 .5l1.5 22 25.5.3 1.2-32c7.5-12 9.8-28 3.8-43-7-19-29-30-53-30.3-13 0-22 3-28.5 6-4-3.5-11-5-18.5-5z"/>
<path d="M158 62c11 7 16 20 13 36l5 11.5-12-1.2 2.3-9.8c2-13-2-23-11-30z"/></g>
<g fill="none" stroke="${W}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path d="M77 45c17-6 34 5 33.5 26-.5 18-13 30-25.5 25-7-13-9.5-30-8-51z"/><path d="M89 60c7 6 8 15 3 25" stroke-width="2.2"/><path d="M121 10l4 .2M119.8 21l7.2.3" stroke-width="2"/></g>
<path d="M47 91c-4 9-11 14-19 15 8 4.5 20 1 25.5-10.5z" fill="${W}"/>
<path d="M50.5 60.5l8-1.5-2 6.5-5 .8z" fill="${W}"/>
<path d="M67 140c1.5-5 6-5 7 0zM77 140c1.5-5 6-5 7 0zM134 140.3c1.5-5 6-5 7 0zM145 140.5c1.5-5 6-5 7 0z" fill="${W}"/>
<path transform="translate(2.4 1.4)" d="M108 34c12-2.5 24-2 33 3l3.5 35-7-5-5.5 7-6.5-6.5-6 6.5-6.5-7-6 5.5z" fill="${cloth}" stroke="${W}" stroke-width="2.2"/>
</svg>` }
/** Die Eule, der nichts entgeht */
export const owl = (o: AnimalInks & { eyes?: Ink } = {}) => { const c = INK[o.body ?? 'petrol'], W = INK[o.paper ?? 'papier']; return `<svg viewBox="0 -2 100 142" aria-hidden="true">
<path fill="${c}" d="M19 31C16 17 13 9 10 1.5 23 9 36 12.5 50.5 12.5S77 9 90.5 2C87 9.5 84 17 81 31c10.5 21 10.5 55-4.5 75-7 10-16.5 14.5-26 14.5S31 116 24 106C8.5 86 8.5 52 19 31z"/>
<path fill="${c}" d="M1 119.5c18-3 32 1 49 0s32-4 49-1.2l-1.2 7.5c-16-2-31 1.7-47 2.2s-32-2.5-49-1z"/>
<g fill="${W}"><path d="M34 21.5c10-.5 17 7 16.5 17.5C50 49 43 55.5 33.5 55 23.5 54.5 17 47 17.5 37.5 18 28 25 22 34 21.5z"/><path d="M67 21.5c10 .5 16.5 7.5 16 17-.5 10-7.5 17-17 16.5-9.5-.5-16.5-8-16-17.5.5-9.5 8-16.5 17-16z"/>
<path d="M50.5 47l6 10.5-6 9.5-6.3-9.5z"/>
<path d="M36 72l6 7 5.5-7.5 5 7.5 5.5-7.5 6 7-6 5-5.5-5-5 5.5-5.5-5.5-5.5 5z"/><path d="M39 88l5 6 6-6.5 6 6.5 5-6 .5 5-5.5 5.5-6-5.5-6 6-5.5-5.5z"/><path d="M43 103l7.5 5 7-5-1 5.5-6 4-6.5-4z"/></g>
<path d="M22 62c-3 18 1 33 11 44M79 62c3 18-1 33-11 44" fill="none" stroke="${W}" stroke-width="2.8" stroke-linecap="round"/>
<g transform="translate(1.8 -1.2)" fill="${INK[o.eyes ?? 'rot']}"><circle cx="34" cy="38" r="10.5"/><circle cx="66.5" cy="38" r="10.5"/></g>
<path fill="${INK.tusche}" d="M34.5 32.5a5.6 5.8 0 1 1-1 11.3 5.6 5.7 0 0 1 1-11.3zM66.5 32.5a5.6 5.8 0 1 1-1 11.3 5.6 5.7 0 0 1 1-11.3z"/>
<path fill="${W}" d="M36 116l2 7 3-6 3 6.5 2-7zM55 116l2 7 3-6 3 6 2-7z"/>
</svg>` }
/** Der Hahn, vorneweg und laut. `comb`: Kamm und Lappen, auf rotem Grund brauchen sie eine andere Farbe */
export const rooster = (o: AnimalInks & { comb?: Ink } = {}) => { const c = INK[o.body ?? 'tusche'], W = INK[o.paper ?? 'papier']; return `<svg viewBox="8 0 136 138" aria-hidden="true">
<g transform="translate(-1.6 1.8)" fill="${INK[o.comb ?? 'rot']}"><path d="M39 29c-7-6-6-14 1-12-1-8 7-12 10.5-4C54 6 62 8 60 16c6-1 6.5 9 1 13.5L54 35z"/><path d="M31 50c6 1 8 10 4 16-3 4-8 2-8.5-4-.3-5 1-9 4.5-12z"/></g>
<g fill="${c}"><path d="M45 27c-9-1.5-15 5-15 13L17 45l13.5 4.5C31 63 24 72 26 88c3 18 20 27 40 26 19-1 31-11 36-26 3-10 5-22 11-32-12 5-22 16-34 18-12 1-18-12-20-26-1.5-12-6-20-14-21z"/>
<path d="M86 79C74 52 78 20 101 4c-4 12-4 22 1 31C108 17 120 8 137 10c-9 7-14 16-14 26 6-4 13-5 20-2-11 7-17 17-19 29 5-2 10-2 15 1-12 6-17 16-21 28-5 9-14 9-20 1z"/>
<path d="M56 111l5.5 1-2 14 9 4.5-1.5 3-10-4-9 4-1.5-3 7-4zM73 111l6-1 2.5 14 9 3.5-1 3-10.5-2.5-8 4.5-2-3 6.5-4.5z"/></g>
<g fill="none" stroke="${W}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M50 80c4 17 26 21 38 3"/><path d="M93 72c-6-16-6-34 0-48M102 72c0-17 6-32 17-43M110 80c3-15 9-25 19-33" stroke-width="2.4"/><path d="M57 80c5 9 16 11 23 2" stroke-width="2.2"/><path d="M36 60l5 5 5-5 5 6M33 71l6 5 5-5" stroke-width="2.2"/></g>
<path d="M38 35.5c3-2 6.5.5 5.5 3.5s-6 3-6.5 0c0-1.5.3-2.8 1-3.5z" fill="${W}"/>
</svg>` }

/** Umrisse des Schriftzugs, nach Klasse zusammengefasst */
const layer = (name: string) => [...wordmarkFile.matchAll(/<path class="(\w+)"[^>]*? d="([^"]+)"/g)].filter((m) => m[1] === name).map((m) => m[2]).join('')
let mark = ''
/** Schriftzug SCOPA als Zweifarbendruck: ausgesparte Fläche, leicht verrutschte Rotplatte, Tuschelinie darüber. Seitenverhältnis 2054 : 766. */
export function wordmark(): string {
  if (!mark) { const line = layer('kontur'); mark = `<svg viewBox="0 0 2054 766" class="schriftzug"><path d="${line}" fill="${INK.papier}" stroke="${INK.papier}" stroke-width="30" stroke-linejoin="round"/><path d="${layer('tiefe')}" fill="${INK.rot}" transform="translate(9 -7)"/><path d="${layer('flaeche')}" fill="${INK.papier}" stroke="${INK.papier}" stroke-width="3"/><path d="${line}" fill="none" stroke="${INK.tusche}" stroke-width="13" stroke-linejoin="round"/></svg>` }
  return mark
}
