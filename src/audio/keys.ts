// Schlüssel aller zu rechnenden Klänge: „name#fassung" für Effekte, „name@porto#fassung" für ihre Hafenfassung, „~name" für Klangproben der Musik.
// Die Musik der großen Momente (moments.ts) ist an beiden Orten dieselbe.
import type { PlaceId } from '../stage/places.ts'
import type { Effect, SoundName } from './audio.ts'
import { samplesFor } from './band.ts'
import { HARBOUR_SAMPLES, renderHarbourSample } from './barcarola.ts'
import { type F, finish, randomFor } from './dsp.ts'
import { SCORE, isPart } from './moments.ts'
import { renderSample } from './music.ts'
import { PORTO } from './porto.ts'
import { BARE, NAMES, RECIPES, type Recipe, render } from './recipes.ts'

/** Das Rezept, das an diesem Ort gilt. Was der Hafen nicht eigens hat, klingt wie im Café */
export const recipeFor = (name: SoundName, place: PlaceId): Recipe => (isPart(name) ? SCORE.parts[name] : (place === 'porto' && PORTO[name]) || RECIPES[name])
/** Schlüssel ohne Fassung */
export const idFor = (name: SoundName, place: PlaceId) => (place === 'porto' && !isPart(name) && PORTO[name] ? `${name}@porto` : name)
/** Was aus einem Klang wird, während die Musik eines großen Moments spielt: leiser (`beside`) und ohne eigene Töne (`BARE`). Spielt keine, bleibt er, wie er ist */
export function amid(name: SoundName, voices: readonly { name: string; from: number; to: number }[], at: number): { as: SoundName; loud: number } {
  if (isPart(name) || !voices.some((q) => isPart(q.name) && q.from <= at + 0.02 && q.to > at)) return { as: name, loud: 1 }
  return { as: BARE[name] ?? name, loud: SCORE.beside[name] ?? 1 }
}

export const renderKey = (key: string): F[] => {
  if (key.startsWith('~')) return HARBOUR_SAMPLES.includes(key) ? renderHarbourSample(key) : renderSample(key)
  const [id, v] = key.split('#'), name = id!.split('@')[0] as SoundName
  // Der Zufall hängt am Schlüssel aus der Zeit, als drei Entwürfe zur Wahl standen: Mit einem anderen klänge die Musik nicht mehr genau so, wie sie ausgesucht wurde
  if (isPart(name)) { const k = SCORE.parts[name]; return finish(k.make(randomFor(`${name}!duello#${v}`), Number(v)), k.level) }
  if (id === name) return render(name, Number(v))
  const k = PORTO[name]!
  return finish(k.make(randomFor(key), Number(v)), k.level)
}
const EARLY: readonly Effect[] = ['uiTap', 'uiOpen', 'shuffle', 'deal', 'cardSlide', 'cardFlick', 'cardLand', 'cardLift', 'whoosh', 'sum', 'coin', 'wood', 'blade', 'cupRattle']
/** Scopa und goldene 7 können schon im ersten Zug fallen: erst ihre Musik vom Anfang an, dann ihre Geräusche */
const MOMENTS: readonly SoundName[] = ['scopaOpen', 'scopaTheme', 'scopaClose', 'scopaBlow', 'letterSlam', 'cardStorm', 'eruption', 'heartbeat', 'scopaCharge', 'sevenOpen', 'sevenTheme', 'settebelloBlow', 'settebelloMelt']
/** Bis zum Sieg ist noch am meisten Zeit */
const LATE: readonly SoundName[] = ['winOpen', 'winTheme']
/** Reihenfolge: erst Oberfläche und Menümusik, dann Karten, dann Scopa und goldene 7, danach die übrigen Klänge, die großen zuletzt. Es ist immer nur das dabei, was dieser Ort braucht */
export function allKeys(place: PlaceId = 'caffe'): string[] {
  const versions = (name: SoundName) => Array.from({ length: recipeFor(name, place).variants ?? 1 }, (_, v) => `${idFor(name, place)}#${v}`)
  const rest = NAMES.filter((n) => !EARLY.includes(n) && !MOMENTS.includes(n)), big = (n: Effect) => (RECIPES[n].keep ? 1 : 0)
  return [...['uiTap', 'uiOpen'].flatMap((n) => versions(n as SoundName)), ...samplesFor(place), ...EARLY.slice(2).flatMap(versions), ...MOMENTS.flatMap(versions), ...rest.sort((a, b) => big(a) - big(b)).flatMap(versions), ...LATE.flatMap(versions)]
}
