// Schlüssel aller zu rechnenden Klänge: „name#fassung" für Effekte, „name@porto#fassung" für ihre Hafenfassung, „~name" für Klangproben der Musik.
import type { PlaceId } from '../stage/places.ts'
import type { SoundName } from './audio.ts'
import { samplesFor } from './band.ts'
import { HARBOUR_SAMPLES, renderHarbourSample } from './barcarola.ts'
import { type F, finish, randomFor } from './dsp.ts'
import { renderSample } from './music.ts'
import { PORTO } from './porto.ts'
import { NAMES, RECIPES, type Recipe, render } from './recipes.ts'

/** Das Rezept, das an diesem Ort gilt. Was der Hafen nicht eigens hat, klingt wie im Café */
export const recipeFor = (name: SoundName, place: PlaceId): Recipe => (place === 'porto' && PORTO[name]) || RECIPES[name]
/** Schlüssel ohne Fassung */
export const idFor = (name: SoundName, place: PlaceId) => (place === 'porto' && PORTO[name] ? `${name}@porto` : name)

export const renderKey = (key: string): F[] => {
  if (key.startsWith('~')) return HARBOUR_SAMPLES.includes(key) ? renderHarbourSample(key) : renderSample(key)
  const [id, v] = key.split('#'), name = id!.split('@')[0] as SoundName
  if (id === name) return render(name, Number(v))
  const k = PORTO[name]!
  return finish(k.make(randomFor(key), Number(v)), k.level)
}
const EARLY: readonly SoundName[] = ['uiTap', 'uiOpen', 'shuffle', 'deal', 'cardSlide', 'cardFlick', 'cardLand', 'cardLift', 'whoosh', 'sum', 'coin', 'wood', 'blade', 'cupRattle']
/** Reihenfolge: erst Oberfläche und Menümusik, dann Karten, zuletzt die großen Klänge. Es ist immer nur das dabei, was dieser Ort braucht */
export function allKeys(place: PlaceId = 'caffe'): string[] {
  const versions = (name: SoundName) => Array.from({ length: recipeFor(name, place).variants ?? 1 }, (_, v) => `${idFor(name, place)}#${v}`)
  const rest = NAMES.filter((n) => !EARLY.includes(n)), big = (n: SoundName) => (RECIPES[n].keep ? 1 : 0)
  return [...['uiTap', 'uiOpen'].flatMap((n) => versions(n as SoundName)), ...samplesFor(place), ...EARLY.slice(2).flatMap(versions), ...rest.sort((a, b) => big(a) - big(b)).flatMap(versions)]
}
