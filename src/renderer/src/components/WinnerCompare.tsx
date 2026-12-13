import { ArrowDownRight, Flag, Gauge } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { compareFacts, type Comparison } from '@shared/compare'
import type { LawId } from '@shared/laws'
import { useI18n } from '../i18n'
import { LawHint } from './Laws'

/**
 * Toi et le 1er de la partie, round après round : PV, niveau, et ton or (celui des autres n'est pas connu).
 * Trois petits graphiques sur le même axe des rounds plutôt qu'un graphique à deux échelles.
 * Couleurs validées sur le fond sombre (daltonisme compris) : toi #c4922f, le 1er #5b9cf5.
 */
const ME = '#c4922f'
const REF = '#5b9cf5'
const GRID = 'rgb(255 255 255 / 0.07)'
const AXIS = '#667085'

interface Series {
  color: string
  values: (number | null)[]
  step?: boolean
}

interface Panel {
  key: string
  label: string
  h: number
  min: number
  max: number
  ticks: number[]
  series: Series[]
  guide?: { v: number; label: string }
}

function pathOf(values: (number | null)[], x: (i: number) => number, y: (v: number) => number, step = false): string {
  let d = ''
  let open = false
  values.forEach((v, i) => {
    if (v === null) {
      open = false
      return
    }
    const px = x(i).toFixed(1)
    const py = y(v).toFixed(1)
    if (!open) d += `M${px},${py}`
    else d += step ? `H${px}V${py}` : `L${px},${py}`
    open = true
  })
  return d
}

