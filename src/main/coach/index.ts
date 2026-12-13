import Anthropic from '@anthropic-ai/sdk'
import { compareText, compareWithWinner } from '@shared/compare'
import { CURRICULUM, lessonById } from '@shared/curriculum'
import { autoValidate, countsFor, measureFocus, recordResult } from '@shared/focus'
import { lawById } from '@shared/laws'
import { formatTarget, METRIC_KEYS } from '@shared/metrics'
import { costOf, modelFor, type ModelId, type TaskKind } from '@shared/models'
import { actionsLine, lobbyRank, parseRating, roundActions } from '@shared/replay'
import type {
  CoachEventBody,
  CoachFile,
  FocusCheck,
  FocusPoint,
  FocusResult,
  GameRecord,
  Lang,
  MetricKey,
  MoveNote,
  QuizQuestion,
  Settings
} from '@shared/types'
import * as store from '../store'
import { DEBRIEF_TOOL, QUIZ_TOOL, SYSTEM, UPDATE_TOOL } from './prompts'

const FALLBACK_BETA = 'server-side-fallback-2026-07-01'

type Emit = (e: CoachEventBody) => void

export class CoachError extends Error {
  constructor(message: string, public needKey = false) {
    super(message)
  }
}

// ----------------------------------------------------------------------------- client et erreurs

async function client(): Promise<Anthropic> {
  const key = await store.getApiKey()
  if (!key) throw new CoachError('NO_KEY', true)
  return new Anthropic({ apiKey: key })
}

export async function validateKey(key: string): Promise<{ ok: boolean; message?: string }> {
  try {
    await new Anthropic({ apiKey: key, maxRetries: 1 }).models.list({ limit: 1 })
    return { ok: true }
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return { ok: false, message: 'INVALID_KEY' }
    if (e instanceof Anthropic.PermissionDeniedError) return { ok: false, message: 'PERMISSION' }
    if (e instanceof Anthropic.APIConnectionError) return { ok: false, message: 'NETWORK' }
    if (e instanceof Anthropic.APIError) return { ok: false, message: e.message }
    return { ok: false, message: (e as Error).message }
  }
}

/** Codes d'erreur traduits dans l'interface. */
export function errorCode(e: unknown, signal?: AbortSignal): { message: string; needKey?: boolean } {
  if (signal?.aborted || e instanceof Anthropic.APIUserAbortError) return { message: 'CANCELLED' }
  if (e instanceof CoachError) return { message: e.message, needKey: e.needKey }
  if (e instanceof Anthropic.AuthenticationError) return { message: 'INVALID_KEY', needKey: true }
  if (e instanceof Anthropic.PermissionDeniedError) return { message: 'PERMISSION' }
  if (e instanceof Anthropic.RateLimitError) return { message: 'RATE_LIMIT' }
  if (e instanceof Anthropic.BadRequestError) {
    return { message: /credit balance/i.test(e.message) ? 'NO_CREDIT' : `API: ${e.message}` }
  }
  if (e instanceof Anthropic.APIConnectionError) return { message: 'NETWORK' }
  if (e instanceof Anthropic.APIError) return { message: `API ${e.status ?? ''}: ${e.message}` }
  return { message: (e as Error)?.message ?? String(e) }
}

interface RunResult {
  text: string
  toolInput: Record<string, unknown> | null
  toolUseId: string | null
  stopReason: string | null
  content: unknown[]
  cost: number
}

interface RunOpts {
  task: TaskKind
  system: string
  messages: any[]
  tools?: any[]
  settings: Settings
  cache?: boolean
  signal?: AbortSignal
}

