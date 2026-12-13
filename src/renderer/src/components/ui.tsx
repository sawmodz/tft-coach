import { AlertTriangle, Ban, Check, Loader2, Minus, X } from 'lucide-react'
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { describeError, describeStatus, useI18n } from '../i18n'
import { itemImg, ordinal, placementTone, unitImg } from '../lib/format'
import type { JobState } from '../lib/jobs'
import { ui } from '../lib/store'
import type { ItemRef, UnitSnap } from '@shared/types'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ----------------------------------------------------------------------------- boutons et cartes

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-gold text-gold-ink hover:bg-gold-2 shadow-[0_0_0_1px_rgb(233_185_73/0.4),0_8px_24px_-8px_rgb(233_185_73/0.5)] font-semibold',
  secondary: 'bg-panel-3 text-ink hover:bg-[#252c3e] ring-1 ring-line',
  ghost: 'text-ink-2 hover:text-ink hover:bg-white/5',
  danger: 'text-bad hover:bg-bad/10 ring-1 ring-bad/30'
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  loading,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: 'sm' | 'md' | 'lg'
  icon?: ReactNode
  loading?: boolean
}) {
  const sizes = { sm: 'h-8 px-3 text-[13px] gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-12 px-6 text-[15px] gap-2.5' }
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        'inline-flex items-center justify-center rounded-lg transition-all duration-150 select-none whitespace-nowrap',
        'disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98] cursor-pointer',
        VARIANTS[variant],
        sizes[size],
        className
      )}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  )
}

export function Card({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className={cx(
        'rounded-2xl bg-panel ring-1 ring-line',
        onClick && 'cursor-pointer transition hover:ring-line-2 hover:bg-panel-2',
        className
      )}
    >
      {children}
    </div>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h2 className="text-[13px] font-semibold tracking-wide uppercase text-ink-2">{children}</h2>
      {action}
    </div>
  )
}

