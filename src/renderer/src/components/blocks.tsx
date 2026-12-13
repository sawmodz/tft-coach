import { BookOpen, ChevronRight, Download, Link2, Radio } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { lessonById } from '@shared/curriculum'
import { formatTarget } from '@shared/metrics'
import type { FocusPoint, GameSummary, ImportResult } from '@shared/types'
import { describeError, useI18n } from '../i18n'
import { relDate } from '../lib/format'
import { isRunning, runJob, useJob } from '../lib/jobs'
import { ui } from '../lib/store'
import { Button, Card, cx, JobStatus, Pill, Placement, ResultDot, UnitIcon } from './ui'

// ----------------------------------------------------------------------------- import des parties

export function useImportJob() {
  const { t } = useI18n()
  const job = useJob('import')
  const handled = useRef<string | null>(null)
  useEffect(() => {
    if (!job?.done || handled.current === job.id) return
    handled.current = job.id
    if (job.error) ui.toast(describeError(t, job.error.message), 'bad')
    else {
      const r = job.result as ImportResult | undefined
      const n = r?.added.length ?? 0
      ui.toast(n ? t('home.imported', { n }) : t('home.nothingNew'), n ? 'good' : 'info')
      for (const title of r?.validated ?? []) ui.toast(t('home.validated', { t: title }), 'good')
      if (r?.errors.length) console.warn('Import errors', r.errors)
    }
    ui.bump()
  }, [job, t])
  return {
    job,
    running: isRunning(job),
    importAll: () => runJob('import', () => window.api.games.import()),
    addLink: (link: string) => runJob('import', () => window.api.games.addByLink(link))
  }
}

export function ImportButton({ size = 'md' as 'md' | 'lg' }) {
  const { t } = useI18n()
  const { job, running, importAll } = useImportJob()
  return (
    <div className="flex items-center gap-3">
      <Button variant="primary" size={size} icon={<Download className="size-4" />} loading={running} onClick={importAll}>
        {running ? t('home.importing') : t('home.import')}
      </Button>
      {running && job && <JobStatus job={job} />}
    </div>
  )
}

export function LinkInput() {
  const { t } = useI18n()
  const { running, addLink } = useImportJob()
  const [link, setLink] = useState('')
  const submit = () => {
    if (!link.trim()) return
    addLink(link.trim())
    setLink('')
  }
  return (
    <div className="flex items-center gap-2 rounded-lg bg-panel-2 ring-1 ring-line focus-within:ring-gold/40 pl-3 pr-1 h-10 w-full max-w-md">
      <Link2 className="size-4 text-ink-3 shrink-0" />
      <input
        value={link}
        onChange={(e) => setLink(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder={t('home.pasteLink')}
        className="flex-1 bg-transparent outline-none text-sm placeholder:text-ink-3 min-w-0"
      />
      {link && (
        <Button size="sm" variant="secondary" onClick={submit} disabled={running}>
          {t('home.add')}
        </Button>
      )}
    </div>
  )
}

// ----------------------------------------------------------------------------- axes de travail

export function FocusCard({ focus, compact }: { focus: FocusPoint; compact?: boolean }) {
  const { t, lang } = useI18n()
  const recent = focus.history.slice(-5)
  const measured = recent.filter((h) => h.pass !== null)
  const ok = measured.filter((h) => h.pass).length
  const lesson = lessonById(focus.lesson)
  return (
    <Card className="p-5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="font-semibold leading-snug">{focus.title}</div>
        {focus.status === 'validated' && <Pill tone="good">{t('focus.validated')}</Pill>}
        {focus.status === 'dropped' && <Pill>{t('focus.dropped')}</Pill>}
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <Pill tone="gold">{focus.check ? formatTarget(focus.check, lang) : t('focus.judgement')}</Pill>
      </div>
      <div className="flex items-center gap-1.5" title={t('focus.rule')}>
        {Array.from({ length: 5 }).map((_, i) => {
          const h = recent[i]
          return h ? (
            <ResultDot
              key={i}
              pass={h.pass}
              title={h.pass === null && !h.note ? t('focus.notMeasured') : h.value ? `${h.value}${h.note ? ` — ${h.note}` : ''}` : h.note}
            />
          ) : (
            <span key={i} className="size-[18px] rounded-full border border-dashed border-line-2" />
          )
        })}
        <span className="text-xs text-ink-2 ml-2 num">{t('focus.progress', { ok, n: Math.max(measured.length, 0) })}</span>
      </div>
      {!compact && (
        <>
          {focus.how && <p className="text-sm text-ink-2 leading-relaxed">{focus.how}</p>}
          {lesson && (
            <button
              onClick={() => ui.go({ page: 'lesson', id: lesson.id })}
              className="self-start flex items-center gap-1.5 text-xs text-gold hover:text-gold-2 cursor-pointer"
            >
              <BookOpen className="size-3.5" />
              {lesson.title[lang]}
            </button>
          )}
        </>
      )}
    </Card>
  )
}

// ----------------------------------------------------------------------------- liste des parties

export function GameRow({ g }: { g: GameSummary }) {
  const { t, lang } = useI18n()
  return (
    <button
      onClick={() => ui.go({ page: 'game', id: g.matchId })}
      className="w-full flex items-center gap-4 px-4 py-3 rounded-xl hover:bg-white/[0.035] transition text-left cursor-pointer group"
    >
      <Placement p={g.placement} />
      <div className="flex-1 min-w-0">
        <div className="font-medium truncate">{g.comp || '—'}</div>
        <div className="text-xs text-ink-3 mt-0.5 flex items-center gap-2">
          <span>{relDate(g.date, lang)}</span>
          <span>·</span>
          <span>{t('games.level', { n: g.level })}</span>
          {g.queue === 1090 && (
            <>
              <span>·</span>
              <span>{t('games.normal')}</span>
            </>
          )}
          {!g.hasTimeline && (
            <>
              <span>·</span>
              <span>{t('games.noTimeline')}</span>
            </>
          )}
        </div>
      </div>
      <div className="hidden md:flex items-end gap-2">
        {g.carries.map((u, i) => (
          <UnitIcon key={i} unit={u} size={34} showItems={false} />
        ))}
      </div>
      <div className="w-[118px] flex justify-end items-center gap-1">
        {g.focusResults?.length ? (
          <>
            {g.focusResults.map((r) => (
              <ResultDot key={r.focusId} pass={r.pass} size={16} title={`${r.title} : ${r.value ?? '–'}`} />
            ))}
            {!g.debriefed && (
              <span title={t('games.todoHint')} className="ml-1 text-gold">
                <Radio className="size-3.5" />
              </span>
            )}
          </>
        ) : g.debriefed ? (
          <Pill tone="good">{t('games.debriefed')}</Pill>
        ) : (
          <Pill tone="gold">
            <Radio className="size-3" />
            {t('games.todo')}
          </Pill>
        )}
      </div>
      <ChevronRight className="size-4 text-ink-3 group-hover:text-ink-2" />
    </button>
  )
}

export function GameList({ games }: { games: GameSummary[] }) {
  return (
    <div className={cx('flex flex-col', games.length > 0 && '-mx-2')}>
      {games.map((g) => (
        <GameRow key={g.matchId} g={g} />
      ))}
    </div>
  )
}
