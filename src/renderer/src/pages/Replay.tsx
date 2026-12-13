import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Coins,
  Heart,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Skull,
  Sparkles,
  Swords,
  Target,
  TrendingUp,
  Trophy,
  Wifi
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { estimateCost } from '@shared/models'
import { isKeyRating, lobbyRank, roundActions, type RoundActions } from '@shared/replay'
import type { CoachFile, GameRecord, MoveNote, RoundSnap } from '@shared/types'
import { HexBoard, Highlighted } from '../components/Board'
import { Markdown } from '../components/Markdown'
import { LawHint } from '../components/Laws'
import { Accuracy, RATING_COLOR, RatingBadge } from '../components/Rating'
import { ReplayGraph } from '../components/ReplayGraph'
import { Shell } from '../components/Shell'
import { Button, cx, ItemIcon, JobError, JobStatus, Placement, UnitIcon } from '../components/ui'
import { useI18n, type T } from '../i18n'
import { moneyFor, ordinal } from '../lib/format'
import { isRunning, runJob, type JobState } from '../lib/jobs'
import { ui, useUi } from '../lib/store'
import { useData } from '../lib/useData'
import { useJobDone } from '../lib/useJobDone'

const AUTOPLAY_MS = 2800

// ----------------------------------------------------------------------------- petits morceaux

const roundName = (r: RoundSnap) => r.name.replace(/_.*$/, '').replace(/\d+$/, '')

function RoundIcon({ r, className }: { r: RoundSnap; className?: string }) {
  if (r.type === 'PVP') return r.name === 'Augment' ? <Sparkles className={className} /> : <Swords className={className} />
  return <Skull className={className} />
}

function Hud({ icon, label, value, sub }: { icon: ReactNode; label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl bg-panel-2 ring-1 ring-line px-3 py-2 min-w-0">
      <div className="flex items-center gap-1.5 text-[11px] text-ink-3">
        {icon}
        {label}
      </div>
      <div className="text-[15px] font-semibold mt-0.5 num truncate">
        {value}
        {sub && <span className="text-[11px] font-normal text-ink-3 ml-1">{sub}</span>}
      </div>
    </div>
  )
}

function Chip({ children, tone }: { children: ReactNode; tone?: 'gold' | 'good' | 'blue' }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs ring-1 whitespace-nowrap',
        tone === 'gold' ? 'bg-gold/10 text-gold ring-gold/25' : tone === 'good' ? 'bg-good/10 text-good ring-good/25' : tone === 'blue' ? 'bg-chart-dot/10 text-chart-dot ring-chart-dot/25' : 'bg-panel-2 text-ink-2 ring-line'
      )}
    >
      {children}
    </span>
  )
}

function actionChips(a: RoundActions, t: T): ReactNode[] {
  const out: ReactNode[] = []
  if (a.level) out.push(<Chip key="lvl" tone="blue"><TrendingUp className="size-3.5" />{t('replay.act.level', { a: a.level[0], b: a.level[1] })}</Chip>)
  if (a.rolls) out.push(<Chip key="rolls"><RefreshCw className="size-3.5" />{t('replay.act.rolls', { n: a.rolls })}</Chip>)
  if (a.bought.length)
    out.push(
      <Chip key="buy" tone="good">
        {t('replay.act.bought', { list: a.bought.map((b) => `${b.name}${b.count > 1 ? ` ×${b.count}` : ''}`).join(', ') })}
      </Chip>
    )
  for (const u of a.starUps)
    out.push(
      <Chip key={`up-${u.id}`} tone="gold">
        <span className="tracking-[-1px]">{'★'.repeat(Math.min(u.stars ?? 2, 4))}</span>
        {u.name}
      </Chip>
    )
  a.newItems.forEach((x, i) =>
    out.push(
      <Chip key={`it-${i}`}>
        <ItemIcon item={x.item} size={16} />
        {t('replay.act.item', { item: x.item.name, unit: x.unit })}
      </Chip>
    )
  )
  return out
}

