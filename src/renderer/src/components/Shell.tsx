import { GraduationCap, Home, LineChart, RefreshCw, Settings as SettingsIcon, Swords } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { UpdateState } from '@shared/types'
import { useI18n, type TKey } from '../i18n'
import { rankLabel, RANK_COLORS } from '../lib/format'
import { ui, useUi, type Route } from '../lib/store'
import { useData } from '../lib/useData'
import { parseRank } from '@shared/curriculum'
import { cx } from './ui'

const NAV: { page: Route['page']; icon: typeof Home; label: TKey; match: Route['page'][] }[] = [
  { page: 'home', icon: Home, label: 'nav.home', match: ['home'] },
  { page: 'games', icon: Swords, label: 'nav.games', match: ['games', 'game', 'review', 'replay'] },
  { page: 'lessons', icon: GraduationCap, label: 'nav.lessons', match: ['lessons', 'lesson'] },
  { page: 'progress', icon: LineChart, label: 'nav.progress', match: ['progress'] }
]

function Logo() {
  return (
    <div className="flex items-center gap-2.5 px-2">
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f6d27a" />
            <stop offset="1" stopColor="#c8901f" />
          </linearGradient>
        </defs>
        <path d="M16 2 28 9v14l-12 7-12-7V9z" fill="url(#lg)" />
        <path d="M10 20.5 14.5 14l3 3.5L22 11" stroke="#1a1305" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="font-[family-name:var(--font-display)] font-semibold tracking-tight text-[15px]">TFT Coach</span>
    </div>
  )
}

function RankChip() {
  const { lang } = useI18n()
  const { data: ranks } = useData(() => window.api.rank.history())
  const last = ranks?.[ranks.length - 1]
  const r = parseRank(last?.text)
  if (!r) return null
  return (
    <div className="mx-3 mb-2 rounded-xl bg-panel-2 ring-1 ring-line px-3 py-2.5 flex items-center gap-2.5">
      <span className="size-2.5 rounded-full shrink-0" style={{ background: RANK_COLORS[r.tier] ?? '#888' }} />
      <span className="text-[13px] font-medium truncate">{rankLabel(last?.text, lang)}</span>
    </div>
  )
}

function UpdateChip() {
  const { t } = useI18n()
  const [s, setS] = useState<UpdateState>({ status: 'idle' })
  useEffect(() => window.api.onUpdate(setS), [])
  if (s.status === 'ready')
    return (
      <button
        onClick={() => window.api.update.install()}
        className="mx-3 mb-2 rounded-xl bg-gold/10 ring-1 ring-gold/30 px-3 py-2.5 text-left hover:bg-gold/15 cursor-pointer"
      >
        <div className="text-[13px] font-semibold text-gold flex items-center gap-2">
          <RefreshCw className="size-3.5" />
          {t('upd.install')}
        </div>
        <div className="text-xs text-ink-2 mt-0.5">{t('upd.ready', { v: s.version ?? '' })}</div>
      </button>
    )
  if (s.status === 'downloading')
    return <div className="mx-3 mb-2 px-3 text-xs text-ink-3">{t('upd.downloading', { p: s.percent ?? 0 })}</div>
  return null
}

export function Shell({
  children,
  title,
  actions,
  full
}: {
  children: ReactNode
  title?: ReactNode
  actions?: ReactNode
  /** page pleine hauteur, sans défilement global (ex. review) */
  full?: boolean
}) {
  const { t } = useI18n()
  const route = useUi((s) => s.route)
  return (
    <div className="h-full flex">
      <aside className="w-[228px] shrink-0 flex flex-col bg-panel/60 border-r border-line">
        <div className="drag h-14 flex items-center px-3">
          <Logo />
        </div>
        <nav className="px-3 pt-2 flex flex-col gap-1">
          {NAV.map((n) => {
            const active = n.match.includes(route.page)
            return (
              <button
                key={n.page}
                onClick={() => ui.go({ page: n.page } as Route)}
                className={cx(
                  'h-10 rounded-lg flex items-center gap-3 px-3 text-sm transition cursor-pointer',
                  active ? 'bg-gold/10 text-gold font-semibold' : 'text-ink-2 hover:text-ink hover:bg-white/5'
                )}
              >
                <n.icon className="size-[18px]" strokeWidth={active ? 2.4 : 2} />
                {t(n.label)}
              </button>
            )
          })}
        </nav>
        <div className="flex-1" />
        <UpdateChip />
        <RankChip />
        <div className="px-3 pb-3">
          <button
            onClick={() => ui.go({ page: 'settings' })}
            className={cx(
              'w-full h-10 rounded-lg flex items-center gap-3 px-3 text-sm transition cursor-pointer',
              route.page === 'settings' ? 'bg-gold/10 text-gold font-semibold' : 'text-ink-2 hover:text-ink hover:bg-white/5'
            )}
          >
            <SettingsIcon className="size-[18px]" />
            {t('nav.settings')}
          </button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 flex flex-col app-glow">
        <header className="drag h-14 shrink-0 flex items-center gap-3 pl-8 pr-[150px]">
          <div className="text-[15px] font-semibold truncate min-w-0 flex items-center gap-3">{title}</div>
          <div className="flex-1" />
          {actions}
        </header>
        {full ? (
          <div className="flex-1 min-h-0 px-6 pb-6 pt-1">{children}</div>
        ) : (
          <div id="main-scroll" className="flex-1 overflow-y-auto">
            <div className="max-w-[1180px] mx-auto px-8 pb-12 pt-2">{children}</div>
          </div>
        )}
      </main>
    </div>
  )
}

export function Toasts() {
  const toasts = useUi((s) => s.toasts)
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 items-end pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cx(
            'animate-rise rounded-xl px-4 py-3 text-sm shadow-2xl ring-1 backdrop-blur bg-panel-2/95 max-w-sm',
            t.tone === 'good' ? 'ring-good/30' : t.tone === 'bad' ? 'ring-bad/30' : 'ring-line-2'
          )}
        >
          <span className={cx('mr-2', t.tone === 'good' ? 'text-good' : t.tone === 'bad' ? 'text-bad' : 'text-gold')}>●</span>
          {t.text}
        </div>
      ))}
    </div>
  )
}
