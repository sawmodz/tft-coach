import { ArrowRight, BookOpen, Coffee, Flag, PictureInPicture2, Sparkles, Swords } from 'lucide-react'
import { useMemo } from 'react'
import { CURRICULUM, lessonById, parseRank, RANKS } from '@shared/curriculum'
import { estimateCost } from '@shared/models'
import { FocusCard, GameList, ImportButton, LinkInput } from '../components/blocks'
import { Markdown } from '../components/Markdown'
import { Shell } from '../components/Shell'
import { Button, Card, Empty, JobError, JobStatus, SectionTitle, StatTile } from '../components/ui'
import { useI18n } from '../i18n'
import { moneyFor, rankIndex, rankLabel, RANK_COLORS, stats, tierLabel } from '../lib/format'
import { isRunning, runJob } from '../lib/jobs'
import { ui, useUi } from '../lib/store'
import { useData } from '../lib/useData'
import { useJobDone } from '../lib/useJobDone'

function RankCard({ rankText, goal }: { rankText: string | null; goal: string }) {
  const { t, lang } = useI18n()
  const r = parseRank(rankText)
  const goalIdx = rankIndex(goal, 'IV')
  const cur = r ? rankIndex(r.tier, r.division) + Math.min(r.lp, 99) / 100 : 0
  const pct = goalIdx > 0 ? Math.min(100, Math.max(3, (cur / goalIdx) * 100)) : 0
  const left = r ? Math.max(0, Math.ceil(goalIdx - cur)) : null
  return (
    <Card className="p-5 flex flex-col justify-between gap-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-xs text-ink-2">{t('rank.current')}</div>
          <div className="text-xl font-semibold mt-1 flex items-center gap-2.5">
            {r && <span className="size-3 rounded-full" style={{ background: RANK_COLORS[r.tier] }} />}
            {rankLabel(rankText, lang) ?? t('rank.unknown')}
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs text-ink-2">{t('rank.goal')}</div>
          <div className="text-xl font-semibold mt-1 flex items-center gap-2.5 justify-end">
            <Flag className="size-4" style={{ color: RANK_COLORS[goal] }} />
            {tierLabel(goal, lang)}
          </div>
        </div>
      </div>
      <div>
        <div className="relative h-2.5 rounded-full bg-white/5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-gold/60 to-gold transition-all duration-700"
            style={{ width: `${pct}%` }}
          />
          {/* repères : début de chaque palier jusqu'à l'objectif */}
          {RANKS.slice(1, RANKS.indexOf(goal as (typeof RANKS)[number]) + 1).map((tier) => (
            <span
              key={tier}
              title={tierLabel(tier, lang)}
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 size-2 rounded-full ring-2 ring-panel"
              style={{ left: `${(rankIndex(tier, 'IV') / goalIdx) * 100}%`, background: RANK_COLORS[tier] }}
            />
          ))}
        </div>
        <div className="text-xs text-ink-3 mt-2">
          {left === null ? '' : left === 0 ? t('rank.reached') : t('rank.toGo', { n: left })}
        </div>
      </div>
    </Card>
  )
}

