import type { ReactNode } from 'react'
import type { UnitSnap } from '@shared/types'
import { cx, UnitIcon } from './ui'

const HEX = 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)'

/** "D1" ou "D_1" (plateau adverse) -> "D1" */
const normLoc = (loc?: string) => (loc ?? '').replace('_', '').toUpperCase()

/**
 * Plateau hexagonal : 4 rangées (A = devant, D = derrière) de 7 cases.
 * `flip` affiche le plateau adverse tel qu'on le voit en jeu : rangée de devant en bas, colonnes en miroir.
 * `highlight` met en valeur des unités (par id) : `up` = vient de gagner une étoile, `new` = achetée ce round.
 */
export function HexBoard({
  units,
  size = 42,
  flip,
  highlight,
  dim
}: {
  units: UnitSnap[]
  size?: number
  flip?: boolean
  highlight?: Record<string, 'up' | 'new'>
  dim?: boolean
}) {
  const placed = units.filter((u) => /^[A-D][1-7]$/.test(normLoc(u.loc)))
  const loose = units.filter((u) => !placed.includes(u))
  const rows = flip ? ['D', 'C', 'B', 'A'] : ['A', 'B', 'C', 'D']
  const gap = 4
  const cell = size + gap
  if (!placed.length && !loose.length) return <div className="text-xs text-ink-3 py-2">—</div>
  const unit = (u: UnitSnap, key: number | string) => (
    <Highlighted key={key} mark={highlight?.[u.id]} size={size}>
      <UnitIcon unit={u} size={size} />
    </Highlighted>
  )
  return (
    <div className={cx(dim && 'opacity-70')}>
      {placed.length > 0 && (
        <div className="flex flex-col" style={{ gap: 2 }}>
          {rows.map((r, ri) => (
            <div key={r} className="flex" style={{ gap, paddingLeft: (flip ? ri % 2 === 0 : ri % 2 === 1) ? cell / 2 : 0 }}>
              {Array.from({ length: 7 }).map((_, c) => {
                const col = flip ? 7 - c : c + 1
                const u = placed.find((x) => normLoc(x.loc) === `${r}${col}`)
                return (
                  <div key={c} style={{ width: size, height: size + (u?.items.length ? 14 : 0) }} className="relative">
                    {u ? unit(u, `${u.id}-${r}${col}`) : <div className="bg-white/[0.03]" style={{ width: size, height: size, clipPath: HEX }} />}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
      {loose.length > 0 && <div className="flex flex-wrap gap-2 mt-2">{loose.map((u, i) => unit(u, i))}</div>}
    </div>
  )
}

/** Met en valeur une unité qui vient d'être achetée (+) ou de gagner une étoile (↑). */
export function Highlighted({ mark, size, children }: { mark?: 'up' | 'new'; size: number; children: ReactNode }) {
  if (!mark) return <div className="relative">{children}</div>
  return (
    <div className="relative animate-rise">
      <div
        className={cx(
          'absolute -inset-[3px] rounded-[11px] pointer-events-none ring-2',
          mark === 'up' ? 'ring-gold shadow-[0_0_16px_rgb(233_185_73/0.55)]' : 'ring-white/80 shadow-[0_0_12px_rgb(255_255_255/0.25)]'
        )}
        style={{ height: size + 6 }}
      />
      <span
        className={cx(
          'absolute -top-1.5 -left-1.5 z-20 size-4 rounded-full grid place-items-center text-[10px] font-extrabold leading-none ring-2 ring-panel',
          mark === 'up' ? 'bg-gold text-gold-ink' : 'bg-white text-bg'
        )}
      >
        {mark === 'up' ? '↑' : '+'}
      </span>
      {children}
    </div>
  )
}