/** Un appel à Claude en streaming : relaie le texte à l'interface, renvoie texte + éventuel appel d'outil. */
async function run(emit: Emit, opts: RunOpts): Promise<RunResult> {
  const model: ModelId = modelFor(opts.settings.model, opts.task)
  const stream = (await client()).beta.messages.stream({
    model,
    max_tokens: 64000,
    system: opts.system,
    messages: opts.messages,
    thinking: { type: 'adaptive' },
    output_config: { effort: opts.settings.effort },
    ...(opts.tools ? { tools: opts.tools } : {}),
    ...(opts.cache ? { cache_control: { type: 'ephemeral' } } : {}),
    // Si le modèle refuse pour une raison de sécurité, l'API relance sur un modèle de secours.
    betas: [FALLBACK_BETA],
    fallbacks: 'default'
  } as any, { signal: opts.signal })

  // Pendant l'écriture des notes du débrief, on suit le dernier round noté pour afficher la progression.
  let toolJson = ''
  let lastStage = ''
  for await (const event of stream as AsyncIterable<any>) {
    if (event.type === 'content_block_start') {
      const kind = event.content_block?.type
      if (kind === 'thinking') emit({ type: 'status', message: 'THINKING' })
      else if (kind === 'text') emit({ type: 'status', message: 'WRITING' })
      else if (kind === 'tool_use') {
        toolJson = ''
        emit({ type: 'status', message: 'SAVING' })
      } else if (kind === 'fallback') emit({ type: 'reset', message: 'FALLBACK' })
    } else if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
      emit({ type: 'text', text: event.delta.text })
    } else if (event.type === 'content_block_delta' && event.delta?.type === 'input_json_delta') {
      const from = Math.max(0, toolJson.length - 40)
      toolJson += event.delta.partial_json ?? ''
      const tail = toolJson.slice(from)
      const hits = [...tail.matchAll(/"stage"\s*:\s*"(\d+-\d+)"/g)]
      const stage = hits.length ? hits[hits.length - 1][1] : ''
      if (stage && stage !== lastStage && lastStage !== 'done') {
        lastStage = stage
        emit({ type: 'status', message: `ANNOTATING:${stage}` })
      } else if (lastStage && lastStage !== 'done' && /"(profile_summary|playstyle|focus_review)"/.test(tail)) {
        lastStage = 'done' // les notes sont écrites, place au dossier élève
        emit({ type: 'status', message: 'SAVING' })
      }
    }
  }
  const final: any = await stream.finalMessage()
  if (final.stop_reason === 'refusal') throw new CoachError('REFUSAL')

  let textParts: string[] = []
  let toolInput: Record<string, unknown> | null = null
  let toolUseId: string | null = null
  for (const block of final.content ?? []) {
    if (block.type === 'fallback') {
      // le modèle de secours a repris : on ignore ce qui précède
      textParts = []
      toolInput = null
      toolUseId = null
    } else if (block.type === 'text') textParts.push(block.text)
    else if (block.type === 'tool_use' && block.input && typeof block.input === 'object' && !Array.isArray(block.input)) {
      toolInput = block.input
      toolUseId = block.id
    }
  }
  let text = textParts.join('')
  if (final.stop_reason === 'max_tokens') {
    text += '\n\n*(…)*'
    toolInput = null // un appel d'outil coupé en route n'est pas fiable
  }
  return { text, toolInput, toolUseId, stopReason: final.stop_reason ?? null, content: final.content ?? [], cost: costOf(model, final.usage) }
}

/**
 * Appel avec un outil de sauvegarde (dossier élève, quiz). Si le modèle appelle l'outil avant d'avoir
 * écrit sa réponse, on lui confirme la sauvegarde et il termine son texte.
 */
async function runWithTool(emit: Emit, opts: RunOpts & { tools: any[] }): Promise<RunResult> {
  const first = await run(emit, opts)
  if (first.stopReason !== 'tool_use' || !first.toolUseId || first.text.trim().length >= 200) return first
  const second = await run(emit, {
    ...opts,
    messages: [
      ...opts.messages,
      { role: 'assistant', content: first.content },
      {
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: first.toolUseId, content: 'Saved. Now write your answer for the student (do not call the tool again).' }]
      }
    ]
  })
  return {
    ...second,
    text: [first.text.trim(), second.text.trim()].filter(Boolean).join('\n\n'),
    toolInput: first.toolInput ?? second.toolInput,
    cost: first.cost + second.cost
  }
}

