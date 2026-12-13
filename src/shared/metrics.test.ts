import { describe, expect, it } from 'vitest'
import { codeToStage, evaluateCheck, formatTarget, stageCode, type MetricContext } from './metrics'
import { metrics } from '../test/games'

const ctx = (patch: Partial<MetricContext> = {}): MetricContext => ({
  metrics: metrics({ levelAt: { '2-1': 4, '3-1': 5, '3-2': 6 }, goldAt: { '4-1': 32 }, rollsByLevel: { '5': 12 } }),
  placement: 3,
  goldLeft: 7,
  rollsByRound: { '3-1': 4, '3-5': 6, '4-1': 10 },
  ...patch
})

describe('stages', () => {
  it('code et décode un stage', () => {
    expect(stageCode('4-2')).toBe(42)
    expect(stageCode('nope')).toBeNull()
    expect(codeToStage(42)).toBe('4-2')
  })
})

describe('evaluateCheck', () => {
  it('lit la valeur exacte du round', () => {
    expect(evaluateCheck(ctx(), { metric: 'level_at', param: '3-2', op: '>=', value: 6 })).toEqual({ pass: true, value: 6 })
  })

  it('prend le dernier round connu avant le stage demandé', () => {
    // pas de relevé au 3-5 : on garde celui du 3-2
    expect(evaluateCheck(ctx(), { metric: 'level_at', param: '3-5', op: '>=', value: 7 })).toEqual({ pass: false, value: 6 })
  })

  it('compte les rolls avant un stage, sans le stage lui-même', () => {
    expect(evaluateCheck(ctx(), { metric: 'rolls_before', param: '4-1', op: '<=', value: 5 })).toEqual({ pass: false, value: 10 })
  })

  it('compte 0 roll à un niveau jamais rollé', () => {
    expect(evaluateCheck(ctx(), { metric: 'rolls_at_level', param: '7', op: '<=', value: 10 })).toEqual({ pass: true, value: 0 })
  })

  it("ignore l'or restant quand on finit 1er", () => {
    expect(evaluateCheck(ctx({ placement: 1 }), { metric: 'gold_left_at_end', param: null, op: '<=', value: 5 }).pass).toBeNull()
    expect(evaluateCheck(ctx(), { metric: 'gold_left_at_end', param: null, op: '<=', value: 5 })).toEqual({ pass: false, value: 7 })
  })

  it('compte un carry 3 objets jamais fait comme raté', () => {
    expect(evaluateCheck(ctx(), { metric: 'three_item_carry_by', param: null, op: '<=', value: 42 })).toEqual({ pass: false, value: 99 })
  })

  it("n'évalue rien sans données round par round, sauf le placement", () => {
    expect(evaluateCheck(ctx({ metrics: null }), { metric: 'level_at', param: '3-2', op: '>=', value: 6 }).pass).toBeNull()
    expect(evaluateCheck(ctx({ metrics: null }), { metric: 'placement', param: null, op: '<=', value: 4 }).pass).toBe(true)
  })
})

describe('formatTarget', () => {
  it('écrit la cible lisiblement', () => {
    expect(formatTarget({ metric: 'level_at', param: '3-2', op: '>=', value: 6 }, 'fr')).toBe('Niveau au 3-2 ≥ 6')
    expect(formatTarget({ metric: 'three_item_carry_by', param: null, op: '<=', value: 42 }, 'en')).toBe('3-item carry ≤ 4-2')
  })
})
