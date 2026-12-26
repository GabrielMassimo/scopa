// Labor: spielt einzelne Szenen mit angehaltener Uhr ab (scripts/film.mjs) oder live im Browser (?live=1).
import { setup, warmUp } from '../src/app/setup.ts'
import { Director } from '../src/app/director.ts'
import { seedRnd, type QualityLevel } from '../src/core/util.ts'
import { cardId, type CardId, type GameEvent, type HandScore, type Player } from '../src/game/types.ts'
import { countShow } from '../src/count/show.ts'
import { finale } from '../src/fx/finale.ts'

const q = new URLSearchParams(location.search), get = (k: string, d: string) => q.get(k) ?? d
const o = (r: number) => cardId('ori', r as 1), c = (r: number) => cardId('coppe', r as 1), s = (r: number) => cardId('spade', r as 1), b = (r: number) => cardId('bastoni', r as 1)

const fx = await setup(document.getElementById('app')!, get('q', 'high') as QualityLevel)
const dir = new Director(fx)
seedRnd(Number(get('zufall', '7')))

/** Karten hinlegen: Hände, Tisch, Stapel, Rest */
function place(hand0: CardId[], hand1: CardId[], table: CardId[], piles: [CardId[], CardId[]] = [[], []]) {
  const used = new Set([...hand0, ...hand1, ...table, ...piles[0], ...piles[1]])
  dir.load({ rules: {} as never, deck: fx.cards.map((k) => k.id).filter((id) => !used.has(id)), hands: [hand0, hand1], table, piles, scope: [[], []], dealer: 1, turn: 0, lastTaker: null, round: 2, over: false })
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
  menue: async () => { place([], [], []); await fx.stage.rig.home(0.01, 'menue') },
  /** &karte=<Kennung 0..39> */
  lege: () => play(Number(get('karte', '4')), []),
  stich: () => play(c(7), [s(7)]),
  stich3: () => play(b(10), [s(5), o(3), c(2)]),
  settelegen: () => play(o(7), []),
  settenehmen: () => play(c(7), [o(7)]),
  settemit: () => play(o(7), [s(4), b(3)]),
  scopa: () => play(c(8), [s(5), b(3)], true),
  scopasette: () => play(o(7), [s(4), b(3)], true),
  rest: async () => { place([], [], [s(4), b(6), c(9)], [[c(2), s(2)], [s(1), s(3), b(3)]]); await dir.perform({ t: 'sweepRest', player: p, cards: [s(4), b(6), c(9)] }) },
  geben: () => dir.perform({ t: 'deal', round: 1, first: 0, hands: [[o(7), c(4), b(10)], [s(9), b(8), c(1)]], table: [s(4), b(6), o(3), c(9)] } as GameEvent),
  geben2: async () => { place([], [], [s(4), b(6)], [[c(2), s(2)], [s(1), s(3), b(3)]]); await dir.perform({ t: 'deal', round: 2, first: 0, hands: [[o(7), c(4), b(10)], [s(9), b(8), c(1)]], table: null }) },
  zaehlen: async () => {
    place([], [], [], [[...Array(23).keys()], Array.from({ length: 17 }, (_, i) => 23 + i)])
    await countShow(fx, { score, before: [6, 7], after: [11, 9], target: 11, names: ['Du', 'Zio Totò'], skip: { level: 0 } })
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
