/**
 * Tient l'historique des axes mesurables à jour avec toutes les parties importées, débriefées ou non.
 * Aucune IA : les chiffres viennent des parties. Appelé après chaque import (et une fois au lancement).
 */
import { autoValidate, countsFor, measureFocus, recordResult, resultsFromHistory } from '@shared/focus'
import type { FocusPoint, Lang } from '@shared/types'
import * as store from './store'

export function syncFocus(lang: Lang): { validated: FocusPoint[] } {
  const coach = store.getCoach()
  const games = [...store.listGames()].reverse() // de la plus ancienne à la plus récente
  const dates = new Map(games.map((g) => [g.matchId, g.date]))
  const touched = new Set<string>()
  let changed = false

  for (const f of coach.focus) {
    // les entrées d'avant cette version n'ont pas de date : on la retrouve
    for (const h of f.history) {
      if (h.at === undefined && dates.has(h.matchId)) {
        h.at = dates.get(h.matchId)
        changed = true
      }
    }
    if (f.history.some((h, i) => i > 0 && (h.at ?? 0) < (f.history[i - 1].at ?? 0))) {
      f.history.sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
      changed = true
    }
    if (f.status !== 'active' || !f.check) continue
    const known = new Set(f.history.map((h) => h.matchId))
    for (const s of games) {
      if (known.has(s.matchId) || !countsFor(f, s.date)) continue
      const g = store.getGame(s.matchId)
      if (!g) continue
      const [r] = measureFocus(g, [f], lang)
      recordResult(f, { matchId: g.matchId, at: g.date, pass: r.pass, value: r.value })
      touched.add(g.matchId)
      changed = true
    }
  }

  const validated = autoValidate(coach)
  if (changed || validated.length) store.saveCoach(coach)

  // les parties pas encore débriefées affichent les résultats enregistrés pour elles
  for (const id of touched) {
    const g = store.getGame(id)
    if (g && !g.debriefed) store.saveGame({ ...g, focusResults: resultsFromHistory(coach, id, lang) })
  }
  return { validated }
}
