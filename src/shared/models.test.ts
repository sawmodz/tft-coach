import { describe, expect, it } from 'vitest'
import { costOf, estimateCost, modelFor } from './models'

describe('modelFor', () => {
  it('suit le réglage', () => {
    expect(modelFor('opus', 'debrief')).toBe('claude-opus-5-5')
    expect(modelFor('sonnet', 'bilan')).toBe('claude-sonnet-5-5')
    expect(modelFor(undefined, 'debrief')).toBe('claude-opus-5-5')
  })

  it('en mode mixte, garde Opus pour les bilans', () => {
    expect(modelFor('mixed', 'debrief')).toBe('claude-sonnet-5-5')
    expect(modelFor('mixed', 'review')).toBe('claude-sonnet-5-5')
    expect(modelFor('mixed', 'assessment')).toBe('claude-opus-5-5')
    expect(modelFor('mixed', 'bilan')).toBe('claude-opus-5-5')
  })
})

describe('costOf', () => {
  it('compte entrée, sortie et cache au prix du modèle', () => {
    const usage = { input_tokens: 1_000_000, output_tokens: 100_000, cache_creation_input_tokens: 0, cache_read_input_tokens: 1_000_000 }
    expect(costOf('claude-opus-5-5', usage)).toBeCloseTo(4 + 2 + 0.2)
    expect(costOf('claude-sonnet-5-5', usage)).toBeCloseTo(2 + 1 + 0.1)
    expect(costOf('claude-opus-5-5', { cache_creation_input_tokens: 1_000_000 })).toBeCloseTo(5)
    expect(costOf('claude-opus-5-5', null)).toBe(0)
  })
})

describe('estimateCost', () => {
  it('divise les estimations par deux avec Sonnet', () => {
    expect(estimateCost('opus', 'debrief')).toBeCloseTo(0.4)
    expect(estimateCost('sonnet', 'debrief')).toBeCloseTo(0.2)
    expect(estimateCost('opus', 'debrief', { lite: true })).toBeCloseTo(0.15)
    expect(estimateCost('mixed', 'bilan')).toBeCloseTo(0.4)
  })
})
