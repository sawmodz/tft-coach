/** Petit état global de l'interface : réglages, navigation, notifications. */
import { useSyncExternalStore } from 'react'
import type { Settings } from '@shared/types'

export type Route =
  | { page: 'home' }
  | { page: 'games' }
  | { page: 'game'; id: string }
  | { page: 'review'; id: string }
  | { page: 'replay'; id: string; stage?: string }
  | { page: 'lessons' }
  | { page: 'lesson'; id: string }
  | { page: 'progress' }
  | { page: 'settings' }

export interface Toast {
  id: number
  text: string
  tone: 'good' | 'bad' | 'info'
}

interface UiState {
  settings: Settings | null
  route: Route
  history: Route[]
  toasts: Toast[]
  /** incrémenté quand les données changent (import, débrief…) pour recharger les pages */
  dataVersion: number
}

let state: UiState = { settings: null, route: { page: 'home' }, history: [], toasts: [], dataVersion: 0 }
const listeners = new Set<() => void>()
const set = (patch: Partial<UiState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export const useUi = <T,>(sel: (s: UiState) => T): T =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => sel(state)
  )

export const ui = {
  get: () => state,
  setSettings: (settings: Settings) => set({ settings }),
  go: (route: Route) => {
    set({ route, history: [...state.history, state.route].slice(-30) })
    document.getElementById('main-scroll')?.scrollTo({ top: 0 })
  },
  back: () => {
    const prev = state.history[state.history.length - 1]
    if (prev) set({ route: prev, history: state.history.slice(0, -1) })
    else set({ route: { page: 'home' } })
  },
  toast: (text: string, tone: Toast['tone'] = 'info') => {
    const id = Date.now() + Math.random()
    set({ toasts: [...state.toasts, { id, text, tone }] })
    setTimeout(() => set({ toasts: state.toasts.filter((t) => t.id !== id) }), 4500)
  },
  bump: () => set({ dataVersion: state.dataVersion + 1 })
}
