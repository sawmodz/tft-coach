import { parseRank, RANK_LABELS, RANKS } from '@shared/curriculum'
import type { GameSummary, Lang } from '@shared/types'

const CDN = 'https://cdn.metatft.com/cdn-cgi/image/width={w},height={w},format=auto/https://cdn.metatft.com/file/metatft'

export const unitImg = (id: string, size = 64) => `${CDN.replace(/\{w\}/g, String(size))}/champions/${id.toLowerCase()}.png`
export const itemImg = (id: string, size = 32) => `${CDN.replace(/\{w\}/g, String(size))}/items/${id.toLowerCase()}.png`

export const money = (v: number | null | undefined) =>
  v === null || v === undefined ? '' : v < 0.01 ? '< 0,01 $' : `${v.toFixed(2).replace('.', ',')} $`

export const moneyFor = (lang: Lang) => (v: number | null | undefined) =>
  v === null || v === undefined ? '' : lang === 'fr' ? money(v) : v < 0.01 ? '< $0.01' : `$${v.toFixed(2)}`

export function ordinal(n: number, lang: Lang): string {
  if (lang === 'fr') return n === 1 ? '1er' : `${n}e`
  const s = ['th', 'st', 'nd', 'rd'][n % 100 >= 11 && n % 100 <= 13 ? 0 : n % 10] ?? 'th'
  return `${n}${s}`
}

export function relDate(ts: number, lang: Lang): string {
  const d = new Date(ts)
  const now = new Date()
  const day = 24 * 3600 * 1000
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((startOf(now) - startOf(d)) / day)
  const time = d.toLocaleTimeString(lang === 'fr' ? 'fr-FR' : 'en-GB', { hour: '2-digit', minute: '2-digit' })
  if (diff === 0) return `${lang === 'fr' ? 'Aujourd’hui' : 'Today'} · ${time}`
  if (diff === 1) return `${lang === 'fr' ? 'Hier' : 'Yesterday'} · ${time}`
  return d.toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short' }) + ` · ${time}`
}

export const shortDate = (ts: number, lang: Lang) =>
  new Date(ts).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short' })

/** Classe de couleur d'un placement : or pour le top 1, vert pour le top 4, gris sinon. */
export const placementTone = (p: number) => (p === 1 ? 'gold' : p <= 4 ? 'good' : 'neutral')

export function stats(games: GameSummary[]) {
  if (!games.length) return null
  const p = games.map((g) => g.placement)
  return {
    n: p.length,
    avg: p.reduce((a, b) => a + b, 0) / p.length,
    top4: p.filter((x) => x <= 4).length / p.length,
    wins: p.filter((x) => x === 1).length
  }
}

// ----------------------------------------------------------------------------- rangs

const DIVS = ['IV', 'III', 'II', 'I']
const APEX = ['MASTER', 'GRANDMASTER', 'CHALLENGER']

/** Position sur l'échelle des rangs, en divisions (Iron IV = 0). */
export function rankIndex(tier: string, division = ''): number {
  const t = RANKS.indexOf(tier as (typeof RANKS)[number])
  if (t < 0) return -1
  if (APEX.includes(tier)) return RANKS.indexOf('MASTER') * 4 + (t - RANKS.indexOf('MASTER'))
  return t * 4 + Math.max(DIVS.indexOf(division), 0)
}

export function rankLabel(text: string | null | undefined, lang: Lang): string | null {
  const r = parseRank(text)
  if (!r) return null
  const tier = RANK_LABELS[lang][r.tier] ?? r.tier
  if (APEX.includes(r.tier)) return `${tier} · ${r.lp} LP`
  return `${tier} ${r.division} · ${r.lp} LP`
}

export const tierLabel = (tier: string, lang: Lang) => RANK_LABELS[lang][tier] ?? tier

export const RANK_COLORS: Record<string, string> = {
  IRON: '#8a8580',
  BRONZE: '#b87a4b',
  SILVER: '#a9b4c2',
  GOLD: '#e9b949',
  PLATINUM: '#3fc1b0',
  EMERALD: '#2fbf71',
  DIAMOND: '#6e8bff',
  MASTER: '#b36bff',
  GRANDMASTER: '#f2605c',
  CHALLENGER: '#f3cd72'
}
