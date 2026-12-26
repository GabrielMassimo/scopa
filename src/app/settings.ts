import type { QualityLevel } from '../core/util.ts'
import { DEFAULT_RULES, type Level, type MatchState, type Rules } from '../game/types.ts'

export interface Settings {
  level: Level
  rules: Rules
  /** Lautstärken 0..1 */
  fx: number
  music: number
  /** Tempo der Animationen */
  speed: 1 | 1.4 | 1.9
  quality: 'auto' | QualityLevel
}
export const DEFAULTS: Settings = { level: 'mittel', rules: DEFAULT_RULES, fx: 0.9, music: 0.5, speed: 1, quality: 'auto' }
/** Gegner je Schwierigkeit */
export const OPPONENTS: Record<Level, string> = { leicht: 'Cugino Nino', mittel: 'Zia Rosalia', schwer: 'Nonno Turi' }

const KEY = 'scopa-einstellungen', GAME = 'scopa-partie', STATS = 'scopa-bilanz'
const read = <T>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null } catch { return null } }
const write = (key: string, v: unknown) => { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)) } catch { /* privater Modus: dann ohne Speicher */ } }

const known = <T>(v: unknown, list: readonly T[], or: T): T => (list.includes(v as T) ? (v as T) : or)
const part = (v: unknown, or: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : or)
/** Unbekannte Werte durch die Vorgabe ersetzen: Ein beschädigter Speicher darf den Start nie verhindern */
const goodRules = (r: unknown): Rules => {
  const own = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>
  const kept = Object.fromEntries(Object.entries(DEFAULT_RULES).map(([k, v]) => [k, typeof own[k] === typeof v ? own[k] : v])) as unknown as Rules
  return { ...kept, target: known(kept.target, [11, 16, 21] as const, DEFAULT_RULES.target) }
}
export const loadSettings = (): Settings => {
  const raw = read<Partial<Settings>>(KEY), s: Partial<Settings> = raw && typeof raw === 'object' ? raw : {}
  return {
    level: known(s.level, Object.keys(OPPONENTS) as Level[], DEFAULTS.level), rules: goodRules(s.rules), fx: part(s.fx, DEFAULTS.fx), music: part(s.music, DEFAULTS.music),
    speed: known(s.speed, [1, 1.4, 1.9] as const, DEFAULTS.speed), quality: known(s.quality, ['auto', 'low', 'medium', 'high'] as const, DEFAULTS.quality),
  }
}
export const saveSettings = (s: Settings) => write(KEY, s)

/** Laufende Partie, wird nach jedem Zug gesichert */
export interface SavedGame { v: 1; level: Level; match: MatchState }
const pair = (v: unknown, ok: (x: unknown) => boolean) => Array.isArray(v) && v.length === 2 && v.every(ok)
export const loadGame = (): SavedGame | null => {
  const g = read<SavedGame>(GAME), m = g?.match, s = m?.hand
  const good = g?.v === 1 && g.level in OPPONENTS && !!m && !!s && pair(m.score, Number.isFinite) && Number.isFinite(m.rules?.target) && Number.isFinite(s.rules?.target)
    && Array.isArray(s.table) && Array.isArray(s.deck) && pair(s.hands, Array.isArray) && pair(s.piles, Array.isArray) && pair(s.scope, Array.isArray) && (s.turn === 0 || s.turn === 1)
  return good ? g : null
}
export const saveGame = (g: SavedGame | null) => write(GAME, g)

/** Bilanz gegen die Gegner und Rekorde */
export interface Stats { won: number; lost: number; scope: number; settebelli: number; bestHand: number }
export const loadStats = (): Stats => ({ won: 0, lost: 0, scope: 0, settebelli: 0, bestHand: 0, ...read<Partial<Stats>>(STATS) })
export const saveStats = (s: Stats) => write(STATS, s)

/** Geschätzte Leistung des Geräts */
export function autoQuality(): QualityLevel {
  const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 8, cores = navigator.hardwareConcurrency ?? 4
  if (mem <= 3 || cores <= 3) return 'low'
  // Das iPad gibt sich als Mac aus, hat aber einen Berührbildschirm
  const pad = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  return pad || /iPhone|iPad|Android/i.test(navigator.userAgent) || mem <= 4 ? 'medium' : 'high'
}
