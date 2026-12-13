import { contextBridge, ipcRenderer } from 'electron'
import type {
  AccountCheck,
  CoachEvent,
  CoachFile,
  FocusResult,
  GameRecord,
  GameSummary,
  ImportResult,
  LessonState,
  RankSnapshot,
  ReviewSession,
  RiotAccount,
  Settings,
  UpdateState
} from '../shared/types'

const invoke = <T>(channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args) as Promise<T>

/** Abonnement à un événement du processus principal ; renvoie la fonction de désabonnement. */
function on<T>(channel: string, cb: (payload: T) => void): () => void {
  const fn = (_: unknown, payload: T) => cb(payload)
  ipcRenderer.on(channel, fn)
  return (): void => {
    ipcRenderer.removeListener(channel, fn)
  }
}

/** Ce que l'interface doit faire quand de nouvelles parties arrivent toutes seules. */
export interface GamesChanged {
  result: ImportResult
  toast: boolean
}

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
  jobs: {
    cancel: (jobId: string) => invoke<void>('job:cancel', jobId)
  },
  mini: {
    open: () => invoke<void>('mini:open'),
    close: () => invoke<void>('mini:close'),
    /** ouvre la fenêtre principale, éventuellement sur une page */
    openMain: (route?: unknown) => invoke<void>('mini:openMain', route)
  },
  app: {
    info: () => invoke<{ version: string; dataDir: string }>('app:info'),
    openExternal: (url: string) => invoke<void>('app:openExternal', url),
    openDataDir: () => invoke<void>('app:openDataDir'),
    wipe: () => invoke<Settings>('app:wipe')
  },
  update: {
    check: () => invoke<UpdateState>('update:check'),
    install: () => invoke<void>('update:install')
  },
  onCoachEvent: (cb: (e: CoachEvent) => void) => on('coach:event', cb),
  onUpdate: (cb: (s: UpdateState) => void) => on('update:state', cb),
  /** nouvelles parties importées en arrière-plan */
  onGamesChanged: (cb: (e: GamesChanged) => void) => on('games:changed', cb),
  /** données modifiées (débrief, bilan…) : à recharger (mini coach) */
  onDataChanged: (cb: () => void) => on('data:changed', cb),
  onSettingsChanged: (cb: (s: Settings) => void) => on('settings:changed', cb),
  /** demande d'ouvrir une page (clic sur une notification) */
  onNavigate: (cb: (route: unknown) => void) => on('app:navigate', cb)
}

export type Api = typeof api
contextBridge.exposeInMainWorld('api', api)