export function WinnerCompare({ c, onRound }: { c: Comparison; onRound?: (stage: string) => void }) {
  const { t } = useI18n()
  const wrap = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  const [hover, setHover] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (!wrap.current) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(wrap.current)
    return () => ro.disconnect()
  }, [])

  const first = c.ref.placement === 1
  const refName = first ? t('cmp.ref1') : t('cmp.ref2')
  const refLow = first ? t('cmp.refLow1') : t('cmp.refLow2')
  const pts = c.points
  const n = pts.length

  const panels = useMemo((): Panel[] => {
    const hp = (v: number | null) => (v === null ? null : Math.max(v, 0))
    const levels = pts.flatMap((p) => [p.me.level, p.ref.level]).filter((v): v is number => v !== null)
    const lMin = Math.max(Math.min(...levels, 10) - 0.5, 0)
    const lMax = Math.max(...levels, 1) + 0.5
    const golds = pts.map((p) => p.gold).filter((v): v is number => v !== null)
    const gMax = Math.max(60, ...golds)
    return [
      {
        key: 'hp',
        label: t('cmp.hpAfter'),
        h: 128,
        min: 0,
        max: 100,
        ticks: [0, 50, 100],
        series: [
          { color: REF, values: pts.map((p) => hp(p.ref.hp)) },
          { color: ME, values: pts.map((p) => hp(p.me.hp)) }
        ]
      },
      {
        key: 'level',
        label: t('cmp.level'),
        h: 70,
        min: lMin,
        max: lMax,
        ticks: [2, 4, 6, 8, 10].filter((v) => v > lMin && v < lMax),
        series: [
          { color: REF, values: pts.map((p) => p.ref.level), step: true },
          { color: ME, values: pts.map((p) => p.me.level), step: true }
        ]
      },
      {
        key: 'gold',
        label: t('cmp.gold'),
        h: 58,
        min: 0,
        max: gMax,
        ticks: [0],
        series: [{ color: ME, values: pts.map((p) => p.gold) }],
        guide: { v: 50, label: t('cmp.cap') }
      }
    ]
  }, [pts, t])

  const padL = 30
  const padR = 64
  const head = 18 // place du titre de chaque graphique
  const gap = 10
  const foot = 18
  const tops: number[] = []
  let H = 0
  for (const p of panels) {
    tops.push(H + head)
    H += head + p.h + gap
  }
  H += foot - gap
  const iw = Math.max(w - padL - padR, 1)
  const x = (i: number) => padL + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw)
  const yOf = (p: Panel, top: number) => (v: number) => top + p.h - ((Math.min(Math.max(v, p.min), p.max) - p.min) / (p.max - p.min)) * p.h
  const edge = (i: number) => (i <= 0 ? padL - 6 : i >= n ? w - padR + 6 : (x(i - 1) + x(i)) / 2)

  // séparation et numéro de chaque stage
  const stages: { label: string; from: number; to: number }[] = []
  pts.forEach((p, i) => {
    const s = p.stage.split('-')[0]
    const last = stages[stages.length - 1]
    if (last && last.label === s) last.to = i
    else stages.push({ label: s, from: i, to: i })
  })

  // étiquettes directes au bout des courbes de PV, écartées si elles se chevauchent
  const hpPanel = panels[0]
  const yHp = yOf(hpPanel, tops[0])
  const lastOf = (vals: (number | null)[]) => {
    for (let i = vals.length - 1; i >= 0; i--) if (vals[i] !== null) return { i, v: vals[i]! }
    return null
  }
  const endRef = lastOf(hpPanel.series[0].values)
  const endMe = lastOf(hpPanel.series[1].values)
  let yRef = endRef ? yHp(endRef.v) : 0
  let yMe = endMe ? yHp(endMe.v) : 0
  if (endRef && endMe && Math.abs(yRef - yMe) < 13) {
    const mid = (yRef + yMe) / 2
    const up = yRef <= yMe
    yRef = mid + (up ? -7 : 7)
    yMe = mid + (up ? 7 : -7)
  }

  const facts = compareFacts(c)
  const at41 = facts.at41
  const when = (s: string | null) => (s ? t('cmp.atStage', { s }) : t('cmp.never'))
  const idx = (s: string | null) => (s ? pts.findIndex((p) => p.stage === s) : -1)
  const lines: { icon: ReactNode; text: string }[] = []
  if (at41 && at41.me.hpStart !== null && at41.ref.hpStart !== null)
    lines.push({
      icon: <Flag className="size-3.5" />,
      text: t('cmp.at41', { stage: at41.stage, meHp: at41.me.hpStart, meLvl: at41.me.level ?? '?', ref: refLow, refHp: at41.ref.hpStart, refLvl: at41.ref.level ?? '?' })
    })
  if (facts.level8.me || facts.level8.ref)
    lines.push({ icon: <Gauge className="size-3.5" />, text: t('cmp.level8', { me: when(facts.level8.me), ref: refLow, other: when(facts.level8.ref) }) })
  if (facts.lostAfter41)
    lines.push({
      icon: <ArrowDownRight className="size-3.5" />,
      text: t('cmp.lost', { from: at41!.stage, to: facts.lostAfter41.until, me: facts.lostAfter41.me, ref: refLow, other: facts.lostAfter41.ref })
    })

  // une leçon tirée des chiffres, quand ils parlent d'eux-mêmes
  let insight: { text: string; law: LawId } | null = null
  const l8me = idx(facts.level8.me)
  const l8ref = idx(facts.level8.ref)
  if (
    at41 &&
    at41.ref.hpStart !== null &&
    at41.me.hpStart !== null &&
    at41.ref.hpStart < at41.me.hpStart &&
    facts.lostAfter41 &&
    facts.lostAfter41.ref < facts.lostAfter41.me
  )
    insight = { text: t('cmp.insightHp', { ref: refName, stage: at41.stage }), law: 'hp' }
  else if (l8ref >= 0 && (l8me < 0 || l8me - l8ref >= 2))
    insight = { text: t(l8me < 0 ? 'cmp.insightLevelNever' : 'cmp.insightLevel', { ref: refName, n: l8me - l8ref }), law: 'relative' }

  const h = hover !== null ? pts[hover] : null
  const v = (n: number | null) => (n === null ? '–' : String(Math.max(n, 0)))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-5 text-xs text-ink-2">
        <span className="flex items-center gap-2">
          <span className="w-4 h-0.5 rounded" style={{ background: ME }} />
          {t('cmp.me')}
        </span>
        <span className="flex items-center gap-2">
          <span className="w-4 h-0.5 rounded" style={{ background: REF }} />
          {refName} <span className="text-ink-3">({c.ref.name})</span>
        </span>
        {onRound && <span className="ml-auto text-ink-3">{t('cmp.click')}</span>}
      </div>

      <div ref={wrap} className="relative select-none" style={{ height: H }} onMouseLeave={() => setHover(null)}>
        {w > 0 && n > 0 && (
          <svg width={w} height={H} className="block overflow-visible" role="img" aria-label={t('cmp.aria', { ref: refLow })}>
            {stages.slice(1).map((s) => (
              <line key={s.label} x1={edge(s.from)} x2={edge(s.from)} y1={tops[0] - 4} y2={H - foot} stroke={GRID} />
            ))}
            {stages.map((s) => (
              <text key={s.label} x={(x(s.from) + x(s.to)) / 2} y={H - 4} textAnchor="middle" fontSize="10" fill={AXIS}>
                {s.label}
              </text>
            ))}
            {panels.map((p, k) => {
              const top = tops[k]
              const y = yOf(p, top)
              return (
                <g key={p.key}>
                  <text x={padL - 2} y={top - 6} fontSize="10.5" fontWeight="600" fill="#9aa4b6">
                    {p.label}
                  </text>
                  {p.ticks.map((tk) => (
                    <g key={tk}>
                      <line x1={padL} x2={w - padR} y1={y(tk)} y2={y(tk)} stroke={GRID} />
                      <text x={padL - 6} y={y(tk) + 3} textAnchor="end" fontSize="9.5" fill={AXIS} className="num">
                        {tk}
                      </text>
                    </g>
                  ))}
                  {p.guide && p.guide.v <= p.max && (
                    <g>
                      <line x1={padL} x2={w - padR} y1={y(p.guide.v)} y2={y(p.guide.v)} stroke="rgb(255 255 255 / 0.22)" strokeDasharray="3 4" />
                      <text x={padL - 6} y={y(p.guide.v) + 3} textAnchor="end" fontSize="9.5" fill={AXIS} className="num">
                        {p.guide.v}
                      </text>
                      <text x={w - padR + 6} y={y(p.guide.v) + 3} fontSize="9.5" fill={AXIS}>
                        {p.guide.label}
                      </text>
                    </g>
                  )}
                  {p.series.map((s, j) => (
                    <path key={j} d={pathOf(s.values, x, y, s.step)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                  ))}
                  {hover !== null &&
                    p.series.map((s, j) =>
                      s.values[hover] === null ? null : (
                        <circle key={j} cx={x(hover)} cy={y(s.values[hover]!)} r={4} fill={s.color} stroke="#10141e" strokeWidth="2" />
                      )
                    )}
                </g>
              )
            })}
            {/* étiquettes au bout des courbes de PV */}
            {endRef && (
              <text x={x(endRef.i) + 8} y={yRef + 3.5} fontSize="11" fill="#e9edf4">
                {refName}
              </text>
            )}
            {endMe && (
              <text x={x(endMe.i) + 8} y={yMe + 3.5} fontSize="11" fill="#e9edf4">
                {t('cmp.me')}
              </text>
            )}
            {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={tops[0] - 4} y2={H - foot} stroke="rgb(255 255 255 / 0.25)" />}
            {pts.map((p, i) => (
              <rect
                key={i}
                x={edge(i)}
                y={0}
                width={Math.max(edge(i + 1) - edge(i), 1)}
                height={H}
                fill="transparent"
                className={onRound ? 'cursor-pointer' : undefined}
                onMouseEnter={() => setHover(i)}
                onClick={() => onRound?.(p.stage)}
              />
            ))}
          </svg>
        )}
        {h && hover !== null && (
          <div
            className="absolute top-0 pointer-events-none rounded-lg bg-panel-3 ring-1 ring-line-2 px-3 py-2 text-xs shadow-lg z-10 whitespace-nowrap"
            style={x(hover) > w / 2 ? { right: w - x(hover) + 12 } : { left: x(hover) + 12 }}
          >
            <div className="font-semibold num mb-1">{h.stage}</div>
            <div className="flex items-center gap-2 text-ink-2">
              <span className="w-3 h-0.5 rounded" style={{ background: ME }} />
              {t('cmp.tipMe', { from: v(h.me.hpStart), hp: v(h.me.hp), lvl: v(h.me.level), gold: v(h.gold) })}
            </div>
            <div className="flex items-center gap-2 text-ink-2">
              <span className="w-3 h-0.5 rounded" style={{ background: REF }} />
              {t('cmp.tipRef', { ref: refName, from: v(h.ref.hpStart), hp: v(h.ref.hp), lvl: v(h.ref.level) })}
            </div>
          </div>
        )}
      </div>

      {lines.length > 0 && (
        <ul className="flex flex-col gap-1.5 text-sm text-ink-2">
          {lines.map((l, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="text-ink-3 mt-0.5">{l.icon}</span>
              <span>{l.text}</span>
            </li>
          ))}
        </ul>
      )}
      {insight && (
        <div className="rounded-xl bg-panel-2 ring-1 ring-line px-4 py-3 flex flex-col gap-2.5">
          <p className="text-sm leading-relaxed">{insight.text}</p>
          <LawHint id={insight.law} />
        </div>
      )}

      <details className="text-xs text-ink-3">
        <summary className="cursor-pointer hover:text-ink-2 w-fit">{t('cmp.table')}</summary>
        <div className="mt-2 max-h-64 overflow-y-auto rounded-lg ring-1 ring-line">
          <table className="w-full text-left num">
            <thead className="sticky top-0 bg-panel-2 text-ink-2">
              <tr>
                <th className="px-3 py-1.5 font-medium">{t('cmp.round')}</th>
                <th className="px-3 py-1.5 font-medium">{t('cmp.me')} · {t('cmp.hp')}</th>
                <th className="px-3 py-1.5 font-medium">{t('cmp.me')} · {t('cmp.level')}</th>
                <th className="px-3 py-1.5 font-medium">{t('cmp.gold')}</th>
                <th className="px-3 py-1.5 font-medium">{refName} · {t('cmp.hp')}</th>
                <th className="px-3 py-1.5 font-medium">{refName} · {t('cmp.level')}</th>
              </tr>
            </thead>
            <tbody>
              {pts.map((p) => (
                <tr key={p.stage} className="border-t border-line text-ink-2">
                  <td className="px-3 py-1">{p.stage}</td>
                  <td className="px-3 py-1">
                    {v(p.me.hpStart)} → {v(p.me.hp)}
                  </td>
                  <td className="px-3 py-1">{v(p.me.level)}</td>
                  <td className="px-3 py-1">{v(p.gold)}</td>
                  <td className="px-3 py-1">
                    {v(p.ref.hpStart)} → {v(p.ref.hp)}
                  </td>
                  <td className="px-3 py-1">{v(p.ref.level)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
