import { readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { app } from 'electron'
import { game, round } from '../test/games'
import * as store from './store'

vi.mock('electron', () => import('../test/electron'))

afterAll(() => rmSync(app.getPath('userData'), { recursive: true, force: true }))
beforeEach(() => store.wipeAll())

describe('index des parties', () => {
  it('liste les résumés, sans le round par round, de la plus récente à la plus ancienne', () => {
    store.saveGame(game('EUW1_1', { date: 10, rounds: [round('2-1')], report: 'long' }))
    store.saveGame(game('EUW1_2', { date: 20 }))
    const list = store.listGames()
    expect(list.map((g) => g.matchId)).toEqual(['EUW1_2', 'EUW1_1'])
    expect(list[0]).not.toHaveProperty('rounds')
    expect(list[0]).not.toHaveProperty('report')
    expect(readdirSync(store.dataDir())).toContain('games-index.json')
  })

  it("se met à jour quand une partie change ou disparaît", () => {
    store.saveGame(game('EUW1_1', { date: 10 }))
    store.saveGame({ ...game('EUW1_1', { date: 10 }), debriefed: true })
    expect(store.listGames()[0].debriefed).toBe(true)
    store.deleteGame('EUW1_1')
    expect(store.listGames()).toEqual([])
  })

  it('se recale sur le dossier si des fichiers sont ajoutés ou supprimés à la main', () => {
    store.saveGame(game('EUW1_1', { date: 10 }))
    store.saveGame(game('EUW1_2', { date: 20 }))
    const games = join(store.dataDir(), 'games')
    rmSync(join(games, 'EUW1_1.json'))
    writeFileSync(join(games, 'EUW1_3.json'), JSON.stringify(game('EUW1_3', { date: 30 })))
    expect(store.listGames().map((g) => g.matchId)).toEqual(['EUW1_3', 'EUW1_2'])
  })

  it("reconstruit l'index s'il est absent ou illisible", () => {
    store.saveGame(game('EUW1_1', { date: 10 }))
    writeFileSync(join(store.dataDir(), 'games-index.json'), '{oops')
    expect(store.listGames().map((g) => g.matchId)).toEqual(['EUW1_1'])
  })
})