// ----------------------------------------------------------------------------- contexte élève

const LANG_LINE: Record<Lang, string> = {
  fr: 'LANGUAGE: write everything (including tool fields) in French. Tutoie le joueur.',
  en: 'LANGUAGE: write everything (including tool fields) in English.'
}

export function focusResultsFor(g: GameRecord, coach: CoachFile, lang: Lang): FocusResult[] {
  return measureFocus(g, coach.focus.filter((f) => f.status === 'active'), lang)
}

function studentFile(coach: CoachFile, settings: Settings): string {
  const lines = [
    `# Student file`,
    `Goal: reach ${settings.goal}.`,
    `Profile: ${coach.summary || '(not assessed yet)'}`,
    `Playstyle: ${coach.playstyle || '?'}`,
    `Strengths: ${coach.strengths.join(' ; ') || '?'}`,
    `Weaknesses: ${coach.weaknesses.join(' ; ') || '?'}`,
    `Next lesson planned: ${coach.nextLesson ?? '?'}`
  ]
  const rank = store.getRankHistory()
  if (rank.length) lines.push(`Rank history: ${rank.slice(-8).map((r) => `${new Date(r.at).toISOString().slice(0, 10)} ${r.text}`).join(' → ')}`)
  const lessons = store.getLessons()
  const done = CURRICULUM.filter((m) => lessons[m.id]?.status === 'done').map((m) => m.id)
  lines.push(`Lessons completed: ${done.join(', ') || 'none'}`)
  const active = coach.focus.filter((f) => f.status === 'active')
  lines.push('', '## Active focus points')
  if (!active.length) lines.push('(none yet)')
  for (const f of active) {
    const hist = f.history.slice(-6).map((h) => (h.pass === null ? '–' : h.pass ? '✓' : '✗')).join('')
    lines.push(
      `- id=${f.id} "${f.title}" — target: ${f.check ? formatTarget(f.check, 'en') : 'coach judgement'} — recent results (old→new): ${hist || 'none'} — why: ${f.why}`
    )
  }
  const closed = coach.focus.filter((f) => f.status !== 'active').slice(-6)
  if (closed.length) lines.push('', '## Past focus points', ...closed.map((f) => `- "${f.title}" (${f.status})`))
  return lines.join('\n')
}

function recentGames(excludeId?: string, limit = 12): string {
  const games = store.listGames().filter((g) => g.matchId !== excludeId).slice(0, limit)
  if (!games.length) return ''
  const lines = games.map((s) => store.getGame(s.matchId)?.compactSummary).filter(Boolean)
  const places = games.map((g) => g.placement)
  const avg = (places.reduce((a, b) => a + b, 0) / places.length).toFixed(2)
  const top4 = Math.round((places.filter((p) => p <= 4).length / places.length) * 100)
  return `## Recent games (newest first) — average placement ${avg}, top 4 ${top4}%\n${lines.join('\n')}`
}

// ----------------------------------------------------------------------------- application de la mise à jour du dossier

const str = (v: unknown, max = 600) => (typeof v === 'string' ? v.slice(0, max) : '')
const strList = (v: unknown, n = 5) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, n).map((x) => x.slice(0, 200)) : [])

/**
 * Applique la réponse du coach au dossier élève.
 * Les résultats des axes mesurables sont enregistrés par l'app, que le coach les reprenne ou non
 * (et même si sa réponse est illisible) ; le coach ne fournit que les notes, le verdict des axes
 * jugés par lui, et ses décisions. Renvoie les résultats de la partie (axes jugés compris).
 */