/** Résumé court des actions, pour la liste des coups quand le coach n'a rien noté. */
function actionsShort(a: RoundActions, t: T): string {
  const parts: string[] = []
  if (a.level) parts.push(t('replay.act.level', { a: a.level[0], b: a.level[1] }))
  if (a.rolls) parts.push(t('replay.act.rolls', { n: a.rolls }))
  if (a.starUps.length) parts.push(a.starUps.map((u) => `${u.name} ${'★'.repeat(u.stars ?? 2)}`).join(', '))
  else if (a.bought.length) parts.push(a.bought.map((b) => b.name).join(', '))
  return parts.join(' · ') || '—'
}

function rankLabel(rank: number | null, lang: 'fr' | 'en'): string {
  if (rank === null) return '–'
  if (Number.isInteger(rank)) return ordinal(rank, lang)
  return `${ordinal(Math.floor(rank), lang)}–${ordinal(Math.ceil(rank), lang)}`
}

// ----------------------------------------------------------------------------- plateau du round

function Lobby({ round, showOpponent }: { round: RoundSnap; showOpponent: boolean }) {
  const maxHp = Math.max(100, ...round.lobby.map((p) => p.hp ?? 0))
  return (
    <div className="flex flex-col gap-1 w-[168px] shrink-0">
      {round.lobby.map((p, i) => {
        const dead = (p.hp ?? 0) <= 0
        const vs = showOpponent && !!round.opponent && p.name === round.opponent
        return (
          <div
            key={p.name}
            className={cx(
              'relative rounded-lg px-2 py-1.5 ring-1 transition-colors',
              p.me ? 'bg-gold/10 ring-gold/35' : vs ? 'bg-bad/[0.07] ring-bad/25' : 'bg-panel-2/60 ring-line',
              dead && 'opacity-40'
            )}
          >
            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="w-3 text-ink-3 num">{i + 1}</span>
              <span className={cx('flex-1 truncate', p.me ? 'text-gold font-semibold' : 'text-ink-2')}>{p.name}</span>
              {vs && <Swords className="size-3 text-bad shrink-0" />}
              <span className="num font-semibold text-ink">{Math.max(p.hp ?? 0, 0)}</span>
            </div>
            <div className="mt-1 h-1 rounded-full bg-white/5 overflow-hidden">
              <div className={cx('h-full rounded-full transition-all duration-500', p.me ? 'bg-gold' : 'bg-ink-3')} style={{ width: `${Math.max(0, ((p.hp ?? 0) / maxHp) * 100)}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function RoundView({ g, index, summary }: { g: GameRecord; index: number; summary: boolean }) {
  const { t, lang } = useI18n()
  const round = g.rounds[index]
  const actions = useMemo(() => roundActions(g.rounds, index), [g.rounds, index])
  const [allShops, setAllShops] = useState(false)
  useEffect(() => setAllShops(false), [index])
  // la taille des cases suit la largeur disponible
  const boardRef = useRef<HTMLDivElement>(null)
  const [boardW, setBoardW] = useState(360)
  useEffect(() => {
    if (!boardRef.current) return
    const ro = new ResizeObserver(([e]) => setBoardW(e.contentRect.width))
    ro.observe(boardRef.current)
    return () => ro.disconnect()
  }, [])
  const hex = Math.max(28, Math.min(50, Math.floor(boardW / 7.5) - 4))
  const highlight = useMemo(() => {
    const h: Record<string, 'up' | 'new'> = {}
    if (summary) return h
    for (const b of actions.bought) h[b.id] = 'new'
    for (const u of actions.starUps) h[u.id] = 'up'
    return h
  }, [actions, summary])
  const rank = lobbyRank(round)
  const chips = actionChips(actions, t)
  const shops = allShops ? round.shops : round.shops.slice(0, 1)

  return (
    <div className="flex flex-col gap-4">
      {/* en-tête du round */}
      <div className="flex items-center gap-3 flex-wrap">
        {summary ? (
          <>
            <Placement p={g.placement} size="sm" />
            <div className="text-xl font-semibold font-[family-name:var(--font-display)]">{t('replay.end')}</div>
          </>
        ) : (
          <>
            <div className="text-2xl font-semibold font-[family-name:var(--font-display)] num">{round.stage}</div>
            <div className="flex items-center gap-1.5 text-sm text-ink-2">
              <RoundIcon r={round} className="size-3.5" />
              {roundName(round)}
            </div>
          </>
        )}
        <div className="flex-1" />
        {round.opponent && !summary && <span className="text-xs text-ink-3 truncate">{t('replay.vs', { name: round.opponent })}</span>}
        {round.winChance !== null && !summary && (
          <span className="text-xs text-ink-2 num">{t('replay.winChance', { p: Math.round(round.winChance * 100) })}</span>
        )}
        {round.outcome && !summary && (
          <span
            className={cx(
              'text-xs font-semibold px-2 py-1 rounded-md ring-1',
              round.outcome === 'victory' ? 'text-good bg-good/10 ring-good/25' : round.outcome === 'defeat' ? 'text-bad bg-bad/10 ring-bad/25' : 'text-ink-2 bg-white/5 ring-line'
            )}
          >
            {round.outcome === 'victory' ? '✓ ' : round.outcome === 'defeat' ? '✗ ' : ''}
            {t(`review.${round.outcome}` as 'review.victory')}
          </span>
        )}
      </div>

      {/* chiffres du round, façon interface du jeu */}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-2">
        <Hud
          icon={<Heart className="size-3" />}
          label={t('review.hp')}
          value={round.hpStart !== null && round.hpEnd !== null && round.hpStart !== round.hpEnd ? `${round.hpStart}→${round.hpEnd}` : round.hpEnd ?? round.hpStart ?? '–'}
        />
        <Hud icon={<Coins className="size-3" />} label={t('review.gold')} value={round.gold ?? '–'} />
        <Hud icon={<TrendingUp className="size-3" />} label={t('review.level')} value={round.level ?? '–'} sub={round.xp ? t('replay.xp', { xp: round.xp }) : undefined} />
        <Hud icon={<RefreshCw className="size-3" />} label={t('review.rolls')} value={round.rolls ?? '–'} />
        <Hud icon={<Trophy className="size-3" />} label={summary ? t('replay.final') : t('replay.lobbyPos')} value={summary ? ordinal(g.placement, lang) : rankLabel(rank, lang)} />
      </div>

      {!summary && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-3 mr-1">{t('replay.thisRound')}</span>
          {chips.length ? chips : <span className="text-xs text-ink-3">{t('replay.act.none')}</span>}
        </div>
      )}

      {/* plateau + lobby */}
      <div className="flex gap-5 items-start">
        <div
          ref={boardRef}
          className="flex-1 min-w-0 rounded-2xl bg-[radial-gradient(ellipse_at_center,rgb(255_255_255/0.035),transparent_70%)] ring-1 ring-line px-4 py-4 flex flex-col items-center gap-3"
        >
          {round.opponentBoard.length > 0 && !summary && (
            <>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-3 self-start">
                {t('replay.opponent')} · {round.opponent ?? '?'}
              </div>
              <HexBoard units={round.opponentBoard} size={Math.max(20, Math.round(hex * 0.6))} flip dim />
              <div className="w-full border-t border-dashed border-line-2 my-1" />
            </>
          )}
          <HexBoard units={round.board} size={hex} highlight={highlight} />
          {round.bench.length > 0 && (
            <div className="w-full pt-3 mt-1 border-t border-line flex flex-wrap justify-center gap-2">
              {round.bench.map((u, i) => (
                <Highlighted key={i} mark={highlight[u.id]} size={34}>
                  <UnitIcon unit={u} size={34} />
                </Highlighted>
              ))}
            </div>
          )}
        </div>
        <div className="hidden xl:block">
          <Lobby round={round} showOpponent={!summary} />
        </div>
      </div>

      {round.benchItems.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {round.benchItems.map((it, i) => (
            <div key={i} className="flex items-center gap-1.5 rounded-lg bg-panel-2 ring-1 ring-line pl-1 pr-2 py-1 text-xs">
              <ItemIcon item={it} size={20} />
              {it.name}
              {it.count > 1 && <span className="text-ink-3">×{it.count}</span>}
            </div>
          ))}
        </div>
      )}

      {round.shops.length > 0 && !summary && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">
              {round.shops.length > 1 ? t('replay.shops', { n: round.shops.length }) : t('review.shop')}
            </div>
            {round.shops.length > 1 && (
              <button onClick={() => setAllShops((x) => !x)} className="text-xs text-gold hover:text-gold-2 cursor-pointer">
                {allShops ? t('review.less') : t('common.seeAll')}
              </button>
            )}
          </div>
          <div className="flex flex-col gap-2">
            {shops.map((s, i) => (
              <div key={i} className="flex gap-2">
                {s.map((slot, j) => (
                  <div key={j} className={cx('relative rounded-lg', slot.bought && 'ring-2 ring-good/70 ring-offset-2 ring-offset-panel')}>
                    <UnitIcon unit={{ id: slot.id, name: slot.name, cost: slot.cost, stars: null, items: [] }} size={34} showItems={false} />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ----------------------------------------------------------------------------- panneau du coach

function CoachAvatar() {
  return (
    <svg viewBox="0 0 32 32" className="size-9 shrink-0" aria-hidden>
      <path d="M16 2 28 9v14l-12 7-12-7V9z" fill="#e9b949" />
      <path d="M10 20.5 14.5 14l3 3.5L22 11" stroke="#1a1305" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Bubble({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <div className="flex gap-3 items-start">
      <CoachAvatar />
      <div
        className="relative flex-1 min-w-0 rounded-2xl rounded-tl-md bg-panel-2 ring-1 ring-line px-4 py-3.5 animate-rise"
        style={color ? { boxShadow: `inset 3px 0 0 ${color}` } : undefined}
      >
        {children}
      </div>
    </div>
  )
}

function Progress({ job, rounds }: { job: JobState; rounds: RoundSnap[] }) {
  const { t } = useI18n()
  const stage = job.status?.startsWith('ANNOTATING:') ? job.status.slice(11) : null
  const i = stage ? rounds.findIndex((r) => r.stage === stage) : -1
  const pct = i >= 0 ? ((i + 1) / rounds.length) * 100 : job.status === 'SAVING' && job.text ? 100 : 0
  return (
    <div className="flex flex-col gap-2">
      <JobStatus job={job} />
      {(stage || pct > 0) && (
        <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
          <div className="h-full rounded-full bg-gold transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  )
}

function CoachPanel({
  g,
  index,
  note,
  job,
  coach,
  onStart,
  onRound,
  onAnalyze
}: {
  g: GameRecord
  index: number
  note: MoveNote | undefined
  job: JobState | null
  coach: CoachFile | null | undefined
  onStart: () => void
  onRound: (stage: string) => void
  onAnalyze: () => void
}) {
  const { t, lang } = useI18n()
  const money = moneyFor(lang)
  const plan = useUi((s) => s.settings?.model)
  const running = isRunning(job)
  const moves = g.moves ?? []

  if (index < 0) {
    // résumé de la partie
    return (
      <div className="flex flex-col gap-4">
        <Bubble>
          {running && job ? (
            <div className="flex flex-col gap-3">
              <Progress job={job} rounds={g.rounds} />
              {job.text && <Markdown text={job.text} streaming={job.status === 'WRITING'} onRound={onRound} />}
            </div>
          ) : moves.length ? (
            <div className="flex flex-col gap-4">
              <Accuracy moves={moves} stack />
              {g.debrief && <Markdown text={g.debrief} onRound={onRound} className="text-[14px]" />}
            </div>
          ) : g.debrief ? (
            <div className="flex flex-col gap-3">
              <Markdown text={g.debrief} onRound={onRound} className="text-[14px]" />
              <div className="text-xs text-ink-3 border-t border-line pt-3">{t('replay.oldDebrief')}</div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-[15px] leading-relaxed">{t('replay.analyzeText')}</p>
              <div className="flex items-center gap-3">
                <Button variant="primary" icon={<Sparkles className="size-4" />} onClick={onAnalyze}>
                  {t('replay.analyze')}
                </Button>
                <span className="text-xs text-ink-3">{t('common.cost', { cost: money(estimateCost(plan, 'debrief')) })}</span>
              </div>
            </div>
          )}
          {job?.error && (
            <div className="mt-3">
              <JobError job={job} onRetry={onAnalyze} />
            </div>
          )}
        </Bubble>
        {!running && (
          <div className="flex items-center gap-2">
            <Button variant="primary" className="flex-1" onClick={onStart} icon={<Play className="size-4" />}>
              {t('replay.start')}
            </Button>
            {g.debrief && (
              <Button variant="ghost" size="sm" icon={<RotateCcw className="size-3.5" />} onClick={onAnalyze}>
                {t('replay.redo')}
              </Button>
            )}
          </div>
        )}
      </div>
    )
  }

  const round = g.rounds[index]
  if (!note) {
    return (
      <Bubble>
        {running && job ? (
          <div className="flex flex-col gap-2">
            <Progress job={job} rounds={g.rounds} />
            <div className="text-sm text-ink-3">{t('replay.waiting')}</div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="text-sm text-ink-2">{t('replay.noNote')}</div>
            {!moves.length && (
              <div>
                <Button variant="secondary" size="sm" icon={<Sparkles className="size-3.5" />} onClick={onAnalyze}>
                  {t('replay.analyze')}
                </Button>
              </div>
            )}
          </div>
        )}
      </Bubble>
    )
  }
  const focus = note.focusId ? coach?.focus.find((f) => f.id === note.focusId) : undefined
  return (
    <Bubble color={RATING_COLOR[note.rating]}>
      <div key={round.stage} className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2.5">
          <RatingBadge rating={note.rating} size={26} />
          <span className="font-semibold text-[15px]" style={{ color: RATING_COLOR[note.rating] }}>
            {t(`rating.${note.rating}` as 'rating.best')}
          </span>
          <span className="ml-auto text-xs text-ink-3 num">{round.stage}</span>
        </div>
        <div className="font-semibold text-[15px] leading-snug">{note.title}</div>
        <p className="text-[14px] leading-relaxed text-ink-2">{note.comment}</p>
        {note.better && (
          <div className="rounded-xl bg-[#81b64c]/10 ring-1 ring-[#81b64c]/30 px-3 py-2.5 flex gap-2.5 items-start">
            <RatingBadge rating="best" size={18} className="mt-0.5" />
            <div className="text-[13px] leading-relaxed">
              <span className="font-semibold text-[#9fd06a]">{t('replay.better')} : </span>
              {note.better}
            </div>
          </div>
        )}
        <LawHint key={`${round.stage}-${note.law ?? ''}`} id={note.law} />
        {focus && (
          <div className="flex items-center gap-1.5 text-xs text-gold">
            <Target className="size-3.5" />
            <span className="text-ink-3">{t('replay.focus')} :</span>
            <span className="truncate">{focus.title}</span>
          </div>
        )}
      </div>
    </Bubble>
  )
}

// ----------------------------------------------------------------------------- liste des coups

function MoveList({
  rounds,
  notes,
  selected,
  keyOnly,
  onSelect
}: {
  rounds: RoundSnap[]
  notes: Map<string, MoveNote>
  selected: number
  keyOnly: boolean
  onSelect: (i: number) => void
}) {
  const { t } = useI18n()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector(`[data-i="${selected}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [selected])
  const hasKey = [...notes.values()].some((n) => isKeyRating(n.rating))
  return (
    <div ref={ref} className="flex flex-col py-1">
      <button
        data-i={-1}
        onClick={() => onSelect(-1)}
        className={cx('mx-2 h-9 px-3 rounded-lg flex items-center gap-2.5 text-[13px] cursor-pointer transition', selected === -1 ? 'bg-gold/12 text-gold font-semibold' : 'text-ink-2 hover:bg-white/5')}
      >
        <Trophy className="size-3.5" />
        {t('replay.summary')}
      </button>
      {rounds.map((r, i) => {
        const note = notes.get(r.stage)
        const newStage = i === 0 || rounds[i - 1].stage.split('-')[0] !== r.stage.split('-')[0]
        const faded = keyOnly && hasKey && !isKeyRating(note?.rating)
        return (
          <div key={i}>
            {newStage && <div className="px-5 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-3">Stage {r.stage.split('-')[0]}</div>}
            <button
              data-i={i}
              onClick={() => onSelect(i)}
              className={cx(
                'mx-2 w-[calc(100%-1rem)] min-h-9 px-3 py-1.5 rounded-lg flex items-center gap-2.5 text-left cursor-pointer transition',
                i === selected ? 'bg-gold/12 ring-1 ring-gold/30' : 'hover:bg-white/5',
                faded && i !== selected && 'opacity-40'
              )}
            >
              <span className={cx('w-7 text-xs num font-semibold shrink-0', i === selected ? 'text-gold' : 'text-ink-2')}>{r.stage}</span>
              <RoundIcon r={r} className="size-3 text-ink-3 shrink-0" />
              <span className={cx('flex-1 min-w-0 truncate text-[13px]', note ? 'text-ink' : 'text-ink-3')}>
                {note?.title ?? actionsShort(roundActions(rounds, i), t)}
              </span>
              {r.outcome && <span className={cx('size-1.5 rounded-full shrink-0', r.outcome === 'victory' ? 'bg-good' : r.outcome === 'defeat' ? 'bg-bad' : 'bg-ink-3')} />}
              {note && <RatingBadge rating={note.rating} size={18} />}
            </button>
          </div>
        )
      })}
    </div>
  )
}

function IconBtn({ onClick, label, children, disabled }: { onClick: () => void; label: string; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="h-10 w-10 grid place-items-center rounded-lg bg-panel-3 ring-1 ring-line text-ink-2 hover:text-ink hover:bg-[#252c3e] disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition active:scale-95"
    >
      {children}
    </button>
  )
}

// ----------------------------------------------------------------------------- page

export function Replay({ id, stage }: { id: string; stage?: string }) {
  const { t } = useI18n()
  const { data: g } = useData(() => window.api.games.get(id), [id])
  const { data: coach } = useData(() => window.api.coach.get(), [])
  const jobKey = `debrief:${id}`
  const job = useJobDone(jobKey, (j) => {
    if (!j.error) ui.bump()
  })
  const running = isRunning(job)
  const analyze = () => runJob(jobKey, () => window.api.coach.debrief(id))

  const rounds = g?.rounds ?? []
  const n = rounds.length
  const notes = useMemo(() => new Map((g?.moves ?? []).map((m) => [m.stage, m])), [g])
  const hasKey = useMemo(() => [...notes.values()].some((m) => isKeyRating(m.rating)), [notes])
  const [sel, setSel] = useState(-1) // -1 = résumé
  const [keyOnly, setKeyOnly] = useState(false)
  const [playing, setPlaying] = useState(false)

  // arrivée depuis un lien [[ROUND x-y]]
  useEffect(() => {
    if (!stage || !n) return
    const i = rounds.findIndex((r) => r.stage === stage)
    if (i >= 0) setSel(i)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, n])

  const nextIndex = (cur: number, dir: 1 | -1): number => {
    let i = cur + dir
    if (keyOnly && hasKey) while (i >= 0 && i < n && !isKeyRating(notes.get(rounds[i].stage)?.rating)) i += dir
    if (i >= n) return cur
    return Math.max(i, -1)
  }
  const go = (dir: 1 | -1) => setSel((cur) => nextIndex(cur, dir))
  const select = (i: number) => {
    setPlaying(false)
    setSel(i)
  }
  const atEnd = nextIndex(sel, 1) === sel

  // lecture automatique
  useEffect(() => {
    if (!playing) return
    if (atEnd) {
      setPlaying(false)
      return
    }
    const timer = setTimeout(() => setSel((cur) => nextIndex(cur, 1)), AUTOPLAY_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, sel, atEnd])

  // clavier : ← → début/fin, espace = lecture
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && /INPUT|TEXTAREA|SELECT/.test(el.tagName)) return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        setPlaying(false)
        go(1)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setPlaying(false)
        go(-1)
      } else if (e.key === 'Home') select(-1)
      else if (e.key === 'End') select(n - 1)
      else if (e.key === ' ' && el?.tagName !== 'BUTTON') {
        e.preventDefault()
        setPlaying((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!g) return <Shell title="">{null}</Shell>

  const title = (
    <div className="flex items-center gap-3 min-w-0">
      <button onClick={() => ui.back()} className="flex items-center gap-2 text-ink-2 hover:text-ink cursor-pointer" aria-label={t('common.back')}>
        <ArrowLeft className="size-4" />
      </button>
      <Placement p={g.placement} size="sm" />
      <span className="truncate">
        {t('replay.title')} · {g.comp}
      </span>
    </div>
  )

  if (!n)
    return (
      <Shell title={title}>
        <div className="flex items-start gap-3 rounded-xl bg-chart-dot/8 ring-1 ring-chart-dot/20 px-4 py-3 text-sm text-ink-2 mt-4">
          <Wifi className="size-4.5 text-chart-dot shrink-0 mt-0.5" />
          {t('replay.noTimeline')}
        </div>
      </Shell>
    )

  // résumé : le dernier round dont le plateau a ses positions (le tout dernier instantané ne les a pas toujours)
  const lastPlaced = rounds.findLastIndex((r) => r.board.some((u) => u.loc))
  const viewIndex = sel < 0 ? (lastPlaced >= 0 ? lastPlaced : n - 1) : sel
  const startReview = () => select(keyOnly && hasKey ? nextIndex(-1, 1) : 0)

  return (
    <Shell full title={title}>
      <div className="h-full grid grid-cols-[minmax(0,1fr)_clamp(300px,30vw,380px)] gap-5">
        {/* la partie */}
        <div className="min-h-0 flex flex-col rounded-2xl bg-panel ring-1 ring-line overflow-hidden">
          <div className="px-5 pt-4 pb-2 border-b border-line">
            <ReplayGraph rounds={rounds} notes={notes} placement={g.placement} selected={sel} onSelect={select} height={88} />
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">
            <RoundView g={g} index={viewIndex} summary={sel < 0} />
          </div>
        </div>

        {/* le coach */}
        <div className="min-h-0 flex flex-col rounded-2xl bg-panel ring-1 ring-line overflow-hidden">
          <div className="shrink-0 max-h-[55%] overflow-y-auto p-4 border-b border-line">
            <CoachPanel
              g={g}
              index={sel}
              note={sel >= 0 ? notes.get(rounds[sel].stage) : undefined}
              job={job}
              coach={coach}
              onStart={startReview}
              onRound={(s) => select(Math.max(rounds.findIndex((r) => r.stage === s), -1))}
              onAnalyze={analyze}
            />
          </div>
          <div className="shrink-0 flex items-center justify-between px-4 pt-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">{t('replay.moves')}</div>
            {hasKey && (
              <button
                onClick={() => setKeyOnly((k) => !k)}
                title={t('replay.keyOnlyHint')}
                className={cx(
                  'h-7 px-2.5 rounded-full text-xs ring-1 flex items-center gap-1.5 cursor-pointer transition',
                  keyOnly ? 'bg-gold/12 text-gold ring-gold/30' : 'bg-panel-2 text-ink-2 ring-line hover:text-ink'
                )}
              >
                <span className={cx('size-1.5 rounded-full', keyOnly ? 'bg-gold' : 'bg-ink-3')} />
                {t('replay.keyOnly')}
              </button>
            )}
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            <MoveList rounds={rounds} notes={notes} selected={sel} keyOnly={keyOnly} onSelect={select} />
          </div>
          <div className="shrink-0 border-t border-line p-3 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <IconBtn label={t('replay.first')} onClick={() => select(-1)} disabled={sel < 0}>
                <ChevronsLeft className="size-4" />
              </IconBtn>
              <IconBtn
                label={t('replay.prev')}
                onClick={() => {
                  setPlaying(false)
                  go(-1)
                }}
                disabled={sel < 0}
              >
                <ChevronLeft className="size-4" />
              </IconBtn>
              <IconBtn label={playing ? t('replay.pause') : t('replay.play')} onClick={() => setPlaying((p) => !p)} disabled={atEnd && !playing}>
                {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
              </IconBtn>
              <IconBtn label={t('replay.last')} onClick={() => select(n - 1)} disabled={sel === n - 1}>
                <ChevronsRight className="size-4" />
              </IconBtn>
              <Button
                variant="primary"
                className="flex-1 h-10"
                onClick={() => {
                  setPlaying(false)
                  go(1)
                }}
                disabled={atEnd}
              >
                {t('replay.next')}
                <ChevronRight className="size-4" />
              </Button>
            </div>
            <div className="text-[10px] text-ink-3 text-center">{t('replay.keys')}</div>
          </div>
        </div>
      </div>
    </Shell>
  )
}

