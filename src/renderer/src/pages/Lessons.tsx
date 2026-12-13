import {
  ArrowLeft,
  ArrowUpCircle,
  BookOpen,
  Brain,
  Check,
  CircleCheck,
  Coins,
  Crown,
  Grid3x3,
  Heart,
  LayoutGrid,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Swords,
  X,
  type LucideIcon
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CURRICULUM, lessonById } from '@shared/curriculum'
import { estimateCost } from '@shared/models'
import type { LessonState, QuizQuestion } from '@shared/types'
import { LawsSection } from '../components/Laws'
import { Markdown } from '../components/Markdown'
import { Shell } from '../components/Shell'
import { Button, Card, cx, JobError, JobStatus, Pill } from '../components/ui'
import { useI18n } from '../i18n'
import { moneyFor } from '../lib/format'
import { isRunning, runJob } from '../lib/jobs'
import { ui, useUi } from '../lib/store'
import { useData } from '../lib/useData'
import { useJobDone } from '../lib/useJobDone'

const MODULE_ICONS: Record<string, LucideIcon> = { Coins, ArrowUpCircle, Heart, RefreshCw, Swords, LayoutGrid, Shuffle, Grid3x3, Crown, Brain }

function ModuleIcon({ name, className }: { name: string; className?: string }) {
  const Icon = MODULE_ICONS[name] ?? BookOpen
  return <Icon className={className} />
}

