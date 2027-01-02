// Labor: spielt einzelne Szenen mit angehaltener Uhr ab (scripts/film.mjs) oder live im Browser (?live=1).
import { setup, warmUp } from '../src/app/setup.ts'
import { Director } from '../src/app/director.ts'
import { Input } from '../src/app/input.ts'
import { seedRnd, type QualityLevel } from '../src/core/util.ts'
import type { PlaceId } from '../src/stage/places.ts'
import { cardId, DEFAULT_RULES, type CardId, type GameEvent, type HandScore, type Player } from '../src/game/types.ts'
import { countShow } from '../src/count/show.ts'
import { finale } from '../src/fx/finale.ts'
import { goldenSeven } from '../src/fx/settebello.ts'
import { Vector3 } from 'three'

const q = new URLSearchParams(location.search), get = (k: string, d: string) => q.get(k) ?? d
const o = (r: number) => cardId('ori', r as 1), c = (r: number) => cardId('coppe', r as 1), s = (r: number) => cardId('spade', r as 1), b = (r: number) => cardId('bastoni', r as 1)

const fx = await setup(document.getElementById('app')!, get('q', 'high') as QualityLevel, get('ort', 'caffe') as PlaceId)
const dir = new Director(fx)
const gast = get('gast', 'turi') as 'nino' | 'rosalia' | 'turi'
await fx.world.guest.load(gast, true); fx.world.guest.seat(gast)
seedRnd(Number(get('zufall', '7')))

