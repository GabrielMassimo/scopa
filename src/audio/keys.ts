// Schlüssel aller zu rechnenden Klänge: „name#fassung" für Effekte, „~name" für Klangproben der Musik.
import type { SoundName } from './audio.ts'
import type { F } from './dsp.ts'
import { NAMES, RECIPES, render } from './recipes.ts'
import { SAMPLES, renderSample } from './music.ts'

export const renderKey = (key: string): F[] => {
  if (key.startsWith('~')) return renderSample(key)
  const [name, v] = key.split('#')
  return render(name as SoundName, Number(v))
}
const EARLY: readonly SoundName[] = ['uiTap', 'uiOpen', 'shuffle', 'deal', 'cardSlide', 'cardFlick', 'cardLand', 'cardLift', 'whoosh', 'sum', 'coin', 'wine', 'wood', 'blade', 'hoof', 'cupRattle']
const versions = (name: SoundName) => Array.from({ length: RECIPES[name].variants ?? 1 }, (_, v) => `${name}#${v}`)
/** Reihenfolge: erst Oberfläche und Menümusik, dann Karten, zuletzt die großen Klänge */
export function allKeys(): string[] {
  const rest = NAMES.filter((n) => !EARLY.includes(n)), big = (n: SoundName) => (RECIPES[n].keep ? 1 : 0)
  return [...['uiTap', 'uiOpen'].flatMap((n) => versions(n as SoundName)), ...SAMPLES, ...EARLY.slice(2).flatMap(versions), ...rest.sort((a, b) => big(a) - big(b)).flatMap(versions)]
}