export function Pill({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'gold' | 'good' | 'bad' | 'blue'; className?: string }) {
  const tones = {
    neutral: 'bg-white/5 text-ink-2 ring-line',
    gold: 'bg-gold/10 text-gold ring-gold/25',
    good: 'bg-good/10 text-good ring-good/25',
    bad: 'bg-bad/10 text-bad ring-bad/25',
    blue: 'bg-chart-dot/10 text-chart-dot ring-chart-dot/25'
  }
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 h-6 text-xs font-medium ring-1 whitespace-nowrap', tones[tone], className)}>
      {children}
    </span>
  )
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center py-12 px-6">
      <div className="size-14 rounded-2xl bg-panel-3 grid place-items-center text-ink-3 mb-4">{icon}</div>
      <div className="font-semibold">{title}</div>
      {text && <div className="text-sm text-ink-2 mt-1 max-w-sm">{text}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

// ----------------------------------------------------------------------------- placement

export function Placement({ p, size = 'md' }: { p: number; size?: 'sm' | 'md' | 'lg' }) {
  const { lang } = useI18n()
  const tone = placementTone(p)
  const tones = {
    gold: 'bg-gradient-to-b from-[#f6d27a] to-[#d39d2c] text-gold-ink shadow-[0_0_18px_-4px_rgb(233_185_73/0.7)]',
    good: 'bg-good/15 text-good ring-1 ring-good/30',
    neutral: 'bg-white/5 text-ink-2 ring-1 ring-line'
  }
  const sizes = { sm: 'size-8 text-[13px] rounded-lg', md: 'size-11 text-base rounded-xl', lg: 'size-16 text-2xl rounded-2xl' }
  return (
    <div className={cx('grid place-items-center font-bold shrink-0 num', tones[tone], sizes[size])}>
      {ordinal(p, lang)}
    </div>
  )
}

// ----------------------------------------------------------------------------- unités et objets

const COST_RING: Record<number, string> = {
  1: 'ring-cost-1',
  2: 'ring-cost-2',
  3: 'ring-cost-3',
  4: 'ring-cost-4',
  5: 'ring-cost-5'
}

export function ItemIcon({ item, size = 16 }: { item: ItemRef; size?: number }) {
  const [broken, setBroken] = useState(false)
  return broken ? (
    <span
      title={item.name}
      style={{ width: size, height: size }}
      className="rounded-[3px] bg-panel-3 ring-1 ring-line text-[8px] grid place-items-center text-ink-3"
    >
      {item.name.slice(0, 1)}
    </span>
  ) : (
    <img
      src={itemImg(item.id, size * 2)}
      alt={item.name}
      title={item.name}
      width={size}
      height={size}
      onError={() => setBroken(true)}
      className="rounded-[3px] ring-1 ring-black/60"
      draggable={false}
    />
  )
}

export function UnitIcon({ unit, size = 44, showItems = true }: { unit: UnitSnap; size?: number; showItems?: boolean }) {
  const [broken, setBroken] = useState(false)
  const stars = unit.stars ?? 1
  const tip = `${unit.name}${unit.stars ? ` ★${unit.stars}` : ''}${unit.items.length ? ` — ${unit.items.map((i) => i.name).join(', ')}` : ''}`
  return (
    <div className="flex flex-col items-center gap-1" title={tip} style={{ width: size }}>
      <div className="relative">
        {stars >= 2 && (
          <div
            className={cx(
              'absolute -top-2 left-1/2 -translate-x-1/2 z-10 text-[10px] leading-none tracking-[-1px] drop-shadow',
              stars >= 3 ? 'text-gold' : 'text-[#cfd6e2]'
            )}
          >
            {'★'.repeat(Math.min(stars, 4))}
          </div>
        )}
        <div
          className={cx('rounded-lg overflow-hidden ring-2 bg-panel-3', COST_RING[unit.cost ?? 1] ?? 'ring-line-2')}
          style={{ width: size, height: size }}
        >
          {broken ? (
            <div className="size-full grid place-items-center text-[11px] font-semibold text-ink-2 text-center leading-tight px-0.5">
              {unit.name.slice(0, 6)}
            </div>
          ) : (
            <img
              src={unitImg(unit.id, size * 2)}
              alt={unit.name}
              className="size-full object-cover"
              onError={() => setBroken(true)}
              draggable={false}
            />
          )}
        </div>
      </div>
      {showItems && unit.items.length > 0 && (
        <div className="flex gap-px">
          {unit.items.slice(0, 3).map((it, i) => (
            <ItemIcon key={i} item={it} size={Math.max(12, Math.round(size / 3) - 1)} />
          ))}
        </div>
      )}
    </div>
  )
}

// ----------------------------------------------------------------------------- axes de travail

export function ResultDot({ pass, size = 18, title }: { pass: boolean | null; size?: number; title?: string }) {
  const base = 'rounded-full grid place-items-center shrink-0'
  const icon = Math.round(size * 0.62)
  if (pass === true)
    return (
      <span title={title} className={cx(base, 'bg-good/15 text-good ring-1 ring-good/40')} style={{ width: size, height: size }}>
        <Check style={{ width: icon, height: icon }} strokeWidth={3} />
      </span>
    )
  if (pass === false)
    return (
      <span title={title} className={cx(base, 'bg-bad/15 text-bad ring-1 ring-bad/40')} style={{ width: size, height: size }}>
        <X style={{ width: icon, height: icon }} strokeWidth={3} />
      </span>
    )
  return (
    <span title={title} className={cx(base, 'bg-white/5 text-ink-3 ring-1 ring-line')} style={{ width: size, height: size }}>
      <Minus style={{ width: icon, height: icon }} strokeWidth={3} />
    </span>
  )
}

// ----------------------------------------------------------------------------- tâches du coach

/** Arrête une tâche en cours (le processus principal coupe l'appel à Claude ou l'import). */
export function CancelJob({ job }: { job: JobState }) {
  const { t } = useI18n()
  const [asked, setAsked] = useState(false)
  if (job.done || job.id.startsWith('local-')) return null
  return (
    <button
      type="button"
      disabled={asked}
      title={t('job.cancelHint')}
      onClick={() => {
        setAsked(true)
        window.api.jobs.cancel(job.id)
      }}
      className="no-drag inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-ink-3 hover:text-ink hover:bg-white/5 cursor-pointer disabled:opacity-50 disabled:cursor-default"
    >
      <X className="size-3" />
      {t('job.cancel')}
    </button>
  )
}

export function JobStatus({ job, cancel = true }: { job: JobState; cancel?: boolean }) {
  const { t } = useI18n()
  return (
    <div className="flex items-center gap-2.5 text-sm text-ink-2">
      <span className="relative flex size-2.5">
        <span className="absolute inline-flex size-full rounded-full bg-gold opacity-60 animate-ping" />
        <span className="relative inline-flex size-2.5 rounded-full bg-gold" />
      </span>
      {describeStatus(t, job.status)}
      {cancel && <CancelJob job={job} />}
    </div>
  )
}

export function JobError({ job, onRetry }: { job: JobState; onRetry?: () => void }) {
  const { t } = useI18n()
  if (!job.error) return null
  if (job.error.message === 'CANCELLED')
    return (
      <div className="flex items-center gap-3 rounded-xl bg-white/[0.03] ring-1 ring-line p-3.5 text-sm text-ink-2">
        <Ban className="size-4 text-ink-3 shrink-0" />
        <div className="flex-1">{describeError(t, job.error.message)}</div>
        {onRetry && (
          <Button size="sm" variant="ghost" onClick={onRetry}>
            {t('common.retry')}
          </Button>
        )}
      </div>
    )
  return (
    <div className="flex items-start gap-3 rounded-xl bg-bad/8 ring-1 ring-bad/25 p-3.5 text-sm">
      <AlertTriangle className="size-4.5 text-bad shrink-0 mt-0.5" />
      <div className="flex-1">{describeError(t, job.error.message)}</div>
      {job.error.needKey ? (
        <Button size="sm" variant="secondary" onClick={() => ui.go({ page: 'settings' })}>
          {t('err.fixKey')}
        </Button>
      ) : (
        onRetry && (
          <Button size="sm" variant="ghost" onClick={onRetry}>
            {t('common.retry')}
          </Button>
        )
      )}
    </div>
  )
}

export function StatTile({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-xl bg-panel-2 ring-1 ring-line px-4 py-3 min-w-0">
      <div className="text-xs text-ink-2 truncate">{label}</div>
      <div className="text-[22px] font-semibold mt-0.5 font-[family-name:var(--font-display)]">{value}</div>
      {sub && <div className={cx('text-xs mt-0.5', tone === 'good' ? 'text-good' : tone === 'bad' ? 'text-bad' : 'text-ink-3')}>{sub}</div>}
    </div>
  )
}
