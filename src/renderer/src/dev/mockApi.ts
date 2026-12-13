/**
 * Fausse API pour prévisualiser l'interface dans un navigateur (`npm run ui`), sans Electron ni clé API.
 * Si `dev-fixtures-public/fixtures/games.json` existe (non versionné), ses parties réelles sont utilisées.
 */
import type { Api } from '../../../preload'
import { roundActions } from '@shared/replay'
import type { LawId } from '@shared/laws'
import type {
  CoachEvent,
  CoachEventBody,
  CoachFile,
  GameRecord,
  LessonState,
  MoveNote,
  MoveRating,
  RankSnapshot,
  ReviewSession,
  Settings,
  UnitSnap,
  UpdateState
} from '@shared/types'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

const DEBRIEF = `## Verdict
Top 4 propre, mais tu as laissé filer le top 1 au stage 4 : board trop faible pour ton niveau d'or.

## Tes axes
✅ **Niveau 6 au 3-2** : niveau 6 (objectif ≥ 6). Bien joué, tu as monté à temps.
❌ **Pas de roll avant le 4-1** : 9 rolls avant le 4-1 (objectif ≤ 5). Tu as roll au 3-5 à 22 or.
➖ **Composants inutilisés** : pas mesurable sur cette partie.

## Moments clés
- [[ROUND 3-2]] 13 rolls au niveau 5 : tu casses ton économie trop tôt.
- [[ROUND 4-1]] Niveau 6 et roll propre : c'est ce qui sauve ton top 4.

## Toi et le 1er
Le 1er avait **moins de PV que toi** à 4-1 (26 contre 44), mais a atteint le niveau 8 dès 4-2 et n'a presque plus perdu ensuite. Toi, tu as gardé 30 or pendant que tu perdais 11 PV par round. Tes PV, c'est ton temps : le 1er a dépensé ses PV pour s'enrichir, puis son or pour arrêter de perdre.

## À retenir
Avant le 4-1, si tu n'es pas en danger (plus de 50 PV), **on ne roll pas** : on monte de niveau. Ton or rapporte encore, et tu as le temps.`

const ASSESS = `## Ton profil
Joueur **Or** solide en early, qui aime les compos reroll. Tu tiens bien tes PV jusqu'au stage 3, mais tu perds beaucoup de LP au stage 4.

## Ce qui te coûte le plus
1. **Slow roll au stage 3** : 4 parties sur 6 avec plus de 8 rolls avant le 4-1.
2. **Niveaux en retard** : niveau 7 atteint après le 4-2 dans la moitié de tes parties.
3. **Or restant à l'élimination** : 18 or en moyenne quand tu sors.

## Tes axes de travail
- **Niveau 6 au 3-2** — c'est la base pour stabiliser.
- **Pas plus de 5 rolls avant le 4-1** — garde ton économie.
- **0 or restant quand tu meurs** — tout dépenser quand tu es en danger.

## Ton plan
Commence par le cours **Économie et intérêts**, puis joue 5 parties en te concentrant uniquement sur ces 3 axes.`

const LESSON = `## L'idée en une phrase
L'or qui dort au-dessus de 50 ne rapporte rien : en dessous, chaque palier de 10 te rapporte 1 or par round.

## Comment ça marche
- **Intérêts** : +1 or par tranche de 10 (max +5 à 50 or).
- **Séries** : 2 victoires ou défaites d'affilée = +1 or, 4+ = +2, 5+ = +3.
- Sur une partie, rester à 50 au stage 3 te donne environ **15 or de plus** qu'un joueur qui roll à chaque round.

## Dans tes parties
Au **[[ROUND 3-5]]** de ta dernière partie, tu étais à 22 or : tu as perdu 2 or d'intérêts par round pendant 4 rounds.

## Ta checklist en partie
- Finis chaque round **juste au-dessus** d'un palier (10, 20, 30…).
- Vends les unités seules avant de casser un palier.
- Ne roll pas avant le 4-1 si tu as plus de 50 PV.`