/** Karten hinlegen: Hände, Tisch, Stapel, Rest */
function place(hand0: CardId[], hand1: CardId[], table: CardId[], piles: [CardId[], CardId[]] = [[], []], scope: [CardId[], CardId[]] = [[], []]) {
  const used = new Set([...hand0, ...hand1, ...table, ...piles[0], ...piles[1]])
  dir.load({ rules: {} as never, deck: fx.cards.map((k) => k.id).filter((id) => !used.has(id)), hands: [hand0, hand1], table, piles, scope, dealer: 1, turn: 0, lastTaker: null, round: 2, over: false })
}
const p = Number(get('spieler', '0')) as Player
const play = (card: CardId, take: CardId[], scopa = false): Promise<void> => {
  const mine = [card, c(4), b(2)].filter((x, i, a) => a.indexOf(x) === i).slice(0, 3), yours = [s(9), b(8), c(1)]
  const rest = [s(4), b(6), o(3), c(9)].filter((x) => !take.includes(x) && x !== card && !mine.includes(x) && !yours.includes(x)).slice(0, scopa ? 0 : 3)
  const busy = new Set([...mine, ...yours, ...take, ...rest]), free = (l: CardId[]) => l.filter((x) => !busy.has(x))
  place(p === 0 ? mine : yours, p === 0 ? yours : mine, [...take, ...rest], [free([c(2), s(2), b(1), c(10), o(5)]), free([s(1), s(3), b(3), b(7)])])
  // (Stapel ohne Karten, die schon woanders liegen)
  return dir.perform({ t: 'play', player: p, card, take, scopa, ace: false })
}
const score: HandScore = {
  lines: [
    { key: 'carte', value: [23, 17], points: [1, 0], cards: [[...Array(23).keys()], Array.from({ length: 17 }, (_, i) => 23 + i)] },
    { key: 'ori', value: [6, 4], points: [1, 0], cards: [[0, 2, 4, 6, 7, 9], [1, 3, 5, 8]] },
    { key: 'settebello', value: [1, 0], points: [1, 0], cards: [[6], []] },
    { key: 'primiera', value: [78, 81], points: [0, 1], cards: [[6, 16, 25, 35], [5, 15, 26, 36]] },
    { key: 'scope', value: [2, 1], points: [2, 1], cards: [[12, 24], [30]] },
  ], total: [5, 2],
}
const SCENES: Record<string, () => Promise<void>> = {
  ruhe: async () => { place([o(7), c(4), b(10)], [s(9), b(8), c(1)], [s(4), b(6), o(3), c(9), o(10), s(1)].slice(0, Number(get('n', '4'))), [[c(2), s(2), b(1), c(10)], [s(5), s(3), b(3)]]) },
  /** &miene=freut|schock|aerger|denkt */
  miene: async () => { await SCENES.ruhe!(); fx.world.guest.react(get('miene', 'freut') as 'freut', 9) },
  /** &staerke=0..1 */
  ausbruch: async () => { await SCENES.ruhe!(); fx.world.mood(0.4, 0.4); fx.world.erupt(Number(get('staerke', '1'))); fx.world.jolt(new Vector3(0, 0, 0), 0.8); fx.world.veins(new Vector3(0, 0, 0.3), 1, 3) },
  menue: async () => { place([], [], []); await fx.stage.rig.home(0.01, 'menue') },
  /** &karte=<Kennung 0..39> */
  lege: () => play(Number(get('karte', '4')), []),
  stich: () => play(c(7), [s(7)]),
  stich2: () => play(c(8), [s(5), o(3)]),
  stich3: () => play(b(10), [s(5), o(3), c(2)]),
  stich4: () => play(b(10), [s(4), o(3), c(2), b(1)]),
  ass: () => play(s(1), [s(4), b(6), o(3), c(9), o(10), b(5)]),
  /** Auswählen und spielen. &karte=1..3 (Handkarte), &spielen=<Sekunden> spielt sie dann aus. 1 nimmt eine, 2 hat zwei Möglichkeiten, 3 nimmt nichts, &voll=1 mit acht Karten auf dem Tisch */
  auswahl: async () => {
    const hands: [CardId[], CardId[]] = [[c(4), b(9), s(2)], [s(9), b(8), c(1)]], table = [s(4), b(6), o(3), c(5), ...(q.has('voll') ? [s(8), o(10), c(1), b(4)] : [])]
    place(hands[0], hands[1], table, [[c(2), b(1), c(10)], [s(5), s(3), b(3)]])
    const ui = { hand() {}, hint() {}, options() {} } as unknown as ConstructorParameters<typeof Input>[1], input = new Input(dir, ui)
    const press = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key }))
    const move = input.choose({ rules: DEFAULT_RULES, deck: [], hands, table, piles: [[], []], scope: [[], []], dealer: 1, turn: 0, lastTaker: null, round: 2, over: false })
    await fx.clock.wait(0.1); press(get('karte', '2'))
    if (!q.has('spielen')) return
    void fx.clock.wait(Number(get('spielen', '0.6'))).then(() => press('Enter'))
    const m = await move; await dir.perform({ t: 'play', player: 0, card: m.card, take: m.take, scopa: false, ace: false })
  },
  settelegen: () => play(o(7), []),
  settenehmen: () => play(c(7), [o(7)]),
  settemit: () => play(o(7), [s(4), b(3)]),
  /** Der kurze Auftritt, den die Scopa benutzt: Karte schwebt schon */
  goldsieben: async () => { await SCENES.ruhe!(); fx.world.mood(0.4, 0.2); const k = fx.cards[o(7)]!; await k.fly({ pos: new Vector3(0, 2.4, 1), quat: k.root.quaternion.clone().setFromAxisAngle(new Vector3(1, 0, 0), 0.45), scale: 1.5 }, { dur: 0.3 }); await goldenSeven(fx, k, { short: true }) },
  scopa: () => play(c(8), [s(5), b(3)], true),
  /** Weitere Scopa derselben Runde. &nte=2..9, &nimmt=1..6 Karten */
  scopa2: async () => {
    const take = [s(5), b(3), o(3), s(4), b(6), c(9)].slice(0, Number(get('nimmt', '1'))), old = [c(2), s(2), b(1), c(10), o(5), o(2), s(6), s(8)]
    place([c(8), c(4), b(2)], [s(9), b(8), c(1)], take, [old, [s(1), s(3), b(7)]], [old.slice(0, Number(get('nte', '2')) - 1), []])
    await dir.perform({ t: 'play', player: 0, card: c(8), take, scopa: true, ace: false })
  },
  scopasette: () => play(o(7), [s(4), b(3)], true),
  rest: async () => { place([], [], [s(4), b(6), c(9)], [[c(2), s(2)], [s(1), s(3), b(3)]]); await dir.perform({ t: 'sweepRest', player: p, cards: [s(4), b(6), c(9)] }) },
  geben: () => dir.perform({ t: 'deal', round: 1, first: 0, hands: [[o(7), c(4), b(10)], [s(9), b(8), c(1)]], table: [s(4), b(6), o(3), c(9)] } as GameEvent),
  geben2: async () => { place([], [], [s(4), b(6)], [[c(2), s(2)], [s(1), s(3), b(3)]]); await dir.perform({ t: 'deal', round: 2, first: 0, hands: [[o(7), c(4), b(10)], [s(9), b(8), c(1)]], table: null }) },
  /** &fall=pari (nur Gleichstände), verloren (Gegner holt die Partie), varianten (Napola, Re Bello), knapp (erste Runde, ein Punkt zu zwei). &tippen=1|2 überspringt nach &ab=<Sekunden> */
  zaehlen: async () => {
    const kind = get('fall', ''), skip: { level: 0 | 1 | 2 } = { level: 0 }, n = kind === 'pari' ? 20 : 23, deck = [...Array(40).keys()], lost = kind === 'verloren', turn = <T>(a: [T, T]): [T, T] => (lost ? [a[1], a[0]] : a)
    const ties: HandScore['lines'] = [{ key: 'carte', value: [20, 20], points: [0, 0], cards: [deck.slice(0, 20), deck.slice(20)] }, { key: 'ori', value: [5, 5], points: [0, 0], cards: [[0, 2, 4, 6, 7], [1, 3, 5, 8, 9]] }, { key: 'primiera', value: [78, 78], points: [0, 0], cards: [[6, 15, 25, 36], [5, 16, 26, 35]] }]
    const extra: HandScore['lines'] = [{ key: 'napola', value: [4, 0], points: [4, 0], cards: [[0, 1, 2, 3], []] }, { key: 'reBello', value: [0, 1], points: [0, 1], cards: [[], [9]] }]
    const few: HandScore['lines'] = [score.lines[0]!, { ...score.lines[3]! }, { key: 'scope', value: [0, 1], points: [0, 1], cards: [[], [30]] }]
    const s: HandScore = kind === 'knapp' ? { lines: few, total: [1, 2] } : kind === 'pari' ? { lines: ties, total: [0, 0] } : kind === 'varianten' ? { lines: extra, total: [4, 1] } : { lines: score.lines.map((l) => ({ ...l, value: turn(l.value), points: turn(l.points), cards: turn(l.cards) })), total: turn(score.total) }
    const before: [number, number] = kind === 'knapp' ? [0, 0] : kind ? [5, 7] : [6, 7]
    place([], [], [], turn([deck.slice(0, n), deck.slice(n)]))
    if (q.has('tippen')) void fx.clock.wait(Number(get('ab', '1'))).then(() => { skip.level = Number(get('tippen', '1')) as 1 | 2 })
    await countShow(fx, { score: s, before, after: [before[0] + s.total[0], before[1] + s.total[1]], target: 11, names: ['Du', 'Zio Totò'], skip })
  },
  sieg: async () => { place([], [], []); await finale(fx, 0) },
  niederlage: async () => { place([], [], []); await finale(fx, 1) },
}
let finishedAt: number | null = null, failed: string | null = null
const lab = {
  ready: false,
  run() { void SCENES[get('szene', 'ruhe')]!().then(() => { finishedAt = fx.clock.time }, (e: unknown) => { failed = String((e as Error).stack ?? e); console.error(failed) }) },
  async step(sec: number) {
    const n = Math.round(sec * 60)
    for (let i = 0; i < n; i++) { fx.stage.step(1 / 60, i === n - 1); for (let k = 0; k < 8; k++) await Promise.resolve() }
    if (!n) fx.stage.step(0)
  },
  state: () => ({ fertigBei: finishedAt, zeit: fx.clock.time, offen: fx.clock.pending, fehler: failed, objekte: fx.stage.scene.children.length, dreiecke: fx.stage.renderer.info.render.triangles, texturen: fx.stage.renderer.info.memory.textures, geometrien: fx.stage.renderer.info.memory.geometries }),
  fx, dir,
}
;(window as unknown as { lab: typeof lab }).lab = lab
await warmUp(fx)
fx.stage.step(0)
lab.ready = true
if (q.has('live')) { addEventListener('resize', () => fx.stage.resize()); addEventListener('pointerdown', () => void fx.audio.unlock()); fx.stage.start(); lab.run() }
