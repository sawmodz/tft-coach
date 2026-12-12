import { ChevronDown, LineChart, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { parseRank } from '@shared/curriculum'
import { FocusCard } from '../components/blocks'
import { Markdown } from '../components/Markdown'
import { PlacementChart } from '../components/PlacementChart'
import { Shell } from '../components/Shell'
import { Button, Card, cx, Empty, JobError, JobStatus, SectionTitle, StatTile } from '../components/ui'
import { useI18n } from '../i18n'
import { rankLabel, RANK_COLORS, shortDate, stats } from '../lib/format'
import { isRunning, runJob } from '../lib/jobs'
import { ui } from '../lib/store'
import { useData } from '../lib/useData'
import { useJobDone } from '../lib/useJobDone'

export function Progress() {
  const { t, lang } = useI18n()
  const { data: games } = useData(() => window.api.games.list())
  const { data: coach } = useData(() => window.api.coach.get())
  const { data: ranks } = useData(() => window.api.rank.history())
  const [open, setOpen] = useState<number | null>(null)
  const job = useJobDone('bilan', (j) => {
    if (!j.error) {
      ui.bump()
      setOpen(0)
    }
  })
  const all = useMemo(() => stats(games ?? []), [games])
  const last10 = useMemo(() => stats((games ?? []).slice(0, 10)), [games])
  const fmt = (n: number) => n.toFixed(2).replace('.', lang === 'fr' ? ',' : '.')

  if (!games || !coach) return <Shell title={t('progress.title')}>{null}</Shell>
  if (!games.length)
    return (
      <Shell title={t('progress.title')}>
        <Empty icon={<LineChart className="size-6" />} title={t('progress.empty')} />
      </Shell>
    )

  const focus = [...coach.focus].sort((a, b) => (a.status === 'active' ? -1 : 1) - (b.status === 'active' ? -1 : 1))
  const bilans = [...coach.bilans].reverse()

  return (
    <Shell title={t('progress.title')}>
      <div className="flex flex-col gap-8 animate-fade-in">
        <div className="grid grid-cols-4 gap-3">
          <StatTile label={t('stat.games')} value={all?.n ?? 0} />
          <StatTile label={t('stat.avg')} value={all ? fmt(all.avg) : '–'} sub={last10 ? `${t('home.lastTen')} : ${fmt(last10.avg)}` : undefined} />
          <StatTile label={t('stat.top4')} value={all ? `${Math.round(all.top4 * 100)}%` : '–'} sub={last10 ? `${t('home.lastTen')} : ${Math.round(last10.top4 * 100)}%` : undefined} />
          <StatTile label={t('stat.wins')} value={all?.wins ?? 0} />
        </div>

        <Card className="p-6">
          <SectionTitle
            action={
              <button onClick={() => ui.go({ page: 'games' })} className="text-xs text-ink-2 hover:text-ink cursor-pointer">
                {t('progress.seeTable')} →
              </button>
            }
          >
            {t('progress.placements')}
          </SectionTitle>
          <div className="text-sm text-ink-3 -mt-2 mb-4">{t('progress.placementsSub')}</div>
          <PlacementChart games={games} />
        </Card>

        <div className="grid grid-cols-[1fr_320px] gap-6 items-start">
          <section className="flex flex-col gap-6 min-w-0">
            <div>
              <SectionTitle>{t('progress.focusHistory')}</SectionTitle>
              {focus.length ? (
                <div className="grid grid-cols-2 gap-4">
                  {focus.map((f) => (
                    <FocusCard key={f.id} focus={f} compact />
                  ))}
                </div>
              ) : (
                <Card className="p-5 text-sm text-ink-2">{t('home.focusEmpty')}</Card>
              )}
            </div>

            <div>
              <SectionTitle
                action={
                  coach.assessmentDone &&
                  !isRunning(job) && (
                    <Button size="sm" variant="secondary" icon={<Sparkles className="size-3.5" />} onClick={() => runJob('bilan', () => window.api.coach.bilan())}>
                      {t('progress.bilanNow')}
                    </Button>
                  )
                }
              >
                {t('progress.bilans')}
              </SectionTitle>
              {isRunning(job) && job && (
                <Card className="p-6 mb-3 flex flex-col gap-4">
                  <JobStatus job={job} />
                  {job.text && <Markdown text={job.text} streaming />}
                </Card>
              )}
              {job?.error && (
                <div className="mb-3">
                  <JobError job={job} />
                </div>
              )}
              {bilans.length ? (
                <div className="flex flex-col gap-2">
                  {bilans.map((b, i) => (
                    <Card key={b.at} className="overflow-hidden">
                      <button onClick={() => setOpen(open === i ? null : i)} className="w-full flex items-center gap-3 px-5 py-4 text-left cursor-pointer">
                        <Sparkles className="size-4 text-gold" />
                        <span className="font-medium">{shortDate(b.at, lang)}</span>
                        <span className="text-sm text-ink-3">{t('common.games', { n: b.games })}</span>
                        <div className="flex-1" />
                        <ChevronDown className={cx('size-4 text-ink-3 transition', open === i && 'rotate-180')} />
                      </button>
                      {open === i && (
                        <div className="px-6 pb-6 animate-fade-in">
                          <Markdown text={b.text} />
                        </div>
                      )}
                    </Card>
                  ))}
                </div>
              ) : (
                !isRunning(job) && <Card className="p-5 text-sm text-ink-2">{t('progress.bilanEmpty')}</Card>
              )}
            </div>
          </section>

          <section>
            <SectionTitle>{t('progress.rank')}</SectionTitle>
            <Card className="p-5">
              {ranks?.length ? (
                <div className="flex flex-col">
                  {[...ranks].reverse().map((r, i) => {
                    const p = parseRank(r.text)
                    return (
                      <div key={r.at} className="flex items-start gap-3">
                        <div className="flex flex-col items-center">
                          <span className="size-3 rounded-full mt-1 ring-4 ring-panel" style={{ background: p ? RANK_COLORS[p.tier] : '#666' }} />
                          {i < ranks.length - 1 && <span className="w-px flex-1 min-h-6 bg-line-2" />}
                        </div>
                        <div className="pb-4">
                          <div className={cx('text-sm', i === 0 ? 'font-semibold' : 'text-ink-2')}>{rankLabel(r.text, lang)}</div>
                          <div className="text-xs text-ink-3">{shortDate(r.at, lang)}</div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="text-sm text-ink-2">{t('progress.rankEmpty')}</div>
              )}
            </Card>
            {coach.summary && (
              <Card className="p-5 mt-4 flex flex-col gap-3">
                <div className="text-sm leading-relaxed text-ink-2">{coach.summary}</div>
                {coach.strengths.length > 0 && (
                  <ul className="text-sm flex flex-col gap-1">
                    {coach.strengths.map((s) => (
                      <li key={s} className="flex gap-2">
                        <span className="text-good">+</span>
                        {s}
                      </li>
                    ))}
                  </ul>
                )}
                {coach.weaknesses.length > 0 && (
                  <ul className="text-sm flex flex-col gap-1">
                    {coach.weaknesses.map((s) => (
                      <li key={s} className="flex gap-2">
                        <span className="text-bad">−</span>
                        {s}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}
          </section>
        </div>
      </div>
    </Shell>
  )
}
