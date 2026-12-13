import { rmSync } from 'node:fs'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { app } from 'electron'
import { EMPTY } from '../test/coach'
import { focus, game, metrics } from '../test/games'
import { syncFocus } from './focus'
import * as store from './store'

vi.mock('electron', () => import('../test/electron'))

afterAll(() => rmSync(app.getPath('userData'), { recursive: true, force: true }))
beforeEach(() => store.wipeAll())

const played = (id: string, date: number, level: number, patch = {}) =>
  store.saveGame(game(id, { date, metrics: metrics({ levelAt: { '3-2': level } }), ...patch }))

describe('syncFocus', () => {
  it('note chaque partie jouée depuis la création de l’axe, sans débrief', () => {
    store.saveCoach({ ...EMPTY(), focus: [focus({ createdAt: 1000 })] })
    played('old', 500, 6)
    played('a', 1100, 6)
    played('b', 1200, 5)

    syncFocus('fr')
    const f = store.getCoach().focus[0]
    expect(f.history.map((h) => [h.matchId, h.pass])).toEqual([
      ['a', true],
      ['b', false]
    ])
    expect(store.getGame('b')!.focusResults).toMatchObject([{ focusId: 'f1', pass: false, value: '5' }])
    expect(store.getGame('old')!.focusResults).toBeUndefined()
  })

  it('valide l’axe à 4 réussites sur 5, et ne compte pas deux fois', () => {
    store.saveCoach({ ...EMPTY(), focus: [focus()] })
    ;[6, 6, 5, 6, 7].forEach((lvl, i) => played(`g${i}`, 100 + i, lvl))

    expect(syncFocus('fr').validated.map((f) => f.id)).toEqual(['f1'])
    expect(syncFocus('fr').validated).toEqual([])
    const f = store.getCoach().focus[0]
    expect(f.status).toBe('validated')
    expect(f.history).toHaveLength(5)
  })

  it('ne touche pas aux résultats d’une partie déjà débriefée', () => {
    store.saveCoach({ ...EMPTY(), focus: [focus()] })
    played('d', 100, 5, { debriefed: true, focusResults: [] })
    syncFocus('fr')
    expect(store.getGame('d')!.focusResults).toEqual([])
    expect(store.getCoach().focus[0].history).toHaveLength(1)
  })

  it('date les anciennes entrées et les remet dans l’ordre', () => {
    played('a', 100, 6)
    played('b', 200, 6)
    store.saveCoach({
      ...EMPTY(),
      focus: [
        focus({
          check: null,
          history: [
            { matchId: 'b', pass: true, value: null },
            { matchId: 'a', pass: false, value: null }
          ]
        })
      ]
    })
    syncFocus('fr')
    expect(store.getCoach().focus[0].history.map((h) => [h.matchId, h.at])).toEqual([
      ['a', 100],
      ['b', 200]
    ])
  })
})
