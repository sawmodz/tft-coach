/**
 * Lecture du format MetaTFT. Les données sont synthétiques et réduites au strict nécessaire :
 * mêmes noms de champs que les JSON publics de MetaTFT, aucun vrai joueur.
 */
import { describe, expect, it, vi } from 'vitest'
import { buildRounds, cleanDesc, computeMetrics, Names, parseMatchLink, parseRiotId, rankFromProfile } from './metatft'

vi.mock('electron', () => import('../test/electron'))

describe('identifiants', () => {
  it('lit un Riot ID', () => {
    expect(parseRiotId('Joueur Test #EUW')).toEqual({ name: 'Joueur Test', tag: 'EUW' })
    expect(parseRiotId('sans tag')).toBeNull()
  })

  it('lit un lien de partie MetaTFT', () => {
    expect(parseMatchLink('https://www.metatft.com/player/euw1/Joueur%20Test-EUW?match=EUW1_42')).toEqual({
      account: { region: 'euw1', name: 'Joueur Test', tag: 'EUW' },
      matchId: 'EUW1_42'
    })
    expect(parseMatchLink('metatft.com/player/EUW1/A-B-C1?match=EUW1_1')?.account).toEqual({ region: 'euw1', name: 'A-B', tag: 'C1' })
    expect(parseMatchLink('https://example.com/player/euw1/A-B?match=1')).toBeNull()
    expect(parseMatchLink('https://www.metatft.com/player/euw1/A-B')).toBeNull()
  })
})

describe('rankFromProfile', () => {
  it('prend le rang le plus récent du set en cours', () => {
    const profile = {
      ranked_rating_changes: [
        { queue_id: 1100, tft_set_name: 'TFTSetX', rating_text: 'GOLD IV 10 LP', created_timestamp: '2026-01-01T10:00:00' },
        { queue_id: 1100, tft_set_name: 'TFTSetW', rating_text: 'MASTER 0 LP', created_timestamp: '2026-01-03T10:00:00' }
      ],
      ranked: { rating_text: 'GOLD III 20 LP', timestamp: '2026-01-02T10:00:00' }
    }
    expect(rankFromProfile(profile, 'TFTSetX')).toMatchObject({ text: 'GOLD III 20 LP', at: Date.parse('2026-01-02T10:00:00Z') })
  })

  it("se rabat sur l'historique des sets, sinon rien", () => {
    expect(rankFromProfile({ rating_history: { TFTSetX: { '1100': { rating_text: 'SILVER I 0 LP' } } } }, 'TFTSetX')?.text).toBe('SILVER I 0 LP')
    expect(rankFromProfile({}, 'TFTSetX')).toBeNull()
  })
})

describe('cleanDesc', () => {
  it('remplace les valeurs du set et retire le balisage', () => {
    const text = 'Gagne <TFTCurveTable row="Gold" column="2"/> or et <b>+<TFTCurveTable row="Bonus" format="percent"/></b> de dégâts.<br>{x}'
    expect(cleanDesc(text, { Gold: [[1, 2], [2, 4]], Bonus: [0.155] })).toBe('Gagne 4 or et +15.5% de dégâts.')
    expect(cleanDesc(null, null)).toBe('')
  })
})

describe('rounds et métriques', () => {
  const names = new Names({
    units: [
      { apiName: 'TFTX_Ahri', name: 'Ahri', cost: 1, traits: ['Mage'] },
      { apiName: 'TFTX_Zed', name: 'Zed', cost: 2, traits: ['Ninja'] }
    ],
    items: [
      { apiName: 'TFT_Item_Component_Rod', name: 'Baguette' },
      { apiName: 'TFT_Item_Rabadon', name: 'Coiffe' }
    ]
  })
  const stage = (s: string, patch: Record<string, unknown>) => ({
    match_info: { round_type: { stage: s, name: '', type: 'PVP' }, round_outcome: { Moi: { outcome: patch.outcome } } },
    me: { health: patch.hp, gold: patch.gold, xp: { level: patch.level, current_xp: 2, xp_max: 10 } },
    metrics: { culm_rerolls: patch.culm },
    matchup_boards: { player_board: [{ unit: 'TFTX_Ahri', tier: 2, items: ['TFT_Item_Rabadon'], loc: '0,0' }] },
    item_bench: [{ summoner: 'Moi', bench_items: [{ name: 'TFT_Item_Component_Rod', count: 2 }] }],
    shops: [{ shop_pieces: { a: { name: 'TFTX_Zed', bought: true }, b: { name: 'TFTX_Ahri' } } }],
    roster: { player_status: { Moi: { health: patch.hp, xp: patch.level }, Autre: { health: 50, xp: 5 } } }
  })
  const rounds = buildRounds(
    names,
    [
      stage('3-1', { hp: 80, gold: 30, level: 5, culm: 4, outcome: 'victory' }),
      stage('3-2', { hp: 76, gold: 22, level: 6, culm: 10, outcome: 'victory' }),
      stage('3-3', { hp: 60, gold: 10, level: 6, culm: 10, outcome: 'defeat' })
    ],
    'Moi'
  )

  it('reconstruit chaque round avec des noms lisibles', () => {
    expect(rounds.map((r) => [r.stage, r.level, r.gold, r.rolls])).toEqual([
      ['3-1', 5, 30, 4],
      ['3-2', 6, 22, 6],
      ['3-3', 6, 10, 0]
    ])
    expect(rounds[0].board[0]).toMatchObject({ name: 'Ahri', cost: 1, stars: 2, items: [{ id: 'TFT_Item_Rabadon', name: 'Coiffe' }] })
    expect(rounds[0].shops[0]).toEqual([
      { id: 'TFTX_Zed', name: 'Zed', cost: 2, bought: true },
      { id: 'TFTX_Ahri', name: 'Ahri', cost: 1, bought: false }
    ])
    expect(rounds[0].lobby.map((l) => [l.name, l.me])).toEqual([
      ['Moi', true],
      ['Autre', false]
    ])
  })

  it('en tire les métriques des axes', () => {
    const m = computeMetrics(rounds, { rerolls: [{ level: 5, rolls: 4 }, { level: 6, rolls: 6 }], first_3_item_carry: { stage: 42 } })
    expect(m.levelAt['3-2']).toBe(6)
    expect(m.goldAt['3-1']).toBe(30)
    expect(m.benchComponentsAt['3-1']).toBe(2)
    expect(m.rollsByStage['3']).toBe(10)
    expect(m.totalRolls).toBe(10)
    expect(m.threeItemCarryStage).toBe(42)
    expect([m.longestWinStreak, m.longestLossStreak]).toEqual([2, 1])
  })
})
