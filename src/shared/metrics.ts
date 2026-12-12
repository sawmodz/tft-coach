import type { FocusCheck, GameMetrics, Lang, MetricKey } from './types'

/** "4-2" -> 42 ; permet de comparer des stages. */
export const stageCode = (stage: string | null | undefined): number | null => {
  const m = (stage ?? '').match(/^(\d+)-(\d+)$/)
  return m ? Number(m[1]) * 10 + Number(m[2]) : null
}
export const codeToStage = (code: number): string => `${Math.floor(code / 10)}-${code % 10}`

export const METRIC_KEYS: MetricKey[] = [
  'level_at',
  'gold_at',
  'hp_at',
  'rolls_before',
  'rolls_at_level',
  'bench_components_at',
  'three_item_carry_by',
  'placement',
  'gold_left_at_end'
]

/** Description des métriques, donnée au coach pour qu'il crée des axes mesurables. */
export const METRIC_DOC = `Measurable focus checks (computed by the app from the game data):
- level_at (param: stage like "3-2"): player level during that round. e.g. level_at 3-2 >= 6
- gold_at (param: stage): gold held during that round (snapshot). e.g. gold_at 4-1 >= 30
- hp_at (param: stage): HP at the start of that round. e.g. hp_at 4-1 >= 50
- rolls_before (param: stage): total paid shop refreshes before that stage. e.g. rolls_before 4-1 <= 5 (no early slow-rolling)
- rolls_at_level (param: level like "5"): total rolls done at that level. e.g. rolls_at_level 5 <= 10
- bench_components_at (param: stage): unused item components on the bench at that round. e.g. bench_components_at 4-1 <= 1
- three_item_carry_by (param: null, value: stage code, 4-2 => 42): stage of the first 3-item carry. e.g. three_item_carry_by <= 42
- placement (param: null): final placement. e.g. placement <= 4
- gold_left_at_end (param: null): gold left when eliminated (ignored if 1st). e.g. gold_left_at_end <= 10`

function closestAtOrBefore(map: Record<string, number | null>, stage: string): number | null {
  if (stage in map) return map[stage]
  const target = stageCode(stage)
  if (target === null) return null
  let best: [number, number | null] | null = null
  for (const [s, v] of Object.entries(map)) {
    const c = stageCode(s)
    if (c !== null && c <= target && (best === null || c > best[0])) best = [c, v]
  }
  return best ? best[1] : null
}

export interface MetricContext {
  metrics: GameMetrics | null
  placement: number
  goldLeft: number
  /** rolls par round (stage -> rolls), pour rolls_before */
  rollsByRound: Record<string, number>
}

export function metricValue(ctx: MetricContext, check: FocusCheck): number | null {
  const m = ctx.metrics
  const p = check.param ?? ''
  switch (check.metric) {
    case 'placement':
      return ctx.placement
    case 'gold_left_at_end':
      return ctx.placement === 1 ? null : ctx.goldLeft
  }
  if (!m) return null
  switch (check.metric) {
    case 'level_at':
      return closestAtOrBefore(m.levelAt, p)
    case 'gold_at':
      return closestAtOrBefore(m.goldAt, p)
    case 'hp_at':
      return closestAtOrBefore(m.hpAt, p)
    case 'bench_components_at':
      return closestAtOrBefore(m.benchComponentsAt, p)
    case 'rolls_at_level':
      return p in m.rollsByLevel ? m.rollsByLevel[p] : 0
    case 'rolls_before': {
      const limit = stageCode(p)
      if (limit === null) return null
      let total = 0
      for (const [s, r] of Object.entries(ctx.rollsByRound)) {
        const c = stageCode(s)
        if (c !== null && c < limit) total += r
      }
      return total
    }
    case 'three_item_carry_by':
      return m.threeItemCarryStage ? stageCode(m.threeItemCarryStage) : 99
  }
  return null
}

export function evaluateCheck(ctx: MetricContext, check: FocusCheck): { pass: boolean | null; value: number | null } {
  const value = metricValue(ctx, check)
  if (value === null) return { pass: null, value: null }
  return { pass: check.op === '>=' ? value >= check.value : value <= check.value, value }
}

const LABELS: Record<Lang, Record<MetricKey, string>> = {
  fr: {
    level_at: 'Niveau au {p}',
    gold_at: 'Or au {p}',
    hp_at: 'PV au {p}',
    rolls_before: 'Rolls avant le {p}',
    rolls_at_level: 'Rolls au niveau {p}',
    bench_components_at: 'Composants inutilisés au {p}',
    three_item_carry_by: 'Carry 3 objets',
    placement: 'Placement',
    gold_left_at_end: 'Or restant à l’élimination'
  },
  en: {
    level_at: 'Level at {p}',
    gold_at: 'Gold at {p}',
    hp_at: 'HP at {p}',
    rolls_before: 'Rolls before {p}',
    rolls_at_level: 'Rolls at level {p}',
    bench_components_at: 'Unused components at {p}',
    three_item_carry_by: '3-item carry',
    placement: 'Placement',
    gold_left_at_end: 'Gold left when eliminated'
  }
}

export function metricLabel(check: FocusCheck, lang: Lang): string {
  return LABELS[lang][check.metric].replace('{p}', check.param ?? '')
}

export function formatMetricValue(check: FocusCheck, value: number | null, lang: Lang): string | null {
  if (value === null) return null
  if (check.metric === 'three_item_carry_by') return value >= 99 ? (lang === 'fr' ? 'jamais' : 'never') : codeToStage(value)
  return String(value)
}

export function formatTarget(check: FocusCheck, lang: Lang): string {
  const v = check.metric === 'three_item_carry_by' ? codeToStage(check.value) : String(check.value)
  const op = check.op === '>=' ? '≥' : '≤'
  return `${metricLabel(check, lang)} ${op} ${v}`
}