export function Lessons() {
  const { t, lang } = useI18n()
  const { data: lessons } = useData(() => window.api.lessons.list())
  const { data: coach } = useData(() => window.api.coach.get())
  return (
    <Shell title={t('lessons.title')}>
      <div className="flex flex-col gap-6 animate-fade-in">
        <LawsSection />
        <div>
          <h2 className="font-semibold">{t('lessons.programme')}</h2>
          <p className="text-sm text-ink-2 mt-1 max-w-2xl">{t('lessons.sub')}</p>
        </div>
        <div className="grid grid-cols-2 xl:grid-cols-3 gap-4">
          {CURRICULUM.map((m) => {
            const st: LessonState['status'] = lessons?.[m.id]?.status ?? 'todo'
            const recommended = coach?.nextLesson === m.id
            const focusCount = coach?.focus.filter((f) => f.status === 'active' && f.lesson === m.id).length ?? 0
            return (
              <Card
                key={m.id}
                onClick={() => ui.go({ page: 'lesson', id: m.id })}
                className={cx('p-5 flex flex-col gap-3 relative', recommended && 'ring-gold/40 bg-gradient-to-br from-gold/[0.07] to-transparent')}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={cx(
                      'size-10 rounded-xl grid place-items-center ring-1',
                      st === 'done' ? 'bg-good/10 text-good ring-good/25' : 'bg-panel-3 text-ink-2 ring-line'
                    )}
                  >
                    {st === 'done' ? <CircleCheck className="size-5" /> : <ModuleIcon name={m.icon} className="size-5" />}
                  </div>
                  <span className="text-xs text-ink-3 num">
                    {String(m.order).padStart(2, '0')}
                  </span>
                  <div className="flex-1" />
                  {st === 'done' ? (
                    <Pill tone="good">{t('lessons.done')}</Pill>
                  ) : st === 'started' ? (
                    <Pill tone="blue">{t('lessons.started')}</Pill>
                  ) : null}
                </div>
                <div className="font-semibold">{m.title[lang]}</div>
                <div className="text-sm text-ink-2 leading-relaxed flex-1">{m.pitch[lang]}</div>
                {(recommended || focusCount > 0) && (
                  <div className="flex gap-2 flex-wrap">
                    {recommended && (
                      <Pill tone="gold">
                        <Sparkles className="size-3" />
                        {t('lessons.recommended')}
                      </Pill>
                    )}
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      </div>
    </Shell>
  )
}

function Quiz({ id, quiz, best }: { id: string; quiz: QuizQuestion[]; best?: number }) {
  const { t } = useI18n()
  const box = useRef<HTMLDivElement>(null)
  const [i, setI] = useState(-1) // -1 = pas encore commencé
  const [picked, setPicked] = useState<number | null>(null)
  const [score, setScore] = useState(0)
  const [finished, setFinished] = useState(false)
  useEffect(() => {
    setI(-1)
    setFinished(false)
  }, [quiz])
  useEffect(() => {
    if (i >= 0) box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [i, finished])

  if (!quiz.length) return null

  const restart = () => {
    setI(0)
    setPicked(null)
    setScore(0)
    setFinished(false)
  }
  const next = async () => {
    if (i + 1 >= quiz.length) {
      setFinished(true)
      await window.api.lessons.quizDone(id, score / quiz.length)
      ui.bump()
    } else {
      setI(i + 1)
      setPicked(null)
    }
  }

  let content: ReactNode
  if (i < 0) {
    content = (
      <Card className="p-6 flex items-center gap-4">
        <div className="flex-1">
          <div className="font-semibold">{t('lessons.quiz')}</div>
          <div className="text-sm text-ink-2 mt-0.5">
            {quiz.length} questions{best !== undefined ? ` · ${t('lessons.best', { s: Math.round(best * 100) })}` : ''}
          </div>
        </div>
        <Button variant="primary" onClick={restart}>
          {t('lessons.quizStart')}
        </Button>
      </Card>
    )
  } else if (finished) {
    const ratio = score / quiz.length
    content = (
      <Card className={cx('p-6 flex flex-col items-center text-center gap-3 animate-rise', ratio >= 0.6 ? 'ring-good/30' : 'ring-warn/30')}>
        <div className="text-4xl font-semibold num">{t('lessons.score', { ok: score, n: quiz.length })}</div>
        <p className="text-ink-2">{ratio >= 0.6 ? t('lessons.passed') : t('lessons.failed')}</p>
        <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={restart}>
          {t('lessons.retry')}
        </Button>
      </Card>
    )
  } else {
    const q = quiz[i]
    const answered = picked !== null
    content = (
      <Card className="p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <span className="text-xs text-ink-3">{t('lessons.question', { i: i + 1, n: quiz.length })}</span>
          <div className="flex gap-1">
            {quiz.map((_, k) => (
              <span key={k} className={cx('h-1 w-6 rounded-full', k < i ? 'bg-gold/60' : k === i ? 'bg-gold' : 'bg-white/10')} />
            ))}
          </div>
        </div>
        <div className="text-lg font-semibold leading-snug">{q.question}</div>
        <div className="flex flex-col gap-2">
          {q.options.map((o, k) => {
            const isRight = k === q.answer
            const isPicked = k === picked
            return (
              <button
                key={k}
                disabled={answered}
                onClick={() => {
                  setPicked(k)
                  if (isRight) setScore((s) => s + 1)
                }}
                className={cx(
                  'text-left rounded-xl px-4 py-3 ring-1 transition flex items-center gap-3 text-[15px]',
                  !answered && 'bg-panel-2 ring-line hover:ring-gold/40 hover:bg-panel-3 cursor-pointer',
                  answered && isRight && 'bg-good/10 ring-good/50',
                  answered && isPicked && !isRight && 'bg-bad/10 ring-bad/50',
                  answered && !isRight && !isPicked && 'bg-panel-2 ring-line opacity-60'
                )}
              >
                <span
                  className={cx(
                    'size-6 rounded-full grid place-items-center text-xs font-bold shrink-0',
                    answered && isRight ? 'bg-good text-bg' : answered && isPicked ? 'bg-bad text-bg' : 'bg-panel-3 text-ink-2'
                  )}
                >
                  {answered && isRight ? (
                    <Check className="size-3.5" strokeWidth={3} />
                  ) : answered && isPicked ? (
                    <X className="size-3.5" strokeWidth={3} />
                  ) : (
                    String.fromCharCode(65 + k)
                  )}
                </span>
                {o}
              </button>
            )
          })}
        </div>
        {answered && (
          <div className="animate-rise flex flex-col gap-3">
            <div className={cx('text-sm font-semibold', picked === q.answer ? 'text-good' : 'text-bad')}>
              {picked === q.answer ? t('lessons.correct') : t('lessons.wrong')}
            </div>
            <p className="text-sm text-ink-2 leading-relaxed">{q.explanation}</p>
            <Button variant="primary" className="self-end" onClick={next}>
              {i + 1 >= quiz.length ? t('lessons.finish') : t('lessons.next')}
            </Button>
          </div>
        )}
      </Card>
    )
  }
  return <div ref={box}>{content}</div>
}

export function Lesson({ id }: { id: string }) {
  const { t, lang } = useI18n()
  const plan = useUi((s) => s.settings?.model)
  const money = moneyFor(lang)
  const mod = lessonById(id)
  const { data: lessons } = useData(() => window.api.lessons.list(), [id])
  const key = `lesson:${id}`
  const job = useJobDone(key, (j) => {
    if (!j.error) ui.bump()
  })
  const running = isRunning(job)
  const generate = () => runJob(key, () => window.api.lessons.generate(id))
  if (!mod) return <Shell title="">{null}</Shell>
  const l = lessons?.[id]

  return (
    <Shell
      title={
        <button onClick={() => ui.back()} className="flex items-center gap-2 text-ink-2 hover:text-ink cursor-pointer">
          <ArrowLeft className="size-4" />
          {t('common.back')}
        </button>
      }
      actions={
        l?.content &&
        !running && (
          <Button variant="ghost" size="sm" icon={<RotateCcw className="size-3.5" />} onClick={generate}>
            {t('lessons.regenerate')}
          </Button>
        )
      }
    >
      <div className="max-w-3xl mx-auto flex flex-col gap-6 animate-fade-in">
        <div className="flex items-center gap-4">
          <div className="size-14 rounded-2xl bg-chart-dot/10 ring-1 ring-chart-dot/25 grid place-items-center text-chart-dot">
            <ModuleIcon name={mod.icon} className="size-7" />
          </div>
          <div>
            <div className="text-xs text-ink-3">
              {mod.order}/{CURRICULUM.length}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">{mod.title[lang]}</h1>
          </div>
          <div className="flex-1" />
          {l?.status === 'done' && <Pill tone="good">{t('lessons.done')}</Pill>}
        </div>
        <p className="text-ink-2 -mt-2">{mod.pitch[lang]}</p>

        <Card className="p-7">
          {running && job ? (
            <div className="flex flex-col gap-4">
              <JobStatus job={job} />
              {job.text && <Markdown text={job.text} streaming />}
            </div>
          ) : l?.content ? (
            <Markdown text={l.content} />
          ) : (
            <div className="flex flex-col items-start gap-4">
              <p className="text-ink-2">{t('lessons.generateText')}</p>
              <div className="flex items-center gap-3">
                <Button variant="primary" size="lg" icon={<Sparkles className="size-4" />} onClick={generate}>
                  {t('lessons.generate')}
                </Button>
                <span className="text-xs text-ink-3">{t('common.cost', { cost: money(estimateCost(plan, 'lesson')) })}</span>
              </div>
            </div>
          )}
          {job?.error && (
            <div className="mt-4">
              <JobError job={job} onRetry={generate} />
            </div>
          )}
        </Card>

        {!running && l?.quiz && <Quiz id={id} quiz={l.quiz} best={l.score} />}
      </div>
    </Shell>
  )
}
