import { describe, expect, it } from 'vitest'
import { compareFacts, compareText, compareWithWinner, firstLevel, pointAt } from './compare'
import { LAW_IDS, LAWS, lawById } from './laws'
import { game, round } from '../test/games'

const lobby = (me: [number, number], winner: [number, number], other: [number, number] = [50, 6]) => [
  { name: 'Moi', hp: me[0], level: me[1], me: true },
  { name: 'Gagnant', hp: winner[0], level: winner[1], me: false },
  { name: 'Autre', hp: other[0], level: other[1], me: false }
]

const placements = (mePlace: number) =>
  [
    { name: 'Gagnant', placement: mePlace === 1 ? 2 : 1, level: 9, me: false },
    { name: 'Autre', placement: 3, level: 8, me: false },
    { name: 'Moi', placement: mePlace, level: 8, me: true }
  ]

const sample = (mePlace = 6) =>
  game('m1', {
    placement: mePlace,
    lobby: placements(mePlace),
    rounds: [
      round('3-2', { gold: 50, lobby: lobby([74, 6], [54, 6]) }),
      round('4-1', { gold: 51, lobby: lobby([44, 7], [26, 7]) }),
      round('4-2', { gold: 38, lobby: lobby([44, 8], [26, 8]) }),
      round('4-5', { gold: 30, lobby: lobby([22, 8], [13, 9]) }),
      round('4-7', { gold: 4, lobby: lobby([-2, 9], [13, 9]) })
    ]
  })

describe('compareWithWinner', () => {
  it('suit le 1er round après round', () => {
    const c = compareWithWinner(sample())!
    expect(c.ref).toEqual({ name: 'Gagnant', placement: 1 })
    expect(c.points.map((p) => p.ref.hp)).toEqual([54, 26, 26, 13, 13])
    // round('4-1') a hpStart 100 par défaut : c'est la valeur du round qui compte pour toi
    expect(c.points[1]).toEqual({ stage: '4-1', gold: 51, me: { hp: 44, hpStart: 100, level: 7 }, ref: { hp: 26, hpStart: 54, level: 7 } })
    expect(c.points[0].ref.hpStart).toBe(54)
  })

  it('compare au 2e quand tu as gagné', () => {
    expect(compareWithWinner(sample(1))!.ref).toEqual({ name: 'Gagnant', placement: 2 })
  })

  it('reconnaît le joueur malgré la casse et les espaces', () => {
    const g = sample()
    g.lobby[0].name = ' gagnant '
    expect(compareWithWinner(g)!.points[0].ref.hp).toBe(54)
  })

  it('renonce si le joueur est introuvable dans les rounds', () => {
    const g = sample()
    g.lobby[0].name = 'Inconnu'
    expect(compareWithWinner(g)).toBeNull()
    expect(compareWithWinner({ ...sample(), rounds: [] })).toBeNull()
  })
})

describe('compareFacts', () => {
  it('résume 4-1, le niveau 8 et les PV perdus ensuite', () => {
    const g = sample()
    g.rounds.forEach((r) => (r.hpStart = null))
    const f = compareFacts(compareWithWinner(g)!)
    // au début de 4-1 : les PV de la fin de 3-2
    expect(f.at41?.me.hpStart).toBe(74)
    expect(f.at41?.ref.hpStart).toBe(54)
    expect(f.level8).toEqual({ me: '4-2', ref: '4-2' })
    // éliminé à -2 : on compte jusqu'à 0
    expect(f.lostAfter41).toEqual({ me: 74, ref: 41, until: '4-7' })
  })

  it('prend le dernier round joué avant le round demandé', () => {
    const c = compareWithWinner(sample())!
    expect(pointAt(c, '4-4')?.stage).toBe('4-2')
    expect(pointAt(c, '2-1')).toBeNull()
    expect(firstLevel(c, 'ref', 9)).toBe('4-5')
    expect(firstLevel(c, 'me', 10)).toBeNull()
  })
})

describe('compareText', () => {
  it('donne au coach une ligne par round', () => {
    const text = compareText(compareWithWinner(sample()), 6)
    expect(text).toContain('vs the winner: Gagnant')
    expect(text).toContain('- 4-1: you 100→44HP lvl7 51g · winner 54→26HP lvl7')
    expect(compareText(null, 6)).toBe('')
  })
})

describe('laws', () => {
  it('a un texte complet dans les deux langues', () => {
    expect(new Set(LAW_IDS).size).toBe(LAWS.length)
    for (const l of LAWS) {
      for (const lang of ['fr', 'en'] as const) {
        expect(l.title[lang]).toBeTruthy()
        expect(l.idea[lang]).toBeTruthy()
        expect(l.body[lang]).toBeTruthy()
        expect(l.rules[lang].length).toBeGreaterThan(0)
      }
      expect(l.coach).toBeTruthy()
    }
    expect(lawById('gold')?.id).toBe('gold')
    expect(lawById('nope')).toBeUndefined()
  })
})