function applyUpdate(input: Record<string, unknown> | null, game: GameRecord | null, results: FocusResult[]): FocusResult[] {
  const coach = store.getCoach()
  const reviews = new Map<string, any>()
  for (const r of Array.isArray(input?.focus_review) ? (input!.focus_review as any[]) : []) if (typeof r?.focus_id === 'string') reviews.set(r.focus_id, r)

  const out = results.map((x) => ({ ...x }))
  if (game) {
    for (const f of coach.focus.filter((x) => x.status === 'active')) {
      const r = reviews.get(f.id)
      const res = out.find((x) => x.focusId === f.id)
      const note = str(r?.note, 300)
      // axe jugé par le coach : son verdict ; axe mesurable : le chiffre de l'app
      const pass = f.check ? res?.pass ?? null : r?.this_game === 'pass' ? true : r?.this_game === 'fail' ? false : null
      if (res) {
        res.pass = pass
        if (note) res.note = note
      }
      if (countsFor(f, game.date) && (f.check || r)) {
        recordResult(f, { matchId: game.matchId, at: game.date, pass, value: res?.value ?? null, ...(note ? { note } : {}) })
      }
    }
  }
  if (input) {
    if (str(input.profile_summary)) coach.summary = str(input.profile_summary, 1200)
    if (str(input.playstyle)) coach.playstyle = str(input.playstyle, 200)
    if (Array.isArray(input.strengths)) coach.strengths = strList(input.strengths)
    if (Array.isArray(input.weaknesses)) coach.weaknesses = strList(input.weaknesses)
    if (lessonById(str(input.next_lesson))) coach.nextLesson = str(input.next_lesson)
    for (const [id, r] of reviews) {
      const f = coach.focus.find((x) => x.id === id && x.status === 'active')
      if (f && (r.decision === 'validate' || r.decision === 'drop')) {
        f.status = r.decision === 'validate' ? 'validated' : 'dropped'
        f.closedAt = Date.now()
      }
    }
  }
  autoValidate(coach)

  let active = coach.focus.filter((f) => f.status === 'active').length
  const news = Array.isArray(input?.new_focus) ? (input!.new_focus as any[]) : []
  news.forEach((nf, i) => {
    if (active >= 3 || !str(nf?.title)) return
    const metric = nf.metric as string
    const check: FocusCheck | null =
      METRIC_KEYS.includes(metric as MetricKey) && typeof nf.value === 'number' && (nf.op === '>=' || nf.op === '<=')
        ? { metric: metric as MetricKey, param: str(nf.param, 10) || null, op: nf.op, value: nf.value }
        : null
    const focus: FocusPoint = {
      id: `f${Date.now().toString(36)}${i}`,
      title: str(nf.title, 120),
      why: str(nf.why, 300),
      how: str(nf.how, 300),
      check,
      status: 'active',
      lesson: lessonById(str(nf.lesson)) ? str(nf.lesson) : null,
      createdAt: Date.now(),
      history: []
    }
    coach.focus.push(focus)
    active++
  })
  store.saveCoach(coach)
  return out
}

// ----------------------------------------------------------------------------- modes

/** La liste des rounds à noter, avec ce que le joueur y a fait (calculé par l'app). */
function roundsToAnnotate(game: GameRecord): string {
  if (!game.rounds.length) return '## Rounds to annotate\n(none: no round-by-round data, send an empty "rounds" list)'
  const lines = game.rounds.map((r, i) => {
    const fight = r.type === 'PVP' ? `PVP${r.outcome ? `, ${r.outcome}` : ''}` : r.type || '?'
    const rank = lobbyRank(r)
    return `- ${r.stage} (${fight}; ${r.name}): ${actionsLine(roundActions(game.rounds, i))} · gold ${r.gold ?? '?'} · HP ${r.hpStart ?? '?'}→${r.hpEnd ?? '?'}${rank !== null ? ` · lobby HP rank ~${rank}` : ''}`
  })
  return `## Rounds to annotate (${game.rounds.length}; actions computed by the app from the snapshots, may miss sells and repositioning)\n${lines.join('\n')}`
}

