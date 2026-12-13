/** Parties et axes synthétiques pour les tests (aucune donnée réelle de joueur). */
import type { FocusPoint, GameMetrics, GameRecord, RoundSnap } from '@shared/types'

export function metrics(patch: Partial<GameMetrics> = {}): GameMetrics {
  return {
    levelAt: {},
    goldAt: {},
    hpAt: {},
    rollsByStage: {},
    rollsByLevel: {},
    totalRolls: null,
    benchComponentsAt: {},
    threeItemCarryStage: null,
    longestWinStreak: 0,
    longestLossStreak: 0,
    ...patch
  }
}

export function round(stage: string, patch: Partial<RoundSnap> = {}): RoundSnap {
  return {
    stage,
    name: '',
    type: 'PVP',
    hpStart: 100,
    hpEnd: 100,
    gold: 0,
    level: 1,
    xp: null,
    rolls: 0,
    board: [],
    bench: [],
    opponentBoard: [],
    benchItems: [],
    shops: [],
    winChance: null,
    damage: [],
    lobby: [],
    ...patch
  }
}

export function game(matchId: string, patch: Partial<GameRecord> = {}): GameRecord {
  return {
    matchId,
    date: 0,
    queue: 1100,
    placement: 4,
    set: 'TFTSetX',
    patch: '1.1',
    level: 8,
    goldLeft: 0,
    comp: 'Test',
    hasTimeline: true,
    carries: [],
    debriefed: false,
    report: '',
    compactSummary: '',
    rounds: [],
    finalBoard: [],
    lobby: [],
    metrics: metrics(),
    ...patch
  }
}

export function focus(patch: Partial<FocusPoint> = {}): FocusPoint {
  return {
    id: 'f1',
    title: 'Niveau 6 au 3-2',
    why: '',
    how: '',
    check: { metric: 'level_at', param: '3-2', op: '>=', value: 6 },
    status: 'active',
    lesson: null,
    createdAt: 0,
    history: [],
    ...patch
  }
}
