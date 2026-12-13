import { describe, expect, it } from 'vitest'
import { autoValidate, countsFor, measureFocus, recordResult, resultsFromHistory, shouldValidate } from './focus'
import { EMPTY } from '../test/coach'
import { focus, game, metrics, round } from '../test/games'

const entries = (passes: (boolean | null)[]) => passes.map((pass, i) => ({ matchId: `m${i}`, at: i, pass, value: null }))

describe('measureFocus', () => {
  it('mesure un axe chiffré et laisse les axes jugés au coach', () => {
    const g = game('m', { metrics: metrics({ levelAt: { '3-2': 5 } }), rounds: [round('3-2', { rolls: 3 })] })
    const [measured, judged] = measureFocus(g, [focus(), focus({ id: 'f2', check: null })], 'fr')
    expect(measured).toMatchObject({ focusId: 'f1', pass: false, value: '5', target: 'Niveau au 3-2 ≥ 6' })
    expect(judged).toMatchObject({ focusId: 'f2', pass: null, target: 'jugé par le coach' })
  })
})

describe('countsFor', () => {
  it("ne compte que les parties jouées après la création de l'axe", () => {
    const f = focus({ createdAt: 1000 })
    expect(countsFor(f, 999)).toBe(false)
    expect(countsFor(f, 1000)).toBe(true)
  })
})

describe('recordResult', () => {
  it("trie l'historique par date de partie", () => {
    const f = focus()
    recordResult(f, { matchId: 'b', at: 20, pass: true, value: '6' })
    recordResult(f, { matchId: 'a', at: 10, pass: false, value: '5' })
    expect(f.history.map((h) => h.matchId)).toEqual(['a', 'b'])
  })

  it('met à jour une partie déjà notée sans perdre la note du coach', () => {
    const f = focus({ history: [{ matchId: 'a', at: 10, pass: false, value: '5', note: 'trop tard' }] })
    recordResult(f, { matchId: 'a', at: 10, pass: true, value: '6' })
    expect(f.history).toEqual([{ matchId: 'a', at: 10, pass: true, value: '6', note: 'trop tard' }])
  })
})

describe('validation', () => {
  it('valide à 4 réussites sur les 5 dernières parties mesurées', () => {
    expect(shouldValidate(focus({ history: entries([true, true, false, true, true]) }))).toBe(true)
    expect(shouldValidate(focus({ history: entries([true, false, false, true, true]) }))).toBe(false)
  })

  it('ignore les parties non mesurables', () => {
    expect(shouldValidate(focus({ history: entries([true, null, true, true, null, true]) }))).toBe(false) // 4 mesurées seulement
    expect(shouldValidate(focus({ history: entries([true, null, true, false, true, true]) }))).toBe(true)
  })

  it('ne regarde que les 5 dernières', () => {
    expect(shouldValidate(focus({ history: entries([true, true, true, true, false, false, true, true, true]) }))).toBe(false)
  })

  it('laisse au coach les axes jugés et ceux déjà fermés', () => {
    expect(shouldValidate(focus({ check: null, history: entries([true, true, true, true, true]) }))).toBe(false)
    expect(shouldValidate(focus({ status: 'dropped', history: entries([true, true, true, true, true]) }))).toBe(false)
  })

  it('autoValidate ferme les axes atteints', () => {
    const coach = { ...EMPTY(), focus: [focus({ history: entries([true, true, true, true, true]) }), focus({ id: 'f2' })] }
    const done = autoValidate(coach, 123)
    expect(done.map((f) => f.id)).toEqual(['f1'])
    expect(coach.focus[0]).toMatchObject({ status: 'validated', closedAt: 123 })
    expect(coach.focus[1].status).toBe('active')
  })
})

describe('resultsFromHistory', () => {
  it("rend les résultats enregistrés d'une partie, axes fermés compris", () => {
    const coach = {
      ...EMPTY(),
      focus: [
        focus({ history: [{ matchId: 'g', at: 1, pass: true, value: '6' }] }),
        focus({ id: 'f2', status: 'validated', check: null, history: [{ matchId: 'g', at: 1, pass: false, value: null, note: 'non' }] }),
        focus({ id: 'f3' })
      ]
    }
    expect(resultsFromHistory(coach, 'g', 'en')).toEqual([
      { focusId: 'f1', title: 'Niveau 6 au 3-2', pass: true, value: '6', target: 'Level at 3-2 ≥ 6' },
      { focusId: 'f2', title: 'Niveau 6 au 3-2', pass: false, value: null, target: 'coach judgement', note: 'non' }
    ])
  })
})
