/**
 * Suivi des axes de travail, calculé par l'app (sans IA) : mesure d'une partie, historique, validation.
 * Le coach n'a plus à recopier les résultats : il commente, l'app compte.
 */
import { evaluateCheck, formatMetricValue, formatTarget, type MetricContext } from './metrics'
import type { CoachFile, FocusHistoryEntry, FocusPoint, FocusResult, GameRecord, Lang } from './types'

/** Un axe mesurable est validé quand il est réussi VALIDATE_PASSES fois sur les VALIDATE_WINDOW dernières parties mesurées. */
export const VALIDATE_WINDOW = 5
export const VALIDATE_PASSES = 4

type Measurable = Pick<GameRecord, 'metrics' | 'placement' | 'goldLeft' | 'rounds'>

export function metricContext(g: Measurable): MetricContext {
  const rollsByRound: Record<string, number> = {}
  for (const r of g.rounds) rollsByRound[r.stage] = (rollsByRound[r.stage] ?? 0) + (r.rolls ?? 0)
  return { metrics: g.metrics, placement: g.placement, goldLeft: g.goldLeft, rollsByRound }
}

/** Résultat de chaque axe donné sur cette partie (pass null = pas mesurable, ou jugé par le coach). */
export function measureFocus(g: Measurable, focus: FocusPoint[], lang: Lang): FocusResult[] {
  const ctx = metricContext(g)
  return focus.map((f) => {
    if (!f.check) return { focusId: f.id, title: f.title, pass: null, value: null, target: lang === 'fr' ? 'jugé par le coach' : 'coach judgement' }
    const { pass, value } = evaluateCheck(ctx, f.check)
    return { focusId: f.id, title: f.title, pass, value: formatMetricValue(f.check, value, lang), target: formatTarget(f.check, lang) }
  })
}

/** Une partie ne compte pour un axe que si elle a été jouée après que le coach l'a fixé. */
export const countsFor = (f: FocusPoint, gameDate: number): boolean => gameDate >= f.createdAt

const byDate = (a: FocusHistoryEntry, b: FocusHistoryEntry) => (a.at ?? 0) - (b.at ?? 0)

/**
 * Ajoute (ou met à jour) le résultat d'une partie dans l'historique de l'axe, trié par date de partie.
 * Une note déjà présente est gardée si la nouvelle entrée n'en a pas.
 */
export function recordResult(f: FocusPoint, entry: FocusHistoryEntry): void {
  const i = f.history.findIndex((h) => h.matchId === entry.matchId)
  if (i >= 0) {
    const prev = f.history[i]
    f.history[i] = { ...prev, ...entry, note: entry.note || prev.note }
  } else f.history.push(entry)
  f.history.sort(byDate)
}

/** La règle de validation, appliquée par l'app aux axes mesurables. */
export function shouldValidate(f: FocusPoint): boolean {
  if (f.status !== 'active' || !f.check) return false
  const measured = f.history.filter((h) => h.pass !== null).slice(-VALIDATE_WINDOW)
  return measured.length >= VALIDATE_WINDOW && measured.filter((h) => h.pass).length >= VALIDATE_PASSES
}

/** Valide les axes qui remplissent la règle ; renvoie ceux qui viennent de l'être. */
export function autoValidate(coach: CoachFile, now = Date.now()): FocusPoint[] {
  const done: FocusPoint[] = []
  for (const f of coach.focus) {
    if (!shouldValidate(f)) continue
    f.status = 'validated'
    f.closedAt = now
    done.push(f)
  }
  return done
}

/** Les résultats d'une partie tels qu'ils sont enregistrés dans les historiques des axes. */
export function resultsFromHistory(coach: CoachFile, matchId: string, lang: Lang): FocusResult[] {
  const out: FocusResult[] = []
  for (const f of coach.focus) {
    const h = f.history.find((x) => x.matchId === matchId)
    if (!h) continue
    out.push({
      focusId: f.id,
      title: f.title,
      pass: h.pass,
      value: h.value,
      target: f.check ? formatTarget(f.check, lang) : lang === 'fr' ? 'jugé par le coach' : 'coach judgement',
      ...(h.note ? { note: h.note } : {})
    })
  }
  return out
}
