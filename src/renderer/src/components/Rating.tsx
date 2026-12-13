import { BookOpen, Check, Star, X } from 'lucide-react'
import { accuracy, RATINGS, ratingCounts } from '@shared/replay'
import type { MoveNote, MoveRating } from '@shared/types'
import { useI18n } from '../i18n'
import { cx } from './ui'

/** Couleurs et symboles des notes, repris des conventions de l'analyse d'échecs. */
export const RATING_COLOR: Record<MoveRating, string> = {
  brilliant: '#1fb8ad',
  great: '#5b9cf5',
  best: '#81b64c',
  good: '#96bc7b',
  book: '#a88865',
  inaccuracy: '#f2c94c',
  mistake: '#ffa459',
  miss: '#ff7769',
  blunder: '#f2453d'
}

const GLYPH: Partial<Record<MoveRating, string>> = {
  brilliant: '!!',
  great: '!',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??'
}

const ICON = { best: Star, good: Check, book: BookOpen, miss: X } as const

export function RatingBadge({ rating, size = 20, className }: { rating: MoveRating; size?: number; className?: string }) {
  const glyph = GLYPH[rating]
  const Icon = ICON[rating as keyof typeof ICON]
  return (
    <span
      className={cx('inline-grid place-items-center rounded-full shrink-0 text-white font-extrabold leading-none select-none', className)}
      style={{
        width: size,
        height: size,
        background: RATING_COLOR[rating],
        fontSize: glyph && glyph.length > 1 ? size * 0.46 : size * 0.6,
        letterSpacing: glyph && glyph.length > 1 ? '-0.06em' : undefined,
        boxShadow: '0 1px 0 rgb(0 0 0 / 0.35), inset 0 1px 0 rgb(255 255 255 / 0.2)'
      }}
    >
      {glyph ?? (Icon && <Icon style={{ width: size * 0.58, height: size * 0.58 }} strokeWidth={3} fill={rating === 'best' ? 'currentColor' : 'none'} />)}
    </span>
  )
}

/** Précision de la partie et nombre de coups de chaque note. `stack` : les notes passent sous l'anneau. */
export function Accuracy({ moves, stack }: { moves: MoveNote[]; stack?: boolean }) {
  const { t } = useI18n()
  const acc = accuracy(moves) ?? 0
  const counts = ratingCounts(moves)
  const r = 26
  const c = 2 * Math.PI * r
  const pills = (
    <div className="flex flex-wrap gap-1.5">
      {RATINGS.filter((k) => counts[k] > 0).map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5 h-6 pl-0.5 pr-2 rounded-full bg-white/[0.04] ring-1 ring-line text-xs whitespace-nowrap">
          <RatingBadge rating={k} size={19} />
          <span className="num font-semibold">{counts[k]}</span>
          <span style={{ color: RATING_COLOR[k] }}>{t(`rating.${k}` as 'rating.best')}</span>
        </span>
      ))}
    </div>
  )
  return (
    <div className={cx('flex gap-4', stack ? 'flex-col' : 'items-center')}>
      <div className="flex items-center gap-3 shrink-0">
        <div className="relative size-[60px] shrink-0">
          <svg viewBox="0 0 64 64" className="size-full -rotate-90">
            <circle cx="32" cy="32" r={r} fill="none" stroke="rgb(255 255 255 / 0.07)" strokeWidth="6" />
            <circle cx="32" cy="32" r={r} fill="none" stroke="#e9b949" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(acc / 100) * c} ${c}`} />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-lg font-bold num">{acc}</div>
        </div>
        {stack && (
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">{t('replay.accuracy')}</div>
            <div className="text-sm text-ink-2">{t('replay.accuracySub', { n: moves.length })}</div>
          </div>
        )}
      </div>
      {stack ? (
        pills
      ) : (
        <div className="flex-1 min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-3 mb-1.5">{t('replay.accuracy')}</div>
          {pills}
        </div>
      )}
    </div>
  )
}
