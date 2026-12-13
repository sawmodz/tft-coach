/**
 * Toi et le 1er : les PV et le niveau du joueur à côté de ceux du gagnant de la même partie
 * (ou du 2e si c'est toi qui as gagné), round après round. Tout vient des instantanés du lobby :
 * on ne connaît ni l'or ni le board des autres, seulement leurs PV et leur niveau.
 */
import { stageCode } from './metrics'
import type { GameRecord } from './types'

export interface Side {
  /** PV après le combat du round */
  hp: number | null
  /** PV au début du round (comme les chiffres clés et les axes) */
  hpStart: number | null
  level: number | null
}

export interface ComparePoint {
  stage: string
  me: Side
  ref: Side
  /** ton or pendant le round (celui des autres n'est pas connu) */
  gold: number | null
}

export interface Comparison {
  /** le joueur de référence : le 1er, ou le 2e si c'est toi qui as gagné */
  ref: { name: string; placement: number }
  points: ComparePoint[]
}

const norm = (s: string) => s.trim().toLowerCase()

export function compareWithWinner(g: Pick<GameRecord, 'rounds' | 'lobby'>): Comparison | null {
  const ref = g.lobby.filter((p) => !p.me).sort((a, b) => a.placement - b.placement)[0]
  if (!ref || !g.rounds.length) return null
  const key = norm(ref.name)
  let seen = 0
  // les PV du lobby sont pris après le combat : ceux du début du round sont ceux du round d'avant
  let prevMe: number | null = null
  let prevRef: number | null = null
  const points = g.rounds.map((r): ComparePoint => {
    const me = r.lobby.find((p) => p.me)
    const other = r.lobby.find((p) => !p.me && norm(p.name) === key)
    if (other) seen++
    const meEnd = me?.hp ?? r.hpEnd ?? r.hpStart
    const refEnd = other?.hp ?? null
    const point: ComparePoint = {
      stage: r.stage,
      gold: r.gold,
      me: { hp: meEnd, hpStart: r.hpStart ?? prevMe ?? meEnd, level: me?.level ?? r.level },
      ref: { hp: refEnd, hpStart: refEnd === null ? null : prevRef ?? refEnd, level: other?.level ?? null }
    }
    prevMe = meEnd
    if (refEnd !== null) prevRef = refEnd
    return point
  })
  // sans le joueur dans la moitié des rounds, la comparaison ne voudrait rien dire
  if (seen < points.length / 2) return null
  return { ref: { name: ref.name, placement: ref.placement }, points }
}

/** Le point du round demandé, ou du dernier round joué avant. */
export function pointAt(c: Comparison, stage: string): ComparePoint | null {
  const target = stageCode(stage)
  if (target === null) return null
  let best: ComparePoint | null = null
  for (const p of c.points) {
    const code = stageCode(p.stage)
    if (code !== null && code <= target) best = p
  }
  return best
}

/** Le premier round où ce joueur atteint ce niveau. */
export function firstLevel(c: Comparison, who: 'me' | 'ref', level: number): string | null {
  return c.points.find((p) => (p[who].level ?? 0) >= level)?.stage ?? null
}

export interface CompareFacts {
  /** les deux joueurs à 4-1 (ou au dernier round joué avant) */
  at41: ComparePoint | null
  /** premier round au niveau 8 */
  level8: { me: string | null; ref: string | null }
  /** PV perdus du début de 4-1 à la fin de ton dernier round, pour les deux, sur la même période */
  lostAfter41: { me: number; ref: number; until: string } | null
}

export function compareFacts(c: Comparison): CompareFacts {
  const at41 = pointAt(c, '4-1')
  const last = c.points[c.points.length - 1]
  const lost = (who: 'me' | 'ref') => {
    const a = at41?.[who].hpStart
    const b = last?.[who].hp
    return a !== null && a !== undefined && b !== null && b !== undefined ? Math.max(a - Math.max(b, 0), 0) : null
  }
  const me = lost('me')
  const ref = lost('ref')
  return {
    at41,
    level8: { me: firstLevel(c, 'me', 8), ref: firstLevel(c, 'ref', 8) },
    lostAfter41: at41 && last && at41.stage !== last.stage && me !== null && ref !== null ? { me, ref, until: last.stage } : null
  }
}

/** La comparaison en texte, pour le coach (en anglais, il répond dans la langue du joueur). */
export function compareText(c: Comparison | null, placement: number): string {
  if (!c) return ''
  const who = c.ref.placement === 1 ? 'the winner' : `the ${c.ref.placement === 2 ? '2nd' : `#${c.ref.placement}`} (the student won)`
  const v = (n: number | null, unit = '') => (n === null ? '?' : `${n}${unit}`)
  const lines = c.points.map(
    (p) =>
      `- ${p.stage}: you ${v(p.me.hpStart)}→${v(p.me.hp, 'HP')} lvl${v(p.me.level)} ${v(p.gold, 'g')} · ${c.ref.placement === 1 ? 'winner' : 'them'} ${v(p.ref.hpStart)}→${v(p.ref.hp, 'HP')} lvl${v(p.ref.level)}`
  )
  return [
    `## You (placement ${placement}) vs ${who}: ${c.ref.name}`,
    'HP at start → end of each round, and level, from the lobby snapshots. Their gold and board are unknown (except when the student fought them).',
    ...lines
  ].join('\n')
}
