/**
 * Le mini coach : une petite fenêtre « avant la partie », toujours au premier plan, qui s'affiche
 * quand le client LoL est ouvert et se range pendant la partie. Tes axes, ta checklist, ta dernière partie.
 */
import { ArrowUpRight, Coffee, Square, SquareCheck, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { lessonById, lessonChecklist } from '@shared/curriculum'
import { formatTarget } from '@shared/metrics'
import type { FocusPoint, GameSummary, Settings } from '@shared/types'
import { Placement, ResultDot } from '../components/ui'
import { I18nProvider, useI18n } from '../i18n'
import { ui } from '../lib/store'
import { useData } from '../lib/useData'

/** Une partie de moins de 3 h est « la dernière partie » ; au-delà, on n'en parle plus. */
const RECENT_MS = 3 * 3600e3

function FocusLine({ f }: { f: FocusPoint }) {
  const { t, lang } = useI18n()
  const recent = f.history.slice(-5)
  return (
    <div className="rounded-xl bg-panel-2 ring-1 ring-line px-3.5 py-3 flex flex-col gap-1.5">
      <div className="text-[13.5px] font-semibold leading-snug">{f.title}</div>
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-gold">{f.check ? formatTarget(f.check, lang) : t('focus.judgement')}</span>
        <div className="flex-1" />
        <div className="flex gap-1" title={t('focus.rule')}>
          {Array.from({ length: 5 }).map((_, i) =>
            recent[i] ? (
              <ResultDot key={i} pass={recent[i].pass} size={13} />
            ) : (
              <span key={i} className="size-[13px] rounded-full border border-dashed border-line-2" />
            )
          )}
        </div>
      </div>
      {f.how && <div className="text-xs text-ink-2 leading-relaxed">{f.how}</div>}
    </div>
  )
}

function LastGame({ g }: { g: GameSummary }) {
  const { t } = useI18n()
  return (
    <section>
      <div className="text-[11px] uppercase tracking-wider text-ink-3 mb-2">{t('mini.last')}</div>
      <div className="rounded-xl bg-panel-2 ring-1 ring-line px-3 py-2.5 flex items-center gap-3">
        <Placement p={g.placement} size="sm" />
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-medium truncate">{g.comp || '—'}</div>
          <div className="flex gap-1 mt-1">
            {(g.focusResults ?? []).map((r) => (
              <ResultDot key={r.focusId} pass={r.pass} size={13} title={`${r.title} : ${r.value ?? '–'}`} />
            ))}
          </div>
        </div>
        <button
          onClick={() => window.api.mini.openMain({ page: 'game', id: g.matchId })}
          className="no-drag shrink-0 text-xs text-gold hover:text-gold-2 flex items-center gap-0.5 cursor-pointer"
        >
          {g.debriefed ? t('mini.see') : t('mini.debrief')}
          <ArrowUpRight className="size-3.5" />
        </button>
      </div>
    </section>
  )
}

/** La checklist du cours en cours, à cocher pendant la partie (remise à zéro à chaque ouverture). */
function Checklist({ items }: { items: string[] }) {
  const [done, setDone] = useState<Set<number>>(new Set())
  useEffect(() => {
    const reset = () => document.visibilityState === 'visible' && setDone(new Set())
    document.addEventListener('visibilitychange', reset)
    return () => document.removeEventListener('visibilitychange', reset)
  }, [])
  return (
    <ul className="flex flex-col gap-1">
      {items.map((c, i) => {
        const on = done.has(i)
        return (
          <li key={i}>
            <button
              onClick={() =>
                setDone((d) => {
                  const n = new Set(d)
                  if (on) n.delete(i)
                  else n.add(i)
                  return n
                })
              }
              className="w-full flex gap-2 text-left text-xs leading-relaxed rounded-md px-1 py-0.5 -mx-1 hover:bg-white/5 cursor-pointer"
            >
              {on ? <SquareCheck className="size-3.5 text-good shrink-0 mt-px" /> : <Square className="size-3.5 text-ink-3 shrink-0 mt-px" />}
              <span className={on ? 'text-ink-3 line-through' : 'text-ink-2'}>{c}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function Mini() {
  const { t, lang } = useI18n()
  const { data: coach } = useData(() => window.api.coach.get())
  const { data: games } = useData(() => window.api.games.list())
  const { data: lessons } = useData(() => window.api.lessons.list())

  const active = coach?.focus.filter((f) => f.status === 'active') ?? []
  const last = games?.[0] && Date.now() - games[0].date < RECENT_MS ? games[0] : null
  const tilt = (games ?? []).length >= 3 && (games ?? []).slice(0, 3).every((g) => g.placement > 4) && Date.now() - (games?.[0]?.date ?? 0) < 6 * 3600e3
  // le cours en cours : le dernier ouvert qui a une checklist
  const current = Object.values(lessons ?? {})
    .filter((l) => lessonChecklist(l.content).length)
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0]
  const checklist = lessonChecklist(current?.content).slice(0, 5)
  const lesson = lessonById(current?.id)

  return (
    <div className="h-full flex flex-col bg-bg text-ink select-none ring-1 ring-line-2">
      <header className="drag h-11 shrink-0 flex items-center gap-2 pl-4 pr-1.5 border-b border-line">
        <svg viewBox="0 0 32 32" className="size-5 shrink-0" aria-hidden>
          <path d="M16 2 28 9v14l-12 7-12-7V9z" fill="#e9b949" />
          <path d="M10 20.5 14.5 14l3 3.5L22 11" stroke="#1a1305" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-[13px] font-semibold flex-1">{t('mini.title')}</span>
        <button
          onClick={() => window.api.mini.close()}
          title={t('mini.close')}
          className="size-8 grid place-items-center rounded-lg text-ink-3 hover:text-ink hover:bg-white/5 cursor-pointer"
        >
          <X className="size-4" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-5">
        {tilt && (
          <div className="flex items-start gap-2.5 rounded-xl bg-warn/10 ring-1 ring-warn/25 px-3 py-2.5 text-xs leading-relaxed">
            <Coffee className="size-4 text-warn shrink-0 mt-px" />
            {t('home.tilt')}
          </div>
        )}

        {last && <LastGame g={last} />}

        <section>
          <div className="text-[11px] uppercase tracking-wider text-ink-3 mb-2">{t('mini.focus')}</div>
          {active.length ? (
            <div className="flex flex-col gap-2">
              {active.map((f) => (
                <FocusLine key={f.id} f={f} />
              ))}
            </div>
          ) : (
            coach && <div className="text-xs text-ink-2 leading-relaxed">{t('mini.noFocus')}</div>
          )}
        </section>

        {checklist.length > 0 && (
          <section>
            <div className="text-[11px] uppercase tracking-wider text-ink-3 mb-2 truncate">
              {t('mini.checklist', { lesson: lesson?.title[lang] ?? '' })}
            </div>
            <Checklist items={checklist} />
          </section>
        )}
      </div>

      <footer className="shrink-0 border-t border-line p-2.5">
        <button
          onClick={() => window.api.mini.openMain()}
          className="w-full h-9 rounded-lg bg-panel-3 ring-1 ring-line text-[13px] hover:bg-[#252c3e] cursor-pointer flex items-center justify-center gap-1.5"
        >
          {t('mini.open')}
          <ArrowUpRight className="size-3.5" />
        </button>
      </footer>
    </div>
  )
}

/** Point d'entrée de la fenêtre du mini coach (index.html#mini). */
export function MiniApp() {
  const [settings, setSettings] = useState<Settings | null>(null)
  useEffect(() => {
    window.api.settings.get().then(setSettings)
    const offSettings = window.api.onSettingsChanged(setSettings)
    const offData = window.api.onDataChanged(() => ui.bump())
    const offGames = window.api.onGamesChanged(() => ui.bump())
    return () => {
      offSettings()
      offData()
      offGames()
    }
  }, [])
  useEffect(() => {
    if (settings) document.documentElement.lang = settings.lang
  }, [settings?.lang])
  if (!settings) return null
  return (
    <I18nProvider lang={settings.lang}>
      <Mini />
    </I18nProvider>
  )
}