const REVIEW = [
  `[[ROUND 2-1]]
On démarre au **2-1**. Regarde le panneau à droite : ton board, ton banc et la boutique de ce round.

Ton axe du moment, c'est **l'économie**. La boutique te propose de quoi améliorer une paire, mais tu es juste en or.

**Tu fais quoi ici ?**`,
  `Bonne idée de compléter la paire : passer ★2 tôt te fait gagner des rounds, et ta série de victoires rapporte de l'or.

[[ROUND 3-2]]
On avance au **3-2**. Tu as 32 or, niveau 5, 64 PV. Le lobby est déjà niveau 6.

**Tu montes niveau 6, ou tu roll ?**`
]

/** Notes de démonstration, fabriquées à partir des vraies données du round (aperçu seulement). */
function mockMoves(g: GameRecord): MoveNote[] {
  return g.rounds.map((r, i) => {
    const a = roundActions(g.rounds, i)
    const stage = Number(r.stage.split('-')[0])
    const lost = r.hpStart !== null && r.hpEnd !== null ? r.hpStart - r.hpEnd : 0
    const note = (rating: MoveRating, title: string, comment: string, better?: string, focusId?: string, law?: LawId): MoveNote => ({
      stage: r.stage,
      rating,
      title,
      comment,
      ...(better ? { better } : {}),
      ...(focusId ? { focusId } : {}),
      ...(law ? { law } : {})
    })
    const three = a.starUps.find((u) => (u.stars ?? 1) >= 3)
    if (three) return note('brilliant', `${three.name} ★3`, `Tu as tenu tes copies au bon moment : ${three.name} 3 étoiles retourne les combats.`, undefined, undefined, 'odds')
    if (stage === 1) return note('book', 'Ouverture standard', 'Tu prends les unités fortes de la boutique. Rien à redire.')
    if (a.rolls >= 10 && stage <= 3)
      return note(
        'mistake',
        `${a.rolls} rolls à ${r.gold ?? '?'} or`,
        `Ces rolls t’ont coûté environ ${Math.min(a.rolls * 2, r.gold ?? 0)} or et tes intérêts, alors qu’avec ${r.hpStart} PV au ${r.stage} tu n’étais pas en danger.`,
        'Garde 50 or et monte niveau 6 au round suivant.',
        'f2',
        'late'
      )
    if (a.rolls >= 10)
      return r.outcome === 'victory'
        ? note('great', `Roll-down au niveau ${r.level}`, `Bon timing : ${a.rolls} rolls pour stabiliser, et tu gagnes le combat.`, undefined, undefined, 'late')
        : note('inaccuracy', `${a.rolls} rolls au niveau ${r.level}`, `Tu dépenses ${a.rolls * 2} or sans trouver tes upgrades et tu perds quand même ${lost} PV.`, 'Monte d’abord un niveau pour de meilleures chances sur tes unités.', undefined, 'odds')
    if (a.level) return note('best', `Niveau ${a.level[1]} au ${r.stage}`, `Bon timing pour monter niveau ${a.level[1]}, tu gardes ${r.gold ?? '?'} or.`, undefined, 'f1')
    if (lost >= 12)
      return note('miss', 'Board trop faible', `Garder ton banc t’a coûté ${lost} PV : tu avais de quoi renforcer ton board tout de suite.`, 'Pose tes meilleures unités du banc et utilise tes composants.', undefined, 'relative')
    if (a.starUps.length) return note('good', `${a.starUps[0].name} ★${a.starUps[0].stars}`, 'Upgrade bienvenue pour stabiliser ton board.')
    if ((r.gold ?? 0) >= 50) return note('best', 'Économie à 50 or', 'Tu restes au plafond des intérêts : +5 or par round.')
    return note(r.type === 'PVE' ? 'book' : 'good', r.type === 'PVE' ? 'Round de monstres' : 'Round tranquille', 'Pas de décision importante ici.')
  })
}

