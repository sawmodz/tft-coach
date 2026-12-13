import type { LawId } from './laws'

export type Lang = 'fr' | 'en'
export type Effort = 'medium' | 'high' | 'xhigh'

export interface RiotAccount {
  name: string
  tag: string
  region: string // euw1, na1, kr...
}

/** Quels modèles Claude utiliser : Opus partout, Sonnet au quotidien et Opus pour les bilans, ou Sonnet partout. */
export type ModelPlan = 'opus' | 'mixed' | 'sonnet'

export interface Settings {
  lang: Lang
  account: RiotAccount | null
  goal: string // rang visé, ex. MASTER
  effort: Effort
  model: ModelPlan
  onboarded: boolean
  /** importer tout seul les nouvelles parties (au lancement et après chaque partie) */
  autoImport: boolean
  /** afficher le mini coach quand le client LoL est ouvert, entre les parties */
  miniCoach: boolean
  /** rester dans la zone de notification quand on ferme la fenêtre */
  background: boolean
  /** lancer l'app (réduite) au démarrage de Windows */
  openAtLogin: boolean
  /** recevoir les versions bêta */
  beta: boolean
  /** position du mini coach, retenue d'une fois sur l'autre */
  miniBounds?: { x: number; y: number }
  trayHintShown?: boolean
  hasApiKey: boolean // calculé : la clé ne quitte jamais le processus principal
}

export interface ItemRef {
  id: string
  name: string
}

export interface UnitSnap {
  id: string
  name: string
  cost: number | null
  stars: number | null
  items: ItemRef[]
  loc?: string
}

export interface ShopSlot {
  id: string
  name: string
  cost: number | null
  bought: boolean
}

export interface LobbyEntry {
  name: string
  hp: number | null
  level: number | null
  me: boolean
}

export interface RoundSnap {
  stage: string
  name: string
  type: string
  opponent?: string
  outcome?: string // victory | defeat | draw
  hpStart: number | null
  hpEnd: number | null
  gold: number | null
  level: number | null
  xp: string | null
  rolls: number | null
  board: UnitSnap[]
  bench: UnitSnap[]
  opponentBoard: UnitSnap[]
  benchItems: (ItemRef & { count: number })[]
  shops: ShopSlot[][]
  winChance: number | null
  damage: { name: string; dmg: number }[]
  lobby: LobbyEntry[]
  extras?: Record<string, unknown>
}

export interface GameMetrics {
  levelAt: Record<string, number | null>
  goldAt: Record<string, number | null>
  hpAt: Record<string, number | null>
  rollsByStage: Record<string, number>
  rollsByLevel: Record<string, number>
  totalRolls: number | null
  benchComponentsAt: Record<string, number | null>
  threeItemCarryStage: string | null
  longestWinStreak: number
  longestLossStreak: number
}

export interface FocusResult {
  focusId: string
  title: string
  pass: boolean | null // null = pas mesurable sur cette partie
  value: string | null
  target: string
  note?: string
}

export interface GameSummary {
  matchId: string
  date: number
  queue: number
  placement: number
  set: string
  patch: string
  level: number
  goldLeft: number
  comp: string
  hasTimeline: boolean
  carries: UnitSnap[]
  debriefed: boolean
  focusResults?: FocusResult[]
}

/** Note d'un round, façon analyse d'échecs : du coup brillant à la gaffe. */
export type MoveRating = 'brilliant' | 'great' | 'best' | 'good' | 'book' | 'inaccuracy' | 'mistake' | 'miss' | 'blunder'

export interface MoveNote {
  stage: string
  rating: MoveRating
  title: string // le coup en quelques mots
  comment: string // pourquoi c'est bon ou pas
  better?: string // le meilleur coup, quand ce n'était pas le cas
  focusId?: string // l'axe de travail concerné
  law?: LawId // la loi du jeu qui explique ce coup
}

export interface GameRecord extends GameSummary {
  report: string
  compactSummary: string
  rounds: RoundSnap[]
  finalBoard: UnitSnap[]
  lobby: { name: string; placement: number; level: number; me: boolean }[]
  metrics: GameMetrics | null
  debrief?: string
  debriefAt?: number
  /** notes round par round du dernier débrief (absentes pour les anciens débriefs) */
  moves?: MoveNote[]
  cost?: number
}

export type MetricKey =
  | 'level_at'
  | 'gold_at'
  | 'hp_at'
  | 'rolls_before'
  | 'rolls_at_level'
  | 'bench_components_at'
  | 'three_item_carry_by'
  | 'placement'
  | 'gold_left_at_end'

export interface FocusCheck {
  metric: MetricKey
  param: string | null // stage "3-2" ou niveau "5" selon la métrique
  op: '>=' | '<='
  value: number // pour three_item_carry_by : stage codé (4-2 -> 42)
}

export interface FocusHistoryEntry {
  matchId: string
  /** date de la partie (l'historique est trié dessus) */
  at?: number
  pass: boolean | null
  value: string | null
  note?: string
}

export interface FocusPoint {
  id: string
  title: string
  why: string
  how: string
  check: FocusCheck | null // null = évalué par le jugement du coach
  status: 'active' | 'validated' | 'dropped'
  lesson: string | null
  createdAt: number
  closedAt?: number
  history: FocusHistoryEntry[]
}

export interface CoachFile {
  summary: string
  playstyle: string
  strengths: string[]
  weaknesses: string[]
  focus: FocusPoint[]
  nextLesson: string | null
  assessmentDone: boolean
  updatedAt: number
  bilans: { at: number; games: number; text: string }[]
}

export interface RankSnapshot {
  at: number
  set: string
  text: string
  numeric: number | null
}

export interface QuizQuestion {
  question: string
  options: string[]
  answer: number
  explanation: string
}

export interface LessonState {
  id: string
  status: 'todo' | 'started' | 'done'
  content?: string
  quiz?: QuizQuestion[]
  score?: number
  updatedAt?: number
}

export interface ChatItem {
  role: 'coach' | 'me'
  text: string
  at: number
}

export interface ReviewSession {
  matchId: string
  display: ChatItem[]
  updatedAt: number
  cost: number
}

export type CoachEventBody =
  | { type: 'status'; message: string }
  | { type: 'text'; text: string }
  | { type: 'reset'; message: string }
  | { type: 'done'; cost: number | null; result?: unknown }
  | { type: 'error'; message: string; needKey?: boolean }

export type CoachEvent = CoachEventBody & { jobId: string }

export interface ImportResult {
  added: string[]
  skipped: number
  rank: RankSnapshot | null
  errors: string[]
  /** titres des axes que ces parties viennent de valider */
  validated: string[]
}

export interface AccountCheck {
  ok: boolean
  message?: string
  rank?: string | null
  games?: number
}

export interface UpdateState {
  status: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'none' | 'error'
  version?: string
  percent?: number
  message?: string
}
