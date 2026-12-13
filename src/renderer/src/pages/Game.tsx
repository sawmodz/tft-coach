import { ArrowLeft, ExternalLink, MessagesSquare, Play, RotateCcw, Sparkles, Trash2, Wifi } from 'lucide-react'
import { useMemo } from 'react'
import { compareWithWinner } from '@shared/compare'
import { stageCode } from '@shared/metrics'
import { estimateCost } from '@shared/models'
import type { GameRecord } from '@shared/types'
import { Markdown } from '../components/Markdown'
import { Accuracy } from '../components/Rating'
import { ReplayGraph } from '../components/ReplayGraph'
import { Shell } from '../components/Shell'
import { WinnerCompare } from '../components/WinnerCompare'
import { Button, Card, cx, JobError, JobStatus, Placement, ResultDot, SectionTitle, UnitIcon } from '../components/ui'
import { useI18n } from '../i18n'
import { moneyFor, relDate } from '../lib/format'
import { isRunning, runJob } from '../lib/jobs'
import { ui, useUi } from '../lib/store'
import { useData } from '../lib/useData'
import { useJobDone } from '../lib/useJobDone'

function Kpis({ g }: { g: GameRecord }) {
  const { t } = useI18n()
  const m = g.metrics
  if (!m) return null
  const at = (map: Record<string, number | null>, s: string) => {
    if (s in map) return map[s]
    const c = stageCode(s)!
    const best = Object.entries(map)
      .filter(([k]) => (stageCode(k) ?? 999) <= c)
      .sort((a, b) => (stageCode(b[0]) ?? 0) - (stageCode(a[0]) ?? 0))[0]
    return best ? best[1] : null
  }
  const items: { label: string; value: string | number | null }[] = [
    { label: t('game.kpi.levelAt', { s: '3-2' }), value: at(m.levelAt, '3-2') },
    { label: t('game.kpi.levelAt', { s: '4-1' }), value: at(m.levelAt, '4-1') },
    { label: t('game.kpi.hpAt', { s: '4-1' }), value: at(m.hpAt, '4-1') },
    { label: t('game.kpi.goldAt', { s: '4-1' }), value: at(m.goldAt, '4-1') },
    { label: t('game.kpi.rolls'), value: m.totalRolls },
    { label: t('game.kpi.carry'), value: m.threeItemCarryStage ?? t('game.kpi.never') },
    { label: t('game.kpi.streak'), value: t('game.kpi.wins', { n: m.longestWinStreak }) }
  ]
  return (
    <div className="grid grid-cols-7 gap-2">
      {items.map((k) => (
        <div key={k.label} className="rounded-xl bg-panel-2 ring-1 ring-line px-3 py-2.5">
          <div className="text-[11px] text-ink-3 leading-tight">{k.label}</div>
          <div className="text-lg font-semibold mt-1 num">{k.value ?? '–'}</div>
        </div>
      ))}
    </div>
  )
}

