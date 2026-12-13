/** Stockage local (JSON) dans le dossier de données de l'app. Rien ne part ailleurs. */
import { app, safeStorage } from 'electron'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import type {
  CoachFile,
  GameRecord,
  GameSummary,
  LessonState,
  RankSnapshot,
  ReviewSession,
  Settings
} from '@shared/types'

const root = () => join(app.getPath('userData'), 'data')
const dir = (...p: string[]) => {
  const d = join(root(), ...p)
  if (!existsSync(d)) mkdirSync(d, { recursive: true })
  return d
}
const safeName = (s: string) => s.replace(/[^A-Za-z0-9_.-]/g, '_')

function readJson<T>(file: string, fallback: T): T {
  try {
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf-8')) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJson(file: string, data: unknown): void {
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(data, null, 1), 'utf-8')
  renameSync(tmp, file) // écriture atomique : pas de fichier à moitié écrit en cas de crash
}

export const dataDir = () => dir()

// ----------------------------------------------------------------------------- réglages

type StoredSettings = Omit<Settings, 'hasApiKey'>
const DEFAULT_SETTINGS: StoredSettings = {
  lang: 'fr',
  account: null,
  goal: 'MASTER',
  effort: 'high',
  model: 'opus',
  onboarded: false,
  autoImport: true,
  miniCoach: true,
  background: true,
  openAtLogin: false,
  beta: false
}

export function getSettings(): Settings {
  const s = { ...DEFAULT_SETTINGS, ...readJson<Partial<StoredSettings>>(join(dir(), 'settings.json'), {}) }
  return { ...s, hasApiKey: hasApiKey() }
}

export function saveSettings(patch: Partial<StoredSettings>): Settings {
  const { hasApiKey: _ignored, ...current } = getSettings()
  writeJson(join(dir(), 'settings.json'), { ...current, ...patch })
  return getSettings()
}

// ----------------------------------------------------------------------------- clé API (chiffrée par Windows)

const secretFile = () => join(dir(), 'secret.json')

export const hasApiKey = (): boolean => existsSync(secretFile())

export async function getApiKey(): Promise<string | null> {
  const s = readJson<{ enc?: string; plain?: string }>(secretFile(), {})
  if (s.enc && (await safeStorage.isAsyncEncryptionAvailable())) {
    try {
      const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(Buffer.from(s.enc, 'base64'))
      if (shouldReEncrypt) await setApiKey(result)
      return result
    } catch {
      return null
    }
  }
  return s.plain ?? null
}

export async function setApiKey(key: string | null): Promise<void> {
  if (!key) {
    rmSync(secretFile(), { force: true })
    return
  }
  if (await safeStorage.isAsyncEncryptionAvailable()) {
    writeJson(secretFile(), { enc: (await safeStorage.encryptStringAsync(key)).toString('base64') })
  } else writeJson(secretFile(), { plain: key })
}

// ----------------------------------------------------------------------------- parties

/**
 * Chaque partie est un fichier (~150 Ko avec le round par round). La liste passe par un index
 * (games-index.json) qui ne garde que le résumé : on ne relit pas toutes les parties à chaque écran.
 * L'index est indexé par nom de fichier et recalé sur le contenu du dossier à chaque lecture.
 */
const indexFile = () => join(dir(), 'games-index.json')
const gameFile = (id: string) => `${safeName(id)}.json`

export function toSummary(g: GameRecord): GameSummary {
  const { report, compactSummary, rounds, finalBoard, lobby, metrics, debrief, moves, ...summary } = g
  return summary
}

export function listGames(): GameSummary[] {
  const d = dir('games')
  const files = readdirSync(d).filter((f) => f.endsWith('.json'))
  const index = readJson<Record<string, GameSummary>>(indexFile(), {})
  const out: Record<string, GameSummary> = {}
  let changed = false
  for (const f of files) {
    if (index[f]) out[f] = index[f]
    else {
      const g = readJson<GameRecord | null>(join(d, f), null)
      if (g) out[f] = toSummary(g)
      changed = true
    }
  }
  if (changed || Object.keys(index).length !== Object.keys(out).length) writeJson(indexFile(), out)
  return Object.values(out).sort((a, b) => b.date - a.date)
}

function updateIndex(file: string, summary: GameSummary | null): void {
  const index = readJson<Record<string, GameSummary>>(indexFile(), {})
  if (summary) index[file] = summary
  else delete index[file]
  writeJson(indexFile(), index)
}

export const getGame = (id: string): GameRecord | null => readJson(join(dir('games'), gameFile(id)), null)
export function saveGame(g: GameRecord): void {
  writeJson(join(dir('games'), gameFile(g.matchId)), g)
  updateIndex(gameFile(g.matchId), toSummary(g))
}
export const hasGame = (id: string): boolean => existsSync(join(dir('games'), gameFile(id)))
export function deleteGame(id: string): void {
  rmSync(join(dir('games'), gameFile(id)), { force: true })
  updateIndex(gameFile(id), null)
}

// ----------------------------------------------------------------------------- dossier du coach

export const EMPTY_COACH: CoachFile = {
  summary: '',
  playstyle: '',
  strengths: [],
  weaknesses: [],
  focus: [],
  nextLesson: 'economy',
  assessmentDone: false,
  updatedAt: 0,
  bilans: []
}
export const getCoach = (): CoachFile => ({ ...EMPTY_COACH, ...readJson<Partial<CoachFile>>(join(dir(), 'coach.json'), {}) })
export const saveCoach = (c: CoachFile): void => writeJson(join(dir(), 'coach.json'), { ...c, updatedAt: Date.now() })

// ----------------------------------------------------------------------------- rang

export const getRankHistory = (): RankSnapshot[] => readJson(join(dir(), 'ranks.json'), [])
/** Fusionne des relevés de rang (les nôtres + ceux de MetaTFT), triés, sans répéter un rang inchangé. */
export function addRankSnapshots(list: RankSnapshot[]): void {
  const all = [...getRankHistory()]
  for (const r of list) {
    if (!all.some((x) => x.set === r.set && x.text === r.text && Math.abs(x.at - r.at) < 10 * 60 * 1000)) all.push(r)
  }
  all.sort((a, b) => a.at - b.at)
  const out = all.filter((r, i) => i === 0 || r.text !== all[i - 1].text || r.set !== all[i - 1].set)
  writeJson(join(dir(), 'ranks.json'), out)
}

// ----------------------------------------------------------------------------- cours

export const getLessons = (): Record<string, LessonState> => readJson(join(dir(), 'lessons.json'), {})
export function saveLesson(l: LessonState): void {
  writeJson(join(dir(), 'lessons.json'), { ...getLessons(), [l.id]: { ...l, updatedAt: Date.now() } })
}

// ----------------------------------------------------------------------------- reviews (conversation complète)

interface StoredReview extends ReviewSession {
  messages: unknown[] // messages au format de l'API, rejoués tels quels
}
export const getReview = (id: string): StoredReview | null => readJson(join(dir('reviews'), `${safeName(id)}.json`), null)
export const saveReview = (r: StoredReview): void => writeJson(join(dir('reviews'), `${safeName(r.matchId)}.json`), r)
export const deleteReview = (id: string): void => rmSync(join(dir('reviews'), `${safeName(id)}.json`), { force: true })

export function wipeAll(): void {
  rmSync(root(), { recursive: true, force: true })
}
