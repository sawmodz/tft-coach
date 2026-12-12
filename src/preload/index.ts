import { contextBridge, ipcRenderer } from 'electron'
import type {
  AccountCheck,
  CoachEvent,
  CoachFile,
  FocusResult,
  GameRecord,
  GameSummary,
  LessonState,
  RankSnapshot,
  ReviewSession,
  RiotAccount,
  Settings,
  UpdateState
} from '../shared/types'

const invoke = <T>(channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args) as Promise<T>

const api = {
  settings: {
    get: () => invoke<Settings>('settings:get'),
    set: (patch: Partial<Settings>) => invoke<Settings>('settings:set', patch)
  },
  key: {
    set: (key: string) => invoke<{ ok: boolean; message?: string }>('key:set', key),
    clear: () => invoke<void>('key:clear')
  },
  account: {
    check: (acc: RiotAccount) => invoke<AccountCheck>('account:check', acc)
  },
  games: {
    list: () => invoke<GameSummary[]>('games:list'),
    get: (id: string) => invoke<GameRecord | null>('games:get', id),
    remove: (id: string) => invoke<void>('games:delete', id),
    import: () => invoke<string>('games:import'),
    addByLink: (link: string) => invoke<string>('games:addByLink', link)
  },
  coach: {
    get: () => invoke<CoachFile>('coach:get'),
    focusPreview: (id: string) => invoke<FocusResult[]>('coach:focusPreview', id),
    debrief: (id: string) => invoke<string>('coach:debrief', id),
    assess: () => invoke<string>('coach:assess'),
    bilan: () => invoke<string>('coach:bilan')
  },
  lessons: {
    list: () => invoke<Record<string, LessonState>>('lessons:list'),
    generate: (id: string) => invoke<string>('lessons:generate', id),
    quizDone: (id: string, score: number) => invoke<Record<string, LessonState>>('lessons:quizDone', id, score)
  },
  review: {
    get: (id: string) => invoke<ReviewSession | null>('review:get', id),
    send: (id: string, text: string | null) => invoke<string>('review:send', id, text),
    reset: (id: string) => invoke<void>('review:reset', id)
  },
  rank: {
    history: () => invoke<RankSnapshot[]>('rank:history')
  },
  app: {
    info: () => invoke<{ version: string; dataDir: string; model: string }>('app:info'),
    openExternal: (url: string) => invoke<void>('app:openExternal', url),
    openDataDir: () => invoke<void>('app:openDataDir'),
    wipe: () => invoke<Settings>('app:wipe')
  },
  update: {
    check: () => invoke<UpdateState>('update:check'),
    install: () => invoke<void>('update:install')
  },
  onCoachEvent: (cb: (e: CoachEvent) => void) => {
    const fn = (_: unknown, e: CoachEvent) => cb(e)
    ipcRenderer.on('coach:event', fn)
    return (): void => {
      ipcRenderer.removeListener('coach:event', fn)
    }
  },
  onUpdate: (cb: (s: UpdateState) => void) => {
    const fn = (_: unknown, s: UpdateState) => cb(s)
    ipcRenderer.on('update:state', fn)
    return (): void => {
      ipcRenderer.removeListener('update:state', fn)
    }
  }
}

export type Api = typeof api
contextBridge.exposeInMainWorld('api', api)
