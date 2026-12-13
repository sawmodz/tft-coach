import { describe, expect, it } from 'vitest'
import { accuracy, actionsLine, lobbyRank, parseRating, roundActions } from './replay'
import { round } from '../test/games'

const unit = (id: string, stars = 1, items: string[] = []) => ({
  id,
  name: id,
  cost: 1,
  stars,
  items: items.map((i) => ({ id: i, name: i }))
})

describe('accuracy', () => {
  it('fait la moyenne des notes', () => {
    expect(accuracy([])).toBeNull()
    expect(
      accuracy([
        { stage: '2-1', rating: 'best', title: '', comment: '' },
        { stage: '2-2', rating: 'blunder', title: '', comment: '' }
      ])
    ).toBe(50)
  })

  it('refuse une note inconnue', () => {
    expect(parseRating('great')).toBe('great')
    expect(parseRating('superb')).toBeNull()
  })
})

describe('roundActions', () => {
  it('repère niveau, rolls, achats, étoiles et nouveaux objets', () => {
    const rounds = [
      round('2-1', { level: 4, board: [unit('Ahri')], bench: [unit('Ahri')] }),
      round('2-2', {
        level: 5,
        rolls: 3,
        shops: [[{ id: 'Ahri', name: 'Ahri', cost: 1, bought: true }, { id: 'Zed', name: 'Zed', cost: 2, bought: false }]],
        board: [unit('Ahri', 2, ['TFT_Item_Rabadon', 'TFT_Item_Component_Rod'])]
      })
    ]
    const a = roundActions(rounds, 1)
    expect(a.level).toEqual([4, 5])
    expect(a.rolls).toBe(3)
    expect(a.bought.map((b) => b.id)).toEqual(['Ahri'])
    expect(a.starUps.map((u) => `${u.id}${u.stars}`)).toEqual(['Ahri2'])
    expect(a.newItems.map((x) => x.item.id)).toEqual(['TFT_Item_Rabadon']) // le composant ne compte pas
    expect(actionsLine(a)).toBe('level 4→5 · 3 rolls · bought Ahri · upgraded Ahri 2★ · new items TFT_Item_Rabadon (Ahri)')
  })
})

describe('lobbyRank', () => {
  it('place le joueur selon ses PV, égalités au milieu', () => {
    const lobby = (hps: number[]) => hps.map((hp, i) => ({ name: `p${i}`, hp, level: 5, me: i === 0 }))
    expect(lobbyRank(round('3-2', { lobby: lobby([60, 80, 40, 20]) }))).toBe(2)
    expect(lobbyRank(round('1-1', { lobby: lobby([100, 100, 100, 100, 100, 100, 100, 100]) }))).toBe(4.5)
  })
})
