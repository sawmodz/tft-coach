/** Les modèles Claude utilisables, leur prix, et l'estimation du coût de chaque action. */
import type { ModelPlan } from './types'

/** Prix en $ par million de tokens (tarifs Anthropic). */
export const MODELS = {
  'claude-opus-5-5': { name: 'Claude Opus 5.5', input: 4, output: 20, cacheRead: 0.2 },
  'claude-sonnet-5-5': { name: 'Claude Sonnet 5.5', input: 2, output: 10, cacheRead: 0.1 }
} as const

export type ModelId = keyof typeof MODELS
export type TaskKind = 'debrief' | 'review' | 'lesson' | 'assessment' | 'bilan'

export const MODEL_PLANS: ModelPlan[] = ['opus', 'mixed', 'sonnet']

/** Le modèle d'une action selon le réglage : en mode mixte, Opus garde les bilans (moins fréquents, plus structurants). */
export function modelFor(plan: ModelPlan | undefined, task: TaskKind): ModelId {
  if (plan === 'sonnet') return 'claude-sonnet-5-5'
  if (plan === 'mixed') return task === 'assessment' || task === 'bilan' ? 'claude-opus-5-5' : 'claude-sonnet-5-5'
  return 'claude-opus-5-5'
}

interface Usage {
  input_tokens?: number | null
  output_tokens?: number | null
  cache_creation_input_tokens?: number | null
  cache_read_input_tokens?: number | null
}

/** Coût réel d'un appel, d'après l'usage renvoyé par l'API (écriture en cache : 1,25 × le prix d'entrée). */
export function costOf(model: ModelId, usage: Usage | null | undefined): number {
  if (!usage) return 0
  const p = MODELS[model] ?? MODELS['claude-opus-5-5']
  const input =
    (usage.input_tokens ?? 0) * p.input +
    (usage.cache_creation_input_tokens ?? 0) * p.input * 1.25 +
    (usage.cache_read_input_tokens ?? 0) * p.cacheRead
  return (input + (usage.output_tokens ?? 0) * p.output) / 1_000_000
}

/** Ordres de grandeur mesurés avec Claude Opus 5.5 (profondeur « approfondie »). */
const OPUS_ESTIMATE: Record<TaskKind, number> = { debrief: 0.4, review: 1, lesson: 0.25, assessment: 0.4, bilan: 0.4 }
const OPUS_DEBRIEF_LITE = 0.15 // sans données round par round

/** Coût estimé d'une action, affiché avant de la lancer. */
export function estimateCost(plan: ModelPlan | undefined, task: TaskKind, opts: { lite?: boolean } = {}): number {
  const base = task === 'debrief' && opts.lite ? OPUS_DEBRIEF_LITE : OPUS_ESTIMATE[task]
  const m = MODELS[modelFor(plan, task)]
  return base * (m.output / MODELS['claude-opus-5-5'].output)
}
