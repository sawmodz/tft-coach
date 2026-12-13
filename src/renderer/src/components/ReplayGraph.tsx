import { useEffect, useMemo, useRef, useState } from 'react'
import { isKeyRating, lobbyRank } from '@shared/replay'
import type { MoveNote, RoundSnap } from '@shared/types'
import { useI18n } from '../i18n'
import { ordinal } from '../lib/format'
import { RATING_COLOR } from './Rating'

/**
 * Courbe de la partie, façon barre d'évaluation aux échecs : ta place dans le lobby (d'après les PV)
 * à chaque round, avec les coups notés par le coach. 1er en haut, 8e en bas.
 */
export function ReplayGraph({
  rounds,
  notes,
  placement,
  selected,
  onSelect,
  height = 96
}: {
  rounds: RoundSnap[]
  notes: Map<string, MoveNote>
  placement: number
  selected?: number
  onSelect?: (i: number) => void
  height?: number
}) {
  const { t, lang } = useI18n()
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  const [hover, setHover] = useState<number | null>(null)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])

  const ranks = useMemo(() => {
    let last = 4.5
    return rounds.map((r) => {
      const v = lobbyRank(r)
      if (v !== null) last = v
      return last
    })
  }, [rounds])

  const n = rounds.length
  const padL = 6
  const padR = 40
  const padT = 8
  const padB = 16
  const x = (i: number) => padL + (n <= 1 ? 0 : (i / (n - 1)) * Math.max(w - padL - padR, 1))
  const y = (rank: number) => padT + ((rank - 1) / 7) * (height - padT - padB)
  const bottom = height - padB

  // séparation et numéro de chaque stage
  const stages: { label: string; from: number; to: number }[] = []
  rounds.forEach((r, i) => {
    const s = r.stage.split('-')[0]
    const last = stages[stages.length - 1]
    if (last && last.label === s) last.to = i
    else stages.push({ label: s, from: i, to: i })
  })

  const line = ranks.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const area = n ? `${line} L${x(n - 1).toFixed(1)},${bottom} L${x(0).toFixed(1)},${bottom} Z` : ''
  const edge = (i: number) => (i <= 0 ? 0 : i >= n ? w : (x(i - 1) + x(i)) / 2)
  const tip = hover ?? null

  return (
    <div ref={ref} className="relative select-none" style={{ height }} aria-label={t('replay.position')}>
      {w > 0 && n > 0 && (
        <svg width={w} height={height} className="block overflow-visible">
          <defs>
            <linearGradient id="rg-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="rgb(233 237 244)" stopOpacity="0.22" />
              <stop offset="1" stopColor="rgb(233 237 244)" stopOpacity="0.03" />
            </linearGradient>
          </defs>
          {stages.slice(1).map((s) => (
            <line key={s.label} x1={edge(s.from)} x2={edge(s.from)} y1={padT - 4} y2={bottom} stroke="rgb(255 255 255 / 0.06)" />
          ))}
          {stages.map((s) => (
            <text key={s.label} x={(x(s.from) + x(s.to)) / 2} y={height - 3} textAnchor="middle" fontSize="10" fill="#667085">
              {s.label}
            </text>
          ))}
          <line x1={padL} x2={w - padR} y1={y(4.5)} y2={y(4.5)} stroke="rgb(255 255 255 / 0.16)" strokeDasharray="3 4" />
          <text x={padL + 2} y={y(4.5) - 4} fontSize="9" fill="#667085">
            {t('replay.top4')}
          </text>
          <path d={area} fill="url(#rg-area)" />
          <path d={line} fill="none" stroke="#c9d1de" strokeWidth="1.6" strokeLinejoin="round" />
          {/* place finale */}
          <line x1={x(n - 1)} x2={w - padR + 10} y1={y(ranks[n - 1])} y2={y(placement)} stroke="#e9b949" strokeOpacity="0.5" strokeDasharray="2 3" />
          <g transform={`translate(${w - padR + 10}, ${y(placement)})`}>
            <rect x={0} y={-8} width={28} height={16} rx={5} fill={placement <= 4 ? '#e9b949' : '#1e2434'} stroke={placement <= 4 ? 'none' : 'rgb(255 255 255 / 0.12)'} />
            <text x={14} y={4} textAnchor="middle" fontSize="10" fontWeight="700" fill={placement <= 4 ? '#1a1305' : '#9aa4b6'}>
              {ordinal(placement, lang)}
            </text>
          </g>
          {selected !== undefined && selected >= 0 && selected < n && (
            <line x1={x(selected)} x2={x(selected)} y1={padT - 4} y2={bottom} stroke="#e9b949" strokeWidth="1.5" />
          )}
          {rounds.map((r, i) => {
            const note = notes.get(r.stage)
            const key = isKeyRating(note?.rating)
            const sel = i === selected
            if (!key && !sel && i !== hover) return null
            return (
              <circle
                key={i}
                cx={x(i)}
                cy={y(ranks[i])}
                r={sel ? 5 : key ? 4 : 3}
                fill={note && key ? RATING_COLOR[note.rating] : sel ? '#e9b949' : '#c9d1de'}
                stroke="#10141e"
                strokeWidth="1.5"
              />
            )
          })}
          {onSelect &&
            rounds.map((_, i) => (
              <rect
                key={i}
                x={edge(i)}
                y={0}
                width={Math.max(edge(i + 1) - edge(i), 1)}
                height={height}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover((h) => (h === i ? null : h))}
                onClick={() => onSelect(i)}
              />
            ))}
        </svg>
      )}
      {tip !== null && rounds[tip] && (
        <div
          className="absolute -top-7 -translate-x-1/2 pointer-events-none whitespace-nowrap rounded-md bg-panel-3 ring-1 ring-line-2 px-2 py-0.5 text-[11px] text-ink z-10"
          style={{ left: x(tip) }}
        >
          <span className="font-semibold num">{rounds[tip].stage}</span>
          {notes.get(rounds[tip].stage) && <span className="text-ink-2"> · {notes.get(rounds[tip].stage)!.title}</span>}
        </div>
      )}
    </div>
  )
}