function parseMoves(input: Record<string, unknown> | null, game: GameRecord, coach: CoachFile): MoveNote[] {
  const stages = new Set(game.rounds.map((r) => r.stage))
  const focusIds = new Set(coach.focus.map((f) => f.id))
  const out: MoveNote[] = []
  for (const m of Array.isArray(input?.rounds) ? (input!.rounds as any[]) : []) {
    const rating = parseRating(m?.rating)
    const stage = str(m?.stage, 10)
    if (!rating || !stages.has(stage) || out.some((x) => x.stage === stage)) continue
    const better = str(m.better, 400).trim()
    const focusId = str(m.focus_id, 40)
    const law = lawById(str(m.law, 20))?.id
    out.push({
      stage,
      rating,
      title: str(m.title, 120),
      comment: str(m.comment, 600),
      ...(better ? { better } : {}),
      ...(focusIds.has(focusId) ? { focusId } : {}),
      ...(law ? { law } : {})
    })
  }
  // dans l'ordre de la partie, quoi qu'ait renvoyé le modèle
  const order = new Map(game.rounds.map((r, i) => [r.stage, i]))
  return out.sort((a, b) => order.get(a.stage)! - order.get(b.stage)!)
}

export async function debrief(matchId: string, emit: Emit, signal?: AbortSignal): Promise<number> {
  const settings = store.getSettings()
  const game = store.getGame(matchId)
  if (!game) throw new CoachError('GAME_NOT_FOUND')
  const coach = store.getCoach()
  const results = focusResultsFor(game, coach, settings.lang)
  const measured = results.length
    ? results.map((r) => `- id=${r.focusId} "${r.title}": ${r.pass === null ? 'not measurable' : r.pass ? 'PASS' : 'FAIL'} (value ${r.value ?? '?'}, target ${r.target})`).join('\n')
    : '(no active focus points yet: propose 1 to 3 in the tool call)'

  emit({ type: 'status', message: 'READING' })
  const res = await runWithTool(emit, {
    task: 'debrief',
    system: SYSTEM.debrief,
    settings,
    signal,
    tools: [DEBRIEF_TOOL],
    messages: [
      {
        role: 'user',
        content: [
          `${LANG_LINE[settings.lang]}\n\n${studentFile(coach, settings)}\n\n${recentGames(matchId, 8)}`,
          `## Focus point results computed by the app for this game\n${measured}`,
          game.report,
          compareText(compareWithWinner(game), game.placement),
          roundsToAnnotate(game),
          'Debrief this game for me: the summary, then every round note and my student file update in submit_debrief.'
        ].join('\n\n')
      }
    ]
  })
  const moves = parseMoves(res.toolInput, game, coach)
  const final = applyUpdate(res.toolInput, game, results)
  store.saveGame({
    ...game,
    debrief: res.text,
    debriefAt: Date.now(),
    debriefed: true,
    focusResults: final,
    moves: moves.length ? moves : undefined,
    cost: res.cost
  })
  return res.cost
}

export async function assessment(emit: Emit, signal?: AbortSignal): Promise<number> {
  const settings = store.getSettings()
  const games = store.listGames()
  if (!games.length) throw new CoachError('NO_GAMES')
  const latest = games.map((g) => store.getGame(g.matchId)).find((g) => g?.hasTimeline) ?? store.getGame(games[0].matchId)
  const coach = store.getCoach()
  emit({ type: 'status', message: 'READING' })
  const res = await runWithTool(emit, {
    task: 'assessment',
    system: SYSTEM.assessment,
    settings,
    signal,
    tools: [UPDATE_TOOL],
    messages: [
      {
        role: 'user',
        content: [
          LANG_LINE[settings.lang],
          studentFile(coach, settings),
          recentGames(undefined, 15),
          latest ? `## Full detail of one recent game\n${latest.report}` : '',
          'This is our first session: assess me and set my first focus points.'
        ].join('\n\n')
      }
    ]
  })
  applyUpdate(res.toolInput, null, [])
  const updated = store.getCoach()
  updated.assessmentDone = true
  updated.bilans.push({ at: Date.now(), games: games.length, text: res.text })
  store.saveCoach(updated)
  return res.cost
}

