/**
 * Revue coup par coup : ce qui a changé d'un round à l'autre, la position dans le lobby
 * et la précision de la partie (façon analyse d'échecs).
 */
import type { ItemRef, MoveNote, MoveRating, RoundSnap, UnitSnap } from './types'

/** Du meilleur au pire. */
export const RATINGS: MoveRating[] = ['brilliant', 'great', 'best', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder']

/** Les notes qui méritent qu'on s'arrête dessus (les « moments clés »). */
export const isKeyRating = (r: MoveRating | undefined): boolean => !!r && !['best', 'good', 'book'].includes(r)

const WEIGHT: Record<MoveRating, number> = {
  brilliant: 100,
  great: 100,
  best: 100,
  book: 100,
  good: 85,
  inaccuracy: 60,
  miss: 40,
  mistake: 35,
  blunder: 0
}

/** Précision sur 100 : moyenne des notes de tous les rounds. */
export function accuracy(moves: MoveNote[] | undefined): number | null {
  if (!moves?.length) return null
  return Math.round(moves.reduce((s, m) => s + WEIGHT[m.rating], 0) / moves.length)
}

export function ratingCounts(moves: MoveNote[] | undefined): Record<MoveRating, number> {
  const out = Object.fromEntries(RATINGS.map((r) => [r, 0])) as Record<MoveRating, number>
  for (const m of moves ?? []) out[m.rating]++
  return out
}

export const parseRating = (v: unknown): MoveRating | null => (RATINGS.includes(v as MoveRating) ? (v as MoveRating) : null)

// ----------------------------------------------------------------------------- actions d'un round

export interface RoundActions {
  level: [number, number] | null // niveau avant → après, si on a monté
  rolls: number
  bought: { id: string; name: string; cost: number | null; count: number }[]
  starUps: UnitSnap[] // unités qui atteignent un nouveau niveau d'étoiles
  newItems: { item: ItemRef; unit: string }[] // objets complets posés pour la première fois
}

const isComplete = (id: string) => !/Component_|Consumable_/.test(id)
const units = (r: RoundSnap) => [...r.board, ...r.bench]

/**
 * Ce que le joueur a fait pendant ce round, d'après les instantanés.
 * Volontairement prudent : seuls les achats, les rolls, les niveaux, les étoiles et les nouveaux objets,
 * pas les ventes (les instantanés ne sont pas pris au même moment, on se tromperait).
 */
export function roundActions(rounds: RoundSnap[], i: number): RoundActions {
  const cur = rounds[i]
  const prev = i > 0 ? rounds[i - 1] : null

  const level: [number, number] | null =
    prev && prev.level !== null && cur.level !== null && cur.level > prev.level ? [prev.level, cur.level] : null

  const bought = new Map<string, RoundActions['bought'][number]>()
  for (const s of cur.shops.flat()) {
    if (!s.bought) continue
    const b = bought.get(s.id) ?? { id: s.id, name: s.name, cost: s.cost, count: 0 }
    b.count++
    bought.set(s.id, b)
  }

  // meilleur niveau d'étoiles et nombre de chaque objet vus jusqu'ici
  const bestStars = new Map<string, number>()
  const itemMax = new Map<string, number>()
  for (const r of rounds.slice(0, i)) {
    for (const u of units(r)) bestStars.set(u.id, Math.max(bestStars.get(u.id) ?? 0, u.stars ?? 1))
    const counts = new Map<string, number>()
    for (const u of units(r)) for (const it of u.items) if (isComplete(it.id)) counts.set(it.id, (counts.get(it.id) ?? 0) + 1)
    for (const [k, v] of counts) itemMax.set(k, Math.max(itemMax.get(k) ?? 0, v))
  }

  const starUps: UnitSnap[] = []
  for (const u of units(cur)) {
    const s = u.stars ?? 1
    if (s >= 2 && s > (bestStars.get(u.id) ?? (i === 0 ? s : 0)) && !starUps.some((x) => x.id === u.id && (x.stars ?? 1) >= s)) {
      starUps.push(u)
    }
  }

  const newItems: RoundActions['newItems'] = []
  const counts = new Map<string, { n: number; item: ItemRef; holders: string[] }>()
  for (const u of units(cur)) {
    for (const it of u.items) {
      if (!isComplete(it.id)) continue
      const c = counts.get(it.id) ?? { n: 0, item: it, holders: [] }
      c.n++
      c.holders.push(u.name)
      counts.set(it.id, c)
    }
  }
  if (i > 0) {
    for (const [id, c] of counts) {
      const extra = c.n - (itemMax.get(id) ?? 0)
      for (let k = 0; k < extra; k++) newItems.push({ item: c.item, unit: c.holders[c.holders.length - 1 - k] ?? c.holders[0] })
    }
  }

  return { level, rolls: cur.rolls ?? 0, bought: [...bought.values()], starUps, newItems }
}

/** Les actions d'un round en une ligne (pour le coach). */
export function actionsLine(a: RoundActions): string {
  const parts: string[] = []
  if (a.level) parts.push(`level ${a.level[0]}→${a.level[1]}`)
  if (a.rolls) parts.push(`${a.rolls} rolls`)
  if (a.bought.length) parts.push(`bought ${a.bought.map((b) => `${b.name}${b.count > 1 ? `×${b.count}` : ''}`).join(', ')}`)
  if (a.starUps.length) parts.push(`upgraded ${a.starUps.map((u) => `${u.name} ${u.stars}★`).join(', ')}`)
  if (a.newItems.length) parts.push(`new items ${a.newItems.map((x) => `${x.item.name} (${x.unit})`).join(', ')}`)
  return parts.join(' · ') || 'no notable action'
}

// ----------------------------------------------------------------------------- position dans le lobby

/**
 * Place du joueur dans le lobby d'après les PV (1 = premier). Les égalités prennent la place moyenne :
 * en début de partie, 8 joueurs à 100 PV donnent 4,5, le milieu exact (comme une éval à 0 aux échecs).
 */
export function lobbyRank(r: RoundSnap): number | null {
  const me = r.lobby.find((p) => p.me)
  if (!me || r.lobby.length < 2) return null
  const hp = me.hp ?? r.hpEnd ?? r.hpStart
  if (hp === null) return null
  const others = r.lobby.filter((p) => !p.me)
  const higher = others.filter((p) => (p.hp ?? 0) > hp).length
  const ties = others.filter((p) => (p.hp ?? 0) === hp).length
  return higher + 1 + ties / 2
}
