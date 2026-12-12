import { ArrowLeft, Check, Coins, Heart, MessagesSquare, RefreshCw, RotateCcw, Send, TrendingUp, Trophy } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { RoundSnap, UnitSnap } from '@shared/types'
import { extractRounds, Markdown } from '../components/Markdown'
import { Shell } from '../components/Shell'
import { Button, cx, ItemIcon, JobError, JobStatus, Placement, UnitIcon } from '../components/ui'
import { useI18n } from '../i18n'
import { moneyFor } from '../lib/format'
import { clearJob, isRunning, runJob } from '../lib/jobs'
import { ui } from '../lib/store'
import { useData } from '../lib/useData'
import { useJobDone } from '../lib/useJobDone'

// ----------------------------------------------------------------------------- plateau hexagonal

function HexBoard({ units, size = 42, flip }: { units: UnitSnap[]; size?: number; flip?: boolean }) {
  const placed = units.filter((u) => u.loc && /^[A-D][1-7]$/.test(u.loc))
  const loose = units.filter((u) => !placed.includes(u))
  const rows = flip ? ['D', 'C', 'B', 'A'] : ['A', 'B', 'C', 'D']
  const gap = 4
  const cell = size + gap
  if (!placed.length && !loose.length) return <div className="text-xs text-ink-3 py-2">—</div>
  return (
    <div>
      {placed.length > 0 && (
        <div className="flex flex-col" style={{ gap: 2 }}>
          {rows.map((r, ri) => (
            <div key={r} className="flex" style={{ gap, paddingLeft: ri % 2 === 1 ? cell / 2 : 0 }}>
              {Array.from({ length: 7 }).map((_, c) => {
                const u = placed.find((x) => x.loc === `${r}${c + 1}`)
                return (
                  <div key={c} style={{ width: size, height: size + (u?.items.length ? 14 : 0) }} className="relative">
                    {u ? (
                      <UnitIcon unit={u} size={size} />
                    ) : (
                      <div
                        className="bg-white/[0.03]"
                        style={{
                          width: size,
                          height: size,
                          clipPath: 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)'
                        }}
                      />
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
      {loose.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-2">
          {loose.map((u, i) => (
            <UnitIcon key={i} unit={u} size={size} />
          ))}
        </div>
      )}
    </div>
  )
}

// ----------------------------------------------------------------------------- panneau du round

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-panel-2 ring-1 ring-line px-3 py-2 min-w-0">
      <div className="flex items-center gap-1.5 text-[11px] text-ink-3">
        {icon}
        {label}
      </div>
      <div className="text-[15px] font-semibold mt-0.5 num truncate">{value}</div>
    </div>
  )
}

function Block({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">{title}</div>
        {right}
      </div>
      {children}
    </div>
  )
}

function RoundPanel({ round }: { round: RoundSnap }) {
  const { t } = useI18n()
  const [allShops, setAllShops] = useState(false)
  useEffect(() => setAllShops(false), [round])
  const outcome = round.outcome ? t(`review.${round.outcome}` as 'review.victory') : null
  const shops = allShops ? round.shops : round.shops.slice(0, 1)
  const maxHp = Math.max(100, ...round.lobby.map((p) => p.hp ?? 0))
  return (
    <div className="flex flex-col gap-5 animate-fade-in">
      <div className="flex items-center gap-3">
        <div className="text-2xl font-semibold font-[family-name:var(--font-display)]">{round.stage}</div>
        <div className="text-sm text-ink-2 truncate">{round.name}</div>
        <div className="flex-1" />
        {outcome && (
          <span
            className={cx(
              'text-xs font-semibold px-2 py-1 rounded-md ring-1',
              round.outcome === 'victory' ? 'text-good bg-good/10 ring-good/25' : round.outcome === 'defeat' ? 'text-bad bg-bad/10 ring-bad/25' : 'text-ink-2 bg-white/5 ring-line'
            )}
          >
            {round.outcome === 'victory' ? '✓ ' : round.outcome === 'defeat' ? '✗ ' : ''}
            {outcome}
          </span>
        )}
      </div>

      <div className="grid grid-cols-5 gap-2">
        <Stat
          icon={<Heart className="size-3" />}
          label={t('review.hp')}
          value={round.hpStart !== null && round.hpEnd !== null && round.hpStart !== round.hpEnd ? `${round.hpStart}→${round.hpEnd}` : round.hpEnd ?? round.hpStart ?? '–'}
        />
        <Stat icon={<Coins className="size-3" />} label={t('review.gold')} value={round.gold ?? '–'} />
        <Stat icon={<TrendingUp className="size-3" />} label={t('review.level')} value={round.level ?? '–'} />
        <Stat icon={<RefreshCw className="size-3" />} label={t('review.rolls')} value={round.rolls ?? '–'} />
        <Stat icon={<Trophy className="size-3" />} label={t('review.win')} value={round.winChance !== null ? `${Math.round(round.winChance * 100)}%` : '–'} />
      </div>

      <Block title={t('review.board')}>
        <HexBoard units={round.board} />
      </Block>

      {round.bench.length > 0 && (
        <Block title={t('review.bench')}>
          <div className="flex flex-wrap gap-2">
            {round.bench.map((u, i) => (
              <UnitIcon key={i} unit={u} size={36} />
            ))}
          </div>
        </Block>
      )}

      {round.benchItems.length > 0 && (
        <Block title={t('review.items')}>
          <div className="flex flex-wrap gap-2">
            {round.benchItems.map((it, i) => (
              <div key={i} className="flex items-center gap-1.5 rounded-lg bg-panel-2 ring-1 ring-line pl-1 pr-2 py-1 text-xs">
                <ItemIcon item={it} size={20} />
                {it.name}
                {it.count > 1 && <span className="text-ink-3">×{it.count}</span>}
              </div>
            ))}
          </div>
        </Block>
      )}

      {round.shops.length > 0 && (
        <Block
          title={round.shops.length > 1 ? t('review.shops', { n: round.shops.length }) : t('review.shop')}
          right={
            round.shops.length > 1 && (
              <button onClick={() => setAllShops((x) => !x)} className="text-xs text-gold hover:text-gold-2 cursor-pointer">
                {allShops ? t('review.less') : t('common.seeAll')}
              </button>
            )
          }
        >
          <div className="flex flex-col gap-2">
            {shops.map((s, i) => (
              <div key={i} className="flex gap-2">
                {s.map((slot, j) => (
                  <div key={j} className="relative">
                    <UnitIcon unit={{ id: slot.id, name: slot.name, cost: slot.cost, stars: null, items: [] }} size={34} showItems={false} />
                    {slot.bought && (
                      <span className="absolute -bottom-1 -right-1 size-4 rounded-full bg-good text-bg grid place-items-center ring-2 ring-panel">
                        <Check className="size-2.5" strokeWidth={4} />
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </Block>
      )}

      {round.opponentBoard.length > 0 && (
        <Block title={t('review.opponent', { name: round.opponent ?? '?' })}>
          <HexBoard units={round.opponentBoard} size={32} flip />
        </Block>
      )}

      {round.lobby.length > 0 && (
        <Block title={t('review.lobby')}>
          <div className="flex flex-col gap-1">
            {round.lobby.map((p) => (
              <div key={p.name} className="flex items-center gap-2 text-xs">
                <span className={cx('w-28 truncate', p.me ? 'text-gold font-semibold' : 'text-ink-2')}>{p.name}</span>
                <div className="flex-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
                  <div
                    className={cx('h-full rounded-full', p.me ? 'bg-gold' : 'bg-ink-3')}
                    style={{ width: `${Math.max(0, ((p.hp ?? 0) / maxHp) * 100)}%` }}
                  />
                </div>
                <span className="w-7 text-right num text-ink-2">{p.hp ?? 0}</span>
                <span className="w-12 text-right num text-ink-3 whitespace-nowrap">{t('games.level', { n: p.level ?? '?' })}</span>
              </div>
            ))}
          </div>
        </Block>
      )}
    </div>
  )
}

function Scrubber({ rounds, selected, onSelect }: { rounds: RoundSnap[]; selected: number; onSelect: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector(`[data-i="${selected}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  }, [selected])
  return (
    <div ref={ref} className="flex gap-1 overflow-x-auto pb-2 -mx-1 px-1">
      {rounds.map((r, i) => {
        const newStage = i === 0 || rounds[i - 1].stage.split('-')[0] !== r.stage.split('-')[0]
        return (
          <button
            key={i}
            data-i={i}
            onClick={() => onSelect(i)}
            className={cx(
              'shrink-0 h-8 px-2 rounded-md text-xs font-medium num relative cursor-pointer transition',
              newStage && i > 0 && 'ml-2',
              i === selected ? 'bg-gold text-gold-ink' : 'bg-panel-2 text-ink-2 hover:bg-panel-3 hover:text-ink'
            )}
            title={r.name}
          >
            {r.stage}
            {r.outcome && i !== selected && (
              <span className={cx('absolute bottom-0.5 left-1/2 -translate-x-1/2 size-1 rounded-full', r.outcome === 'victory' ? 'bg-good' : r.outcome === 'defeat' ? 'bg-bad' : 'bg-ink-3')} />
            )}
          </button>
        )
      })}
    </div>
  )
}

// ----------------------------------------------------------------------------- page

export function Review({ id }: { id: string }) {
  const { t, lang } = useI18n()
  const money = moneyFor(lang)
  const { data: g } = useData(() => window.api.games.get(id), [id])
  const { data: session } = useData(() => window.api.review.get(id), [id])
  const key = `review:${id}`
  const job = useJobDone(key, (j) => {
    if (!j.error) ui.bump()
  })
  const running = isRunning(job)
  const [input, setInput] = useState('')
  const [selected, setSelected] = useState(0)
  const chatRef = useRef<HTMLDivElement>(null)

  const rounds = g?.rounds ?? []
  const messages = session?.display ?? []
  const streamingText = running ? job?.text ?? '' : ''

  const selectStage = (stage: string) => {
    const i = rounds.findIndex((r) => r.stage === stage)
    if (i >= 0) setSelected(i)
  }

  // Le panneau suit le dernier round cité par le coach.
  const lastCited = useMemo(() => {
    const texts = [...messages.filter((m) => m.role === 'coach').map((m) => m.text), streamingText]
    for (let i = texts.length - 1; i >= 0; i--) {
      const r = extractRounds(texts[i])
      if (r.length) return r[r.length - 1]
    }
    return null
  }, [messages, streamingText])
  useEffect(() => {
    if (lastCited) selectStage(lastCited)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastCited, rounds.length])

  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages.length, streamingText.length > 0, Math.floor(streamingText.length / 200)])

  const send = (text: string | null) => {
    if (running) return
    runJob(key, () => window.api.review.send(id, text))
    setInput('')
  }
  const restart = async () => {
    await window.api.review.reset(id)
    clearJob(key)
    ui.bump()
  }

  if (!g) return <Shell title="">{null}</Shell>
  const started = messages.length > 0 || running

  return (
    <Shell
      full
      title={
        <div className="flex items-center gap-3">
          <button onClick={() => ui.back()} className="flex items-center gap-2 text-ink-2 hover:text-ink cursor-pointer">
            <ArrowLeft className="size-4" />
          </button>
          <Placement p={g.placement} size="sm" />
          <span className="truncate">
            {t('review.title')} · {g.comp}
          </span>
        </div>
      }
      actions={
        started &&
        !running && (
          <div className="flex items-center gap-3">
            {session?.cost ? <span className="text-xs text-ink-3">{t('review.cost', { cost: money(session.cost) })}</span> : null}
            <Button variant="ghost" size="sm" icon={<RotateCcw className="size-3.5" />} onClick={restart}>
              {t('review.restart')}
            </Button>
          </div>
        )
      }
    >
      <div className="h-full grid grid-cols-[minmax(0,1fr)_minmax(0,520px)] gap-5">
        {/* conversation */}
        <div className="min-h-0 flex flex-col rounded-2xl bg-panel ring-1 ring-line overflow-hidden">
          <div ref={chatRef} className="flex-1 overflow-y-auto px-6 py-6 flex flex-col gap-5">
            {!started && (
              <div className="m-auto max-w-md text-center flex flex-col items-center gap-4 animate-rise">
                <div className="size-14 rounded-2xl bg-gold/10 ring-1 ring-gold/25 grid place-items-center text-gold">
                  <MessagesSquare className="size-7" />
                </div>
                <p className="text-ink-2 leading-relaxed">{t('review.intro')}</p>
                <Button variant="primary" size="lg" onClick={() => send(null)}>
                  {t('review.start')}
                </Button>
                <span className="text-xs text-ink-3">{t('common.cost', { cost: money(1) })}</span>
              </div>
            )}
            {messages.map((m, i) =>
              m.role === 'coach' ? (
                <CoachBubble key={i}>
                  <Markdown text={m.text} onRound={selectStage} />
                </CoachBubble>
              ) : (
                <div key={i} className="self-end max-w-[80%] rounded-2xl rounded-br-md bg-panel-3 px-4 py-2.5 text-[15px] whitespace-pre-wrap animate-rise">
                  {m.text}
                </div>
              )
            )}
            {running && job && (
              <CoachBubble>
                {job.text ? <Markdown text={job.text} streaming onRound={selectStage} /> : <JobStatus job={job} />}
              </CoachBubble>
            )}
            {job?.error && <JobError job={job} />}
          </div>
          {started && (
            <div className="border-t border-line p-3 flex flex-col gap-2">
              {!running && (
                <div className="flex gap-2 flex-wrap">
                  {[t('review.quick.next'), t('review.quick.why'), t('review.quick.dunno')].map((q) => (
                    <button
                      key={q}
                      onClick={() => send(q)}
                      className="h-7 px-3 rounded-full text-xs bg-panel-2 ring-1 ring-line text-ink-2 hover:text-ink hover:ring-line-2 cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-end gap-2">
                <textarea
                  value={input}
                  rows={1}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      if (input.trim()) send(input.trim())
                    }
                  }}
                  placeholder={t('review.placeholder')}
                  className="flex-1 resize-none max-h-32 min-h-11 rounded-xl bg-panel-2 ring-1 ring-line focus:ring-gold/40 outline-none px-4 py-3 text-[15px] placeholder:text-ink-3 field-sizing-content"
                />
                <Button variant="primary" className="h-11 w-11 !px-0" disabled={!input.trim() || running} onClick={() => send(input.trim())} aria-label={t('review.send')}>
                  <Send className="size-4" />
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* panneau du round */}
        <div className="min-h-0 flex flex-col rounded-2xl bg-panel ring-1 ring-line overflow-hidden">
          {rounds.length ? (
            <>
              <div className="px-5 pt-4 border-b border-line">
                <Scrubber rounds={rounds} selected={selected} onSelect={setSelected} />
              </div>
              <div className="flex-1 overflow-y-auto px-5 py-5">{rounds[selected] && <RoundPanel round={rounds[selected]} />}</div>
            </>
          ) : (
            <div className="m-auto text-sm text-ink-3 px-8 text-center">{t('review.noRounds')}</div>
          )}
        </div>
      </div>
    </Shell>
  )
}

function CoachBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3 max-w-[92%] animate-rise">
      <svg viewBox="0 0 32 32" className="size-7 shrink-0 mt-0.5" aria-hidden>
        <path d="M16 2 28 9v14l-12 7-12-7V9z" fill="#e9b949" />
        <path d="M10 20.5 14.5 14l3 3.5L22 11" stroke="#1a1305" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="min-w-0 flex-1 pt-0.5">{children}</div>
    </div>
  )
}
