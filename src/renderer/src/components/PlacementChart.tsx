import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { GameSummary } from '@shared/types'
import { useI18n } from '../i18n'
import { ordinal, shortDate } from '../lib/format'
import { ui } from '../lib/store'

/**
 * Placements des dernières parties (1er en haut) + moyenne glissante sur 5 parties.
 * Couleurs validées pour le fond sombre (daltonisme compris) : points #5b9cf5, moyenne #c4922f.
 */
export function PlacementChart({ games }: { games: GameSummary[] }) {
  const { t, lang } = useI18n()
  const wrap = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(800)
  const [hover, setHover] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (!wrap.current) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(wrap.current)
    return () => ro.disconnect()
  }, [])

  const data = useMemo(() => [...games].reverse().slice(-40), [games]) // plus ancienne → plus récente
  const avg = useMemo(
    () =>
      data.map((_, i) => {
        const win = data.slice(Math.max(0, i - 4), i + 1)
        return win.reduce((s, g) => s + g.placement, 0) / win.length
      }),
    [data]
  )

  const H = 260
  const pad = { l: 36, r: 16, t: 14, b: 28 }
  const iw = Math.max(10, w - pad.l - pad.r)
  const ih = H - pad.t - pad.b
  const x = (i: number) => pad.l + (data.length <= 1 ? iw / 2 : (i / (data.length - 1)) * iw)
  const y = (p: number) => pad.t + ((p - 1) / 7) * ih
  const step = data.length > 1 ? iw / (data.length - 1) : iw
  const path = avg.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const h = hover !== null ? data[hover] : null
  const dec = (v: number) => v.toFixed(1).replace('.', lang === 'fr' ? ',' : '.')

  return (
    <div>
      <div className="flex items-center gap-5 text-xs text-ink-2 mb-3">
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-chart-dot" />
          {t('progress.legendGame')}
        </span>
        <span className="flex items-center gap-2">
          <span className="w-4 h-0.5 rounded bg-chart-line" />
          {t('progress.legendAvg')}
        </span>
      </div>
      <div ref={wrap} className="relative" onMouseLeave={() => setHover(null)}>
        <svg width={w} height={H} className="block" role="img" aria-label={t('progress.placements')}>
          {/* grille : 1 à 8 */}
          {[1, 2, 3, 4, 5, 6, 7, 8].map((p) => (
            <g key={p}>
              <line x1={pad.l} x2={w - pad.r} y1={y(p)} y2={y(p)} stroke="rgb(255 255 255 / 0.05)" strokeWidth={1} />
              <text x={pad.l - 10} y={y(p)} dy="0.35em" textAnchor="end" fontSize={11} fill="#667085" className="num">
                {p}
              </text>
            </g>
          ))}
          {/* seuil top 4 */}
          <line x1={pad.l} x2={w - pad.r} y1={y(4.5)} y2={y(4.5)} stroke="#9aa4b6" strokeWidth={1.5} strokeDasharray="6 4" />
          <text x={w - pad.r} y={y(4.5) - 6} textAnchor="end" fontSize={11} fill="#9aa4b6">
            {t('progress.top4')}
          </text>
          {/* survol */}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="rgb(255 255 255 / 0.15)" strokeWidth={1} />}
          {/* moyenne glissante */}
          {data.length > 1 && <path d={path} fill="none" stroke="#c4922f" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
          {/* parties */}
          {data.map((g, i) => (
            <circle
              key={g.matchId}
              cx={x(i)}
              cy={y(g.placement)}
              r={hover === i ? 6 : 4.5}
              fill="#5b9cf5"
              stroke="#10141e"
              strokeWidth={2}
            />
          ))}
          {/* dernière moyenne : étiquette directe */}
          {avg.length > 0 && (
            <text x={x(avg.length - 1) - 8} y={y(avg[avg.length - 1]) - 10} textAnchor="end" fontSize={11} fontWeight={600} fill="#e9edf4">
              {dec(avg[avg.length - 1])}
            </text>
          )}
          {/* zones de survol, plus larges que les points */}
          {data.map((g, i) => (
            <rect
              key={`hit-${g.matchId}`}
              x={x(i) - step / 2}
              y={pad.t}
              width={Math.max(step, 12)}
              height={ih}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHover(i)}
              onClick={() => ui.go({ page: 'game', id: g.matchId })}
            />
          ))}
          {/* dates */}
          {data.length > 0 && (
            <>
              <text x={x(0)} y={H - 8} fontSize={11} fill="#667085" textAnchor={data.length > 1 ? 'start' : 'middle'}>
                {shortDate(data[0].date, lang)}
              </text>
              {data.length > 1 && (
                <text x={x(data.length - 1)} y={H - 8} fontSize={11} fill="#667085" textAnchor="end">
                  {shortDate(data[data.length - 1].date, lang)}
                </text>
              )}
            </>
          )}
        </svg>
        {h && hover !== null && (
          <div
            className="absolute pointer-events-none rounded-xl bg-panel-3 ring-1 ring-line-2 shadow-2xl px-3 py-2 text-xs w-52 animate-fade-in"
            style={{
              left: Math.min(Math.max(x(hover) - 104, 0), w - 208),
              top: y(h.placement) > H / 2 ? y(h.placement) - 84 : y(h.placement) + 14
            }}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">{ordinal(h.placement, lang)}</span>
              <span className="text-ink-3">{shortDate(h.date, lang)}</span>
            </div>
            <div className="text-ink-2 mt-1 truncate">{h.comp}</div>
            <div className="text-ink-3 mt-0.5">
              {t('progress.legendAvg')} : {dec(avg[hover])}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
