import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeRandom } from '../src/core/util.ts'
import { newMatch } from '../src/game/match.ts'
import { DEFAULT_RULES } from '../src/game/types.ts'
import { DEFAULTS, loadGame, loadSettings, saveGame, saveSettings } from '../src/app/settings.ts'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
const put = (key: string, v: unknown) => store.set(key, JSON.stringify(v))
beforeEach(() => store.clear())

describe('Gespeichertes', () => {
  const match = newMatch(DEFAULT_RULES, makeRandom(1)).match
  it('kommt unverändert zurück', () => {
    const s = { ...DEFAULTS, place: 'porto' as const, level: 'schwer' as const, speed: 1.9 as const, music: 0, rules: { ...DEFAULT_RULES, target: 21 as const, napola: true } }
    saveSettings(s); expect(loadSettings()).toEqual(s)
    saveGame({ v: 1, level: 'leicht', match }); expect(loadGame()).toEqual({ v: 1, level: 'leicht', match })
  })
  it('ersetzt unbekannte Einstellungen durch die Vorgaben', () => {
    put('scopa-einstellungen', { place: 'mond', level: 'gott', quality: 'ultra', speed: 7, fx: 'laut', music: 3, rules: { target: 5, napola: 'ja' } })
    expect(loadSettings()).toEqual(DEFAULTS)
    for (const v of ['quatsch', 4, [], null]) { put('scopa-einstellungen', v); expect(loadSettings()).toEqual(DEFAULTS) }
  })
  it.each([
    ['ohne Punkte', { v: 1, level: 'mittel', match: { ...match, score: undefined } }],
    ['ohne Regeln', { v: 1, level: 'mittel', match: { ...match, rules: undefined } }],
    ['ohne Hände', { v: 1, level: 'mittel', match: { ...match, hand: { ...match.hand, hands: undefined } } }],
    ['mit fremdem Gegner', { v: 1, level: 'gott', match }],
    ['ohne Gegner', { v: 1, match }],
    ['als Text', 'quatsch'],
  ])('verwirft eine Partie %s', (_, g) => { put('scopa-partie', g); expect(loadGame()).toBeNull() })
})
