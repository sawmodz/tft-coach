/**
 * Suivi des tâches longues (import, débrief, cours, review) lancées dans le processus principal.
 * Les événements arrivent en streaming ; l'état survit aux changements de page.
 */
import { useSyncExternalStore } from 'react'
import type { CoachEvent } from '@shared/types'

export interface JobState {
  id: string
  key: string
  text: string
  status: string | null
  done: boolean
  error: { message: string; needKey?: boolean } | null
  cost: number | null
  result?: unknown
}

const jobs = new Map<string, JobState>()
const byKey = new Map<string, string>()
const early = new Map<string, CoachEvent[]>()
const listeners = new Set<() => void>()
let started = false

const notify = () => listeners.forEach((l) => l())

function apply(j: JobState, e: CoachEvent): JobState {
  switch (e.type) {
    case 'status':
      return { ...j, status: e.message }
    case 'text':
      return { ...j, text: j.text + e.text }
    case 'reset':
      return { ...j, text: '', status: e.message }
    case 'done':
      return { ...j, done: true, cost: e.cost, result: e.result }
    case 'error':
      return { ...j, done: true, error: { message: e.message, needKey: e.needKey } }
  }
  return j
}

function listen() {
  if (started) return
  started = true
  window.api.onCoachEvent((e) => {
    const j = jobs.get(e.jobId)
    if (!j) {
      // l'événement arrive avant que l'appel ait renvoyé l'identifiant : on le garde de côté
      early.set(e.jobId, [...(early.get(e.jobId) ?? []), e])
      return
    }
    jobs.set(e.jobId, apply(j, e))
    notify()
  })
}

/** Lance une tâche identifiée par une clé (ex. "debrief:EUW1_123"). */
export async function runJob(key: string, start: () => Promise<string>): Promise<void> {
  listen()
  const current = byKey.get(key)
  if (current && !jobs.get(current)?.done) return // déjà en cours
  let id: string
  try {
    id = await start()
  } catch (err) {
    id = `local-${Date.now()}`
    jobs.set(id, { id, key, text: '', status: null, done: true, error: { message: (err as Error).message }, cost: null })
    byKey.set(key, id)
    notify()
    return
  }
  let j: JobState = { id, key, text: '', status: null, done: false, error: null, cost: null }
  for (const e of early.get(id) ?? []) j = apply(j, e)
  early.delete(id)
  jobs.set(id, j)
  byKey.set(key, id)
  notify()
}

export function clearJob(key: string) {
  const id = byKey.get(key)
  if (id) jobs.delete(id)
  byKey.delete(key)
  notify()
}

const subscribe = (l: () => void) => {
  listen()
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useJob(key: string | null): JobState | null {
  return useSyncExternalStore(subscribe, () => (key ? jobs.get(byKey.get(key) ?? '') ?? null : null))
}

export const isRunning = (j: JobState | null) => !!j && !j.done