export function Home() {
  const { t, lang } = useI18n()
  const settings = useUi((s) => s.settings)!
  const { data: games } = useData(() => window.api.games.list())
  const { data: coach } = useData(() => window.api.coach.get())
  const { data: ranks } = useData(() => window.api.rank.history())
  const { data: lessons } = useData(() => window.api.lessons.list())
  const money = moneyFor(lang)

  const assessJob = useJobDone('assess', (j) => {
    if (!j.error) ui.bump()
  })
  const bilanJob = useJobDone('bilan', (j) => {
    if (!j.error) ui.bump()
  })

  const last10 = useMemo(() => stats((games ?? []).slice(0, 10)), [games])
  const prev10 = useMemo(() => stats((games ?? []).slice(10, 20)), [games])
  const tilt = (games ?? []).length >= 3 && (games ?? []).slice(0, 3).every((g) => g.placement > 4) && Date.now() - (games?.[0]?.date ?? 0) < 6 * 3600e3
  const active = coach?.focus.filter((f) => f.status === 'active') ?? []
  const todo = (games ?? []).filter((g) => !g.debriefed).slice(0, 3)
  const lastBilan = coach?.bilans[coach.bilans.length - 1]
  const sinceBilan = lastBilan ? (games ?? []).filter((g) => g.date > lastBilan.at).length : 0
  const next = lessonById(coach?.nextLesson) ?? CURRICULUM.find((m) => lessons?.[m.id]?.status !== 'done')
  const rankText = ranks?.[ranks.length - 1]?.text ?? null

  if (!games || !coach) return <Shell title={t('nav.home')}>{null}</Shell>

  const name = settings.account?.name
  const assessing = isRunning(assessJob)

  return (
    <Shell title={name ? t('home.hello', { name }) : t('home.helloAnon')}>
      <div className="flex flex-col gap-8 animate-fade-in">
        {/* rang + stats */}
        <div className="grid grid-cols-[1.25fr_1fr] gap-4">
          <RankCard rankText={rankText} goal={settings.goal} />
          <div className="grid grid-cols-2 gap-3">
            <StatTile
              label={t('stat.avg')}
              value={last10 ? last10.avg.toFixed(2).replace('.', lang === 'fr' ? ',' : '.') : '–'}
              sub={
                last10 && prev10
                  ? `${last10.avg <= prev10.avg ? '▲' : '▼'} ${Math.abs(last10.avg - prev10.avg).toFixed(2)} ${t('stat.vsPrev')}`
                  : t('home.lastTen')
              }
              tone={last10 && prev10 ? (last10.avg <= prev10.avg ? 'good' : 'bad') : undefined}
            />
            <StatTile
              label={t('stat.top4')}
              value={last10 ? `${Math.round(last10.top4 * 100)}%` : '–'}
              sub={
                last10 && prev10
                  ? `${last10.top4 >= prev10.top4 ? '▲' : '▼'} ${Math.abs(Math.round((last10.top4 - prev10.top4) * 100))} pts ${t('stat.vsPrev')}`
                  : t('home.lastTen')
              }
              tone={last10 && prev10 ? (last10.top4 >= prev10.top4 ? 'good' : 'bad') : undefined}
            />
            <StatTile label={t('stat.wins')} value={last10?.wins ?? '–'} sub={t('home.lastTen')} />
            <StatTile label={t('stat.games')} value={games.length} sub={`${games.filter((g) => g.debriefed).length} ${t('games.debriefed').toLowerCase()}`} />
          </div>
        </div>

        {/* import */}
        <div className="flex items-center gap-4 flex-wrap">
          <ImportButton size="lg" />
          <LinkInput />
          <div className="flex-1" />
          {coach.assessmentDone && (
            <Button variant="ghost" icon={<PictureInPicture2 className="size-4" />} title={t('home.miniHint')} onClick={() => window.api.mini.open()}>
              {t('home.miniBtn')}
            </Button>
          )}
        </div>

        {tilt && (
          <div className="flex items-center gap-3 rounded-xl bg-warn/10 ring-1 ring-warn/25 px-4 py-3 text-sm animate-rise">
            <Coffee className="size-5 text-warn shrink-0" />
            {t('home.tilt')}
          </div>
        )}

        {/* premier bilan */}
        {!coach.assessmentDone && (
          <Card className="p-6 relative overflow-hidden ring-gold/30 bg-gradient-to-br from-gold/[0.09] to-transparent">
            <div className="flex items-start gap-5">
              <div className="size-12 rounded-2xl bg-gold/15 ring-1 ring-gold/30 grid place-items-center text-gold shrink-0">
                <Sparkles className="size-6" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-lg font-semibold">{t('home.assessTitle')}</div>
                <p className="text-ink-2 mt-1 max-w-2xl">
                  {games.length ? t('home.assessText', { n: Math.min(games.length, 15) }) : t('home.assessNeedGames')}
                </p>
                {assessJob && (assessing || assessJob.error) ? (
                  <div className="mt-5 flex flex-col gap-4">
                    {assessing && <JobStatus job={assessJob} />}
                    {assessJob.text && <Markdown text={assessJob.text} streaming={assessing} />}
                    <JobError job={assessJob} onRetry={() => runJob('assess', () => window.api.coach.assess())} />
                  </div>
                ) : (
                  games.length > 0 && (
                    <div className="mt-5 flex items-center gap-3">
                      <Button variant="primary" size="lg" icon={<Sparkles className="size-4" />} onClick={() => runJob('assess', () => window.api.coach.assess())}>
                        {t('home.assessBtn')}
                      </Button>
                      <span className="text-xs text-ink-3">{t('common.cost', { cost: money(estimateCost(settings.model, 'assessment')) })}</span>
                    </div>
                  )
                )}
              </div>
            </div>
          </Card>
        )}

        {/* axes */}
        {coach.assessmentDone && (
          <section>
            <SectionTitle>{t('home.focusTitle')}</SectionTitle>
            {active.length ? (
              <>
                <div className="grid grid-cols-3 gap-4">
                  {active.map((f) => (
                    <FocusCard key={f.id} focus={f} />
                  ))}
                </div>
                {active.length < 3 && <div className="text-xs text-ink-3 mt-3">{t('home.focusSlot')}</div>}
              </>
            ) : (
              <Card className="p-5 text-sm text-ink-2">{t('home.focusEmpty')}</Card>
            )}
          </section>
        )}

        {/* bilan périodique */}
        {coach.assessmentDone && sinceBilan >= 10 && (
          <Card className="p-5 flex items-center gap-4">
            <Sparkles className="size-5 text-gold shrink-0" />
            <div className="flex-1 text-sm">{t('home.bilanDue', { n: sinceBilan })}</div>
            {isRunning(bilanJob) && bilanJob ? (
              <JobStatus job={bilanJob} />
            ) : (
              <Button variant="primary" onClick={() => runJob('bilan', () => window.api.coach.bilan())}>
                {t('home.bilanBtn')}
              </Button>
            )}
          </Card>
        )}

        <div className="grid grid-cols-[1fr_340px] gap-6 items-start">
          <section>
            <SectionTitle
              action={
                games.length > 0 && (
                  <button onClick={() => ui.go({ page: 'games' })} className="text-xs text-ink-2 hover:text-ink cursor-pointer">
                    {t('common.seeAll')} →
                  </button>
                )
              }
            >
              {todo.length ? t('home.toDebrief') : t('home.recent')}
            </SectionTitle>
            <Card className="p-2">
              {games.length ? (
                <GameList games={todo.length ? todo : games.slice(0, 5)} />
              ) : (
                <Empty icon={<Swords className="size-6" />} title={t('home.noGames')} text={t('home.noGamesText')} />
              )}
            </Card>
          </section>

          {next && (
            <section>
              <SectionTitle>{t('home.nextLesson')}</SectionTitle>
              <Card className="p-5 flex flex-col gap-3" onClick={() => ui.go({ page: 'lesson', id: next.id })}>
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-xl bg-chart-dot/10 ring-1 ring-chart-dot/25 grid place-items-center text-chart-dot">
                    <BookOpen className="size-5" />
                  </div>
                  <div className="text-xs text-ink-3">
                    {next.order}/{CURRICULUM.length}
                  </div>
                </div>
                <div className="font-semibold">{next.title[lang]}</div>
                <div className="text-sm text-ink-2 leading-relaxed">{next.pitch[lang]}</div>
                <div className="text-sm text-gold flex items-center gap-1.5 mt-1">
                  {lessons?.[next.id]?.content ? t('common.continue') : t('lessons.generate')}
                  <ArrowRight className="size-4" />
                </div>
              </Card>
            </section>
          )}
        </div>
      </div>
    </Shell>
  )
}