export async function bilan(emit: Emit, signal?: AbortSignal): Promise<number> {
  const settings = store.getSettings()
  const games = store.listGames()
  if (!games.length) throw new CoachError('NO_GAMES')
  const coach = store.getCoach()
  emit({ type: 'status', message: 'READING' })
  const res = await runWithTool(emit, {
    task: 'bilan',
    system: SYSTEM.bilan,
    settings,
    signal,
    tools: [UPDATE_TOOL],
    messages: [
      {
        role: 'user',
        content: [LANG_LINE[settings.lang], studentFile(coach, settings), recentGames(undefined, 20), 'Give me my progress review.'].join('\n\n')
      }
    ]
  })
  applyUpdate(res.toolInput, null, [])
  const updated = store.getCoach()
  updated.assessmentDone = true
  updated.bilans.push({ at: Date.now(), games: games.length, text: res.text })
  store.saveCoach(updated)
  return res.cost
}

function parseQuiz(input: Record<string, unknown> | null): QuizQuestion[] {
  const qs = Array.isArray(input?.questions) ? (input!.questions as any[]) : []
  return qs
    .filter((q) => typeof q?.question === 'string' && Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(q.answer_index))
    .map((q) => ({
      question: q.question,
      options: q.options.filter((o: unknown) => typeof o === 'string').slice(0, 6),
      answer: Math.min(Math.max(q.answer_index, 0), q.options.length - 1),
      explanation: typeof q.explanation === 'string' ? q.explanation : ''
    }))
    .slice(0, 8)
}

export async function lesson(id: string, emit: Emit, signal?: AbortSignal): Promise<number> {
  const mod = lessonById(id)
  if (!mod) throw new CoachError('LESSON_NOT_FOUND')
  const settings = store.getSettings()
  const coach = store.getCoach()
  emit({ type: 'status', message: 'READING' })
  const res = await runWithTool(emit, {
    task: 'lesson',
    system: SYSTEM.lesson,
    settings,
    signal,
    tools: [QUIZ_TOOL],
    messages: [
      {
        role: 'user',
        content: [
          LANG_LINE[settings.lang],
          studentFile(coach, settings),
          recentGames(undefined, 10),
          `## Lesson to teach: ${mod.id} — ${mod.title.en}\nKey concepts to cover: ${mod.concepts.join('; ')}`,
          'Teach me this lesson, then give me the quiz.'
        ].join('\n\n')
      }
    ]
  })
  const prev = store.getLessons()[id]
  store.saveLesson({ id, status: prev?.status === 'done' ? 'done' : 'started', content: res.text, quiz: parseQuiz(res.toolInput), score: prev?.score })
  return res.cost
}

/** Session de review : `text` null = démarrer la session. */
export async function review(matchId: string, text: string | null, emit: Emit, signal?: AbortSignal): Promise<number> {
  const settings = store.getSettings()
  const game = store.getGame(matchId)
  if (!game) throw new CoachError('GAME_NOT_FOUND')
  let session = store.getReview(matchId)
  if (!session || text === null) {
    const coach = store.getCoach()
    session = {
      matchId,
      updatedAt: Date.now(),
      cost: 0,
      display: [],
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: [
                LANG_LINE[settings.lang],
                studentFile(coach, settings),
                game.debrief ? `## Your debrief of this game\n${game.debrief}` : '',
                game.report,
                compareText(compareWithWinner(game), game.placement)
              ]
                .filter(Boolean)
                .join('\n\n')
            },
            { type: 'text', text: "Let's start the review session of this game." }
          ]
        }
      ]
    }
  } else {
    session.messages.push({ role: 'user', content: text })
    session.display.push({ role: 'me', text, at: Date.now() })
  }
  emit({ type: 'status', message: 'READING' })
  const res = await run(emit, { task: 'review', system: SYSTEM.review, settings, messages: session.messages, cache: true, signal })
  session.messages.push({ role: 'assistant', content: res.content })
  session.display.push({ role: 'coach', text: res.text, at: Date.now() })
  session.cost += res.cost
  session.updatedAt = Date.now()
  store.saveReview(session)
  return res.cost
}