export async function installMockApi() {
  let fixture: GameRecord[] = []
  try {
    // ?demo : uniquement les données fabriquées (captures d'écran publiques)
    // ?fixture=nom : charge dev-fixtures-public/fixtures/<nom>.json
    const file = new URLSearchParams(location.search).get('fixture') ?? 'games'
    const r = location.search.includes('demo') ? null : await fetch(`/fixtures/${file}.json`)
    if (r?.ok) fixture = await r.json()
  } catch {
    /* pas de données réelles : on fabrique un exemple */
  }

  const unit = (id: string, name: string, cost: number, stars = 2, items: string[] = []): UnitSnap => ({
    id,
    name,
    cost,
    stars,
    items: items.map((i) => ({ id: i, name: i.replace(/^TFT_Item_/, '') }))
  })
  const base: GameRecord =
    fixture[0] ??
    ({
      matchId: 'EUW1_0',
      date: Date.now(),
      queue: 1100,
      placement: 3,
      set: 'TFTSet19',
      patch: '19.1',
      level: 8,
      goldLeft: 4,
      comp: 'Hyperpop + Kobuko',
      hasTimeline: false,
      carries: [unit('DA_Ziggs19', 'Ziggs', 4, 2, ['TFT_Item_JeweledGauntlet', 'TFT_Item_RabadonsDeathcap'])],
      debriefed: false,
      report: '',
      compactSummary: '',
      rounds: [],
      finalBoard: [unit('DA_Ziggs19', 'Ziggs', 4, 2, ['TFT_Item_JeweledGauntlet'])],
      lobby: Array.from({ length: 8 }, (_, i) => ({ name: i === 2 ? 'Moi' : `Joueur ${i + 1}`, placement: i + 1, level: 8, me: i === 2 })),
      metrics: null
    } as GameRecord)

  const placements = [3, 6, 1, 4, 7, 2, 5, 4, 8, 3, 2, 5, 1, 4, 6, 3]
  const games: GameRecord[] = placements.map((p, i) => {
    const src = fixture[i % Math.max(fixture.length, 1)] ?? base
    return {
      ...src,
      matchId: i === 0 ? src.matchId : `${src.matchId}_${i}`,
      placement: i === 0 ? src.placement : p,
      date: Date.now() - i * 5.3 * 3600e3,
      debriefed: i > 2,
      debrief: i > 2 ? DEBRIEF : undefined,
      moves: i > 2 ? mockMoves(src) : undefined,
      // mesurés à l'import, débriefés ou non
      focusResults: [
        { focusId: 'f1', title: 'Niveau 6 au 3-2', pass: i % 3 !== 0, value: '6', target: 'Niveau au 3-2 ≥ 6' },
        { focusId: 'f2', title: 'Pas plus de 5 rolls avant le 4-1', pass: i % 2 === 0, value: '9', target: 'Rolls avant le 4-1 ≤ 5' },
        { focusId: 'f3', title: '0 or à l’élimination', pass: null, value: null, target: 'Or restant ≤ 5' }
      ]
    }
  })

  let settings: Settings = {
    lang: 'fr',
    account: { name: 'Petit Pingu', tag: 'EUW', region: 'euw1' },
    goal: 'MASTER',
    effort: 'high',
    model: 'opus',
    onboarded: !location.hash.includes('onboarding'),
    autoImport: true,
    miniCoach: true,
    background: true,
    openAtLogin: false,
    beta: false,
    hasApiKey: true
  }
  const history = (seq: (boolean | null)[]) =>
    seq.map((pass, i) => ({ matchId: games[seq.length - 1 - i]?.matchId ?? '', at: games[seq.length - 1 - i]?.date, pass, value: null }))
  let coach: CoachFile = {
    summary:
      'Joueur Or solide en early, à l’aise avec les compos reroll. Perd des LP au stage 4 par manque d’économie et des niveaux en retard.',
    playstyle: 'Reroll, niveaux tardifs',
    strengths: ['Bonne gestion des PV en early', 'Positionnement correct'],
    weaknesses: ['Slow roll au stage 3', 'Or non dépensé à la fin'],
    focus: [
      { id: 'f1', title: 'Niveau 6 au 3-2', why: '', how: 'Garde 4 XP d’avance au 2-5 pour monter 6 au 3-2 sans casser tes intérêts.', check: { metric: 'level_at', param: '3-2', op: '>=', value: 6 }, status: 'active', lesson: 'leveling', createdAt: 0, history: history([true, true, false, true]) },
      { id: 'f2', title: 'Pas plus de 5 rolls avant le 4-1', why: '', how: 'Si tu as plus de 50 PV, monte de niveau au lieu de roll.', check: { metric: 'rolls_before', param: '4-1', op: '<=', value: 5 }, status: 'active', lesson: 'rolldown', createdAt: 0, history: history([false, true, false]) },
      { id: 'f3', title: '0 or quand tu es éliminé', why: '', how: 'Quand tu passes sous 20 PV, dépense tout pour tes upgrades.', check: { metric: 'gold_left_at_end', param: null, op: '<=', value: 5 }, status: 'active', lesson: 'lategame', createdAt: 0, history: history([null, true]) },
      { id: 'f0', title: 'Garder ses paires', why: '', how: '', check: null, status: 'validated', lesson: 'economy', createdAt: 0, history: history([true, true, true, true, true]) }
    ],
    nextLesson: 'economy',
    assessmentDone: !location.hash.includes('fresh'),
    updatedAt: Date.now(),
    bilans: [{ at: Date.now() - 3 * 86400e3, games: 6, text: ASSESS }]
  }
  const ranks: RankSnapshot[] = [
    { at: Date.now() - 20 * 86400e3, set: 'TFTSet19', text: 'SILVER I 40 LP', numeric: null },
    { at: Date.now() - 9 * 86400e3, set: 'TFTSet19', text: 'GOLD IV 12 LP', numeric: null },
    { at: Date.now() - 86400e3, set: 'TFTSet19', text: 'GOLD III 67 LP', numeric: null }
  ]
  const lessons: Record<string, LessonState> = {
    economy: {
      id: 'economy',
      status: 'started',
      content: LESSON,
      quiz: [
        { question: 'Tu as 48 or au 3-5 et 70 PV. Que fais-tu ?', options: ['Je roll tout', 'Je reste au-dessus de 50', 'Je monte 7 à 40 or', 'Je vends mon board'], answer: 1, explanation: 'Avec 70 PV tu peux te permettre d’attendre : 50 or = +5 par round.' },
        { question: 'Combien d’or rapporte une série de 5 victoires ?', options: ['+1', '+2', '+3', '+5'], answer: 2, explanation: '5 victoires ou plus d’affilée rapportent +3 or par round.' }
      ]
    },
    leveling: { id: 'leveling', status: 'done', score: 0.8 }
  }
  const reviews: Record<string, ReviewSession> = {}
  const listeners = new Set<(e: CoachEvent) => void>()
  const updListeners = new Set<(s: UpdateState) => void>()
  let seq = 0
  const cancelled = new Set<string>()

  const job = (run: (emit: (e: CoachEventBody) => void) => Promise<void>) => {
    const jobId = `mock${++seq}`
    const send = (e: CoachEventBody) => listeners.forEach((l) => l({ ...e, jobId } as CoachEvent))
    // une tâche annulée s'arrête au prochain événement, comme le vrai stream
    const emit = (e: CoachEventBody) => {
      if (cancelled.has(jobId)) throw new Error('CANCELLED')
      send(e)
    }
    setTimeout(() => run(emit).catch((err) => send({ type: 'error', message: String(err.message ?? err) })), 50)
    return Promise.resolve(jobId)
  }
  const stream = async (emit: (e: CoachEventBody) => void, text: string) => {
    emit({ type: 'status', message: 'READING' })
    await wait(600)
    emit({ type: 'status', message: 'THINKING' })
    await wait(900)
    emit({ type: 'status', message: 'WRITING' })
    for (let i = 0; i < text.length; i += 14) {
      emit({ type: 'text', text: text.slice(i, i + 14) })
      await wait(16)
    }
    emit({ type: 'status', message: 'SAVING' })
    await wait(400)
  }
  const summary = (g: GameRecord) => {
    const { report, compactSummary, rounds, finalBoard, lobby, metrics, debrief, ...s } = g
    return s
  }

  const api: Api = {
    settings: {
      get: async () => settings,
      set: async (patch) => (settings = { ...settings, ...patch })
    },
    key: {
      set: async (k) => (k.startsWith('sk-ant-') ? { ok: true } : { ok: false, message: 'BAD_FORMAT' }),
      clear: async () => {
        settings = { ...settings, hasApiKey: false }
      }
    },
    account: { check: async () => (await wait(500), { ok: true, rank: 'GOLD III 67 LP', games: 6 }) },
    games: {
      list: async () => games.map(summary).sort((a, b) => b.date - a.date),
      get: async (id) => {
        const g = games.find((x) => x.matchId === id)
        return g ? { ...g } : null // une copie, comme l'IPC
      },
      remove: async (id) => {
        games.splice(games.findIndex((g) => g.matchId === id), 1)
      },
      import: () =>
        job(async (emit) => {
          emit({ type: 'status', message: 'IMPORT_PROFILE' })
          await wait(700)
          for (let i = 1; i <= 2; i++) {
            emit({ type: 'status', message: `IMPORT_GAME:${i}/2` })
            await wait(500)
          }
          emit({ type: 'done', cost: null, result: { added: [], skipped: 6, rank: null, errors: [], validated: [] } })
        }),
      addByLink: () => job(async (emit) => emit({ type: 'error', message: 'BAD_LINK' }))
    },
    coach: {
      get: async () => coach,
      focusPreview: async () => [
        { focusId: 'f1', title: 'Niveau 6 au 3-2', pass: true, value: '6', target: 'Niveau au 3-2 ≥ 6' },
        { focusId: 'f2', title: 'Pas plus de 5 rolls avant le 4-1', pass: false, value: '9', target: 'Rolls avant le 4-1 ≤ 5' }
      ],
      debrief: (id) =>
        job(async (emit) => {
          await stream(emit, DEBRIEF)
          const g = games.find((x) => x.matchId === id)
          for (const r of g?.rounds ?? []) {
            emit({ type: 'status', message: `ANNOTATING:${r.stage}` })
            await wait(120)
          }
          emit({ type: 'status', message: 'SAVING' })
          await wait(300)
          if (g) Object.assign(g, { debrief: DEBRIEF, debriefed: true, moves: mockMoves(g), cost: 0.36 })
          emit({ type: 'done', cost: 0.36 })
        }),
      assess: () =>
        job(async (emit) => {
          await stream(emit, ASSESS)
          coach = { ...coach, assessmentDone: true }
          emit({ type: 'done', cost: 0.38 })
        }),
      bilan: () =>
        job(async (emit) => {
          await stream(emit, ASSESS)
          coach = { ...coach, bilans: [...coach.bilans, { at: Date.now(), games: games.length, text: ASSESS }] }
          emit({ type: 'done', cost: 0.31 })
        })
    },
    lessons: {
      list: async () => lessons,
      generate: (id) =>
        job(async (emit) => {
          await stream(emit, LESSON)
          lessons[id] = { ...lessons.economy, id, status: 'started' }
          emit({ type: 'done', cost: 0.2 })
        }),
      quizDone: async (id, score) => {
        lessons[id] = { ...lessons[id], score, status: score >= 0.6 ? 'done' : lessons[id].status }
        return lessons
      }
    },
    review: {
      get: async (id) => reviews[id] ?? null,
      send: (id, text) =>
        job(async (emit) => {
          const r = reviews[id] ?? { matchId: id, display: [], updatedAt: Date.now(), cost: 0 }
          if (text) r.display.push({ role: 'me', text, at: Date.now() })
          reviews[id] = r
          const n = r.display.filter((m) => m.role === 'coach').length
          const reply = REVIEW[Math.min(n, REVIEW.length - 1)]
          await stream(emit, reply)
          r.display.push({ role: 'coach', text: reply, at: Date.now() })
          r.cost += 0.12
          emit({ type: 'done', cost: 0.12 })
        }),
      reset: async (id) => {
        delete reviews[id]
      }
    },
    rank: { history: async () => ranks },
    jobs: {
      cancel: async (id) => {
        cancelled.add(id)
      }
    },
    mini: {
      // dans le navigateur : le mini coach s'ouvre dans une petite fenêtre (#mini)
      open: async () => void window.open(`${location.pathname}#mini`, 'mini', 'width=340,height=520'),
      close: async () => window.close(),
      openMain: async () => undefined
    },
    app: {
      info: async () => ({ version: '0.1.0-dev', dataDir: '(aperçu)' }),
      openExternal: async (url) => void window.open(url, '_blank'),
      openDataDir: async () => undefined,
      wipe: async () => settings
    },
    update: {
      check: async () => ({ status: 'none', message: 'DEV' }),
      install: async () => undefined
    },
    onCoachEvent: (cb) => {
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
    onUpdate: (cb) => {
      updListeners.add(cb)
      return () => {
        updListeners.delete(cb)
      }
    },
    onGamesChanged: () => () => undefined,
    onDataChanged: () => () => undefined,
    onSettingsChanged: () => () => undefined,
    onNavigate: () => () => undefined
  }
  ;(window as unknown as { api: Api }).api = api
}