export function Game({ id }: { id: string }) {
  const { t, lang } = useI18n()
  const settings = useUi((s) => s.settings)!
  const { data: g } = useData(() => window.api.games.get(id), [id])
  const { data: preview } = useData(() => window.api.coach.focusPreview(id), [id])
  const { data: review } = useData(() => window.api.review.get(id), [id])
  const money = moneyFor(lang)
  const job = useJobDone(`debrief:${id}`, (j) => {
    if (!j.error) ui.bump()
  })
  const running = isRunning(job)
  const replay = (stage?: string) => ui.go({ page: 'replay', id, ...(stage ? { stage } : {}) })
  const cmp = useMemo(() => (g ? compareWithWinner(g) : null), [g])
  const debrief = () => {
    runJob(`debrief:${id}`, () => window.api.coach.debrief(id))
    // avec les données round par round, l'analyse se suit en direct dans la revue coup par coup
    if (g?.hasTimeline) replay()
  }

  if (g === undefined) return <Shell title="">{null}</Shell>
  if (g === null) return <Shell title="">{t('err.GAME_NOT_FOUND')}</Shell>

  // résultats enregistrés pour cette partie (à l'import ou au débrief), sinon ceux des axes actuels
  const focus = g.focusResults?.length ? g.focusResults : preview ?? []
  const metaUrl = settings.account
    ? `https://www.metatft.com/player/${settings.account.region}/${encodeURIComponent(`${settings.account.name}-${settings.account.tag}`)}?match=${g.matchId}`
    : null

  return (
    <Shell
      title={
        <button onClick={() => ui.back()} className="flex items-center gap-2 text-ink-2 hover:text-ink cursor-pointer">
          <ArrowLeft className="size-4" />
          {t('common.back')}
        </button>
      }
      actions={
        metaUrl && (
          <Button variant="ghost" size="sm" icon={<ExternalLink className="size-3.5" />} onClick={() => window.api.app.openExternal(metaUrl)}>
            {t('game.openMeta')}
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-7 animate-fade-in">
        {/* en-tête */}
        <div className="flex items-center gap-5">
          <Placement p={g.placement} size="lg" />
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight truncate">{g.comp}</h1>
            <div className="text-sm text-ink-2 mt-1 flex items-center gap-2 flex-wrap">
              <span>{relDate(g.date, lang)}</span>
              <span className="text-ink-3">·</span>
              <span>{g.queue === 1100 ? t('games.ranked') : t('games.normal')}</span>
              <span className="text-ink-3">·</span>
              <span>{t('games.level', { n: g.level })}</span>
              <span className="text-ink-3">·</span>
              <span>Patch {g.patch}</span>
            </div>
          </div>
        </div>

        {/* board final */}
        <Card className="p-5">
          <SectionTitle>{t('game.board')}</SectionTitle>
          <div className="flex flex-wrap gap-x-3 gap-y-4 pt-2">
            {g.finalBoard.map((u, i) => (
              <UnitIcon key={i} unit={u} size={52} />
            ))}
          </div>
        </Card>

        {g.hasTimeline ? (
          <>
            <section>
              <SectionTitle>{t('game.kpis')}</SectionTitle>
              <Kpis g={g} />
            </section>
            {cmp && (
              <section>
                <SectionTitle>{cmp.ref.placement === 1 ? t('cmp.title1') : t('cmp.title2')}</SectionTitle>
                <Card className="p-5 flex flex-col gap-4">
                  <p className="text-sm text-ink-2 max-w-3xl">{t('cmp.sub')}</p>
                  <WinnerCompare c={cmp} onRound={replay} />
                </Card>
              </section>
            )}
          </>
        ) : (
          <div className="flex items-start gap-3 rounded-xl bg-chart-dot/8 ring-1 ring-chart-dot/20 px-4 py-3 text-sm text-ink-2">
            <Wifi className="size-4.5 text-chart-dot shrink-0 mt-0.5" />
            {t('game.noTimeline')}
          </div>
        )}

        <div className="grid grid-cols-[1fr_300px] gap-6 items-start">
          {/* débrief */}
          <div className="flex flex-col gap-6 min-w-0">
            {focus.length > 0 && (
              <section>
                <SectionTitle>{t('game.focus')}</SectionTitle>
                <div className="flex flex-col gap-2">
                  {focus.map((f) => (
                    <div key={f.focusId} className="flex items-center gap-3 rounded-xl bg-panel ring-1 ring-line px-4 py-3">
                      <ResultDot pass={f.pass} size={22} />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">{f.title}</div>
                        <div className="text-xs text-ink-3">{f.target}</div>
                      </div>
                      {f.value !== null && <div className="text-lg font-semibold num">{f.value}</div>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <SectionTitle
                action={
                  g.debrief &&
                  !running && (
                    <Button variant="ghost" size="sm" icon={<RotateCcw className="size-3.5" />} onClick={debrief}>
                      {t('game.redo')}
                    </Button>
                  )
                }
              >
                {t('game.debrief')}
              </SectionTitle>
              {!running && g.moves?.length ? (
                <Card className="p-5 mb-4 ring-gold/25 bg-gradient-to-br from-gold/[0.06] to-transparent">
                  <Accuracy moves={g.moves} />
                  <div className="mt-4">
                    <ReplayGraph rounds={g.rounds} notes={new Map(g.moves.map((m) => [m.stage, m]))} placement={g.placement} height={72} />
                  </div>
                  <Button variant="primary" size="lg" className="w-full mt-4" icon={<Play className="size-4" />} onClick={() => replay()}>
                    {t('game.replayBtn')}
                  </Button>
                </Card>
              ) : null}
              <Card className="p-6">
                {running && job ? (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-3">
                      <JobStatus job={job} />
                      {g.hasTimeline && (
                        <Button variant="secondary" size="sm" icon={<Play className="size-3.5" />} onClick={() => replay()}>
                          {t('game.replayLive')}
                        </Button>
                      )}
                    </div>
                    {job.text && <Markdown text={job.text} streaming={job.status === 'WRITING'} onRound={g.hasTimeline ? replay : undefined} />}
                  </div>
                ) : g.debrief ? (
                  <>
                    <Markdown text={g.debrief} onRound={g.hasTimeline ? replay : undefined} />
                    {g.cost ? <div className="text-xs text-ink-3 mt-5">{t('common.spent', { cost: money(g.cost) })}</div> : null}
                  </>
                ) : (
                  <div className="flex flex-col items-start gap-4">
                    <p className="text-ink-2">{t('game.debriefText')}</p>
                    <div className="flex items-center gap-3 flex-wrap">
                      <Button variant="primary" size="lg" icon={<Sparkles className="size-4" />} onClick={debrief}>
                        {t('game.debriefBtn')}
                      </Button>
                      <span className="text-xs text-ink-3">{t('common.cost', { cost: money(estimateCost(settings.model, 'debrief', { lite: !g.hasTimeline })) })}</span>
                      {g.hasTimeline && (
                        <Button variant="ghost" size="sm" icon={<Play className="size-3.5" />} onClick={() => replay()} title={t('game.replayHint')}>
                          {t('game.replayOpen')}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
                {job?.error && (
                  <div className="mt-4">
                    <JobError job={job} onRetry={debrief} />
                  </div>
                )}
              </Card>
            </section>
          </div>

          {/* colonne droite : review + lobby */}
          <div className="flex flex-col gap-6">
            <Card className={cx('p-5 flex flex-col gap-3', g.debriefed && 'ring-gold/30 bg-gradient-to-br from-gold/[0.07] to-transparent')}>
              <div className="flex items-center gap-2.5">
                <MessagesSquare className="size-5 text-gold" />
                <div className="font-semibold">{t('game.review')}</div>
              </div>
              <p className="text-sm text-ink-2 leading-relaxed">{t('game.reviewText')}</p>
              <Button variant={g.debriefed ? 'primary' : 'secondary'} onClick={() => ui.go({ page: 'review', id })}>
                {review?.display.length ? t('game.reviewContinue') : t('game.reviewBtn')}
              </Button>
              <div className="text-xs text-ink-3">{t('common.cost', { cost: money(estimateCost(settings.model, 'review')) })}</div>
            </Card>

            <Card className="p-5">
              <SectionTitle>{t('game.lobby')}</SectionTitle>
              <div className="flex flex-col gap-1">
                {g.lobby.map((p) => (
                  <div key={p.placement} className={cx('flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm', p.me && 'bg-gold/10')}>
                    <span className={cx('w-5 text-right num font-semibold', p.placement <= 4 ? 'text-ink' : 'text-ink-3')}>{p.placement}</span>
                    <span className={cx('flex-1 truncate', p.me ? 'text-gold font-semibold' : 'text-ink-2')}>{p.name}</span>
                    <span className="text-xs text-ink-3 num">{t('games.level', { n: p.level })}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              icon={<Trash2 className="size-3.5" />}
              onClick={async () => {
                await window.api.games.remove(id)
                ui.bump()
                ui.go({ page: 'games' })
              }}
            >
              {t('game.delete')}
            </Button>
          </div>
        </div>
      </div>
    </Shell>
  )
}
