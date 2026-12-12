/**
 * Récupère les parties sur MetaTFT et les transforme en données exploitables.
 *
 * Sources (JSON publics chargés par le site metatft.com) :
 *  - api.metatft.com/public/profile/lookup_by_riotid/...  profil + liste des parties
 *  - matches3.metatft.com/<MATCH_ID>.json                fin de partie des 8 joueurs (API Riot)
 *  - matches3.metatft.com/<uuid>.json                    timeline round par round (app MetaTFT / Overwolf)
 *  - data.metatft.com/lookups/<SET>_latest_<locale>.json noms, coûts, traits, objets du set
 */
import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'fs'
import { join } from 'path'
import { stageCode } from '@shared/metrics'
import type {
  GameMetrics,
  GameRecord,
  ItemRef,
  Lang,
  LobbyEntry,
  RankSnapshot,
  RiotAccount,
  RoundSnap,
  ShopSlot,
  UnitSnap
} from '@shared/types'

const HEADERS = {
  'User-Agent': 'TFT-Coach (open source; https://github.com/sawmodz/tft-coach)',
  Accept: 'application/json',
  Origin: 'https://www.metatft.com',
  Referer: 'https://www.metatft.com/'
}
const MAX_TIMELINE_GAP_MS = 20 * 60 * 1000
export const SUPPORTED_QUEUES: Record<number, string> = { 1100: 'ranked', 1090: 'normal' }

export class MetaTFTError extends Error {}

// ----------------------------------------------------------------------------- réseau

async function getJson<T = any>(url: string, timeoutMs = 30000, method: 'GET' | 'POST' = 'GET'): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { method, headers: HEADERS, signal: ctrl.signal })
    if (res.status === 404) throw new MetaTFTError(`404 ${url}`)
    if (!res.ok) throw new MetaTFTError(`MetaTFT ${res.status} ${url}`)
    return (await res.json()) as T
  } catch (e) {
    if (e instanceof MetaTFTError) throw e
    throw new MetaTFTError(`MetaTFT injoignable (${(e as Error).message})`)
  } finally {
    clearTimeout(timer)
  }
}

export function parseRiotId(input: string): { name: string; tag: string } | null {
  const m = input.trim().match(/^(.+?)\s*#\s*([A-Za-z0-9]{2,6})$/)
  return m ? { name: m[1].trim(), tag: m[2] } : null
}

/** https://www.metatft.com/player/euw1/Pseudo-TAG?match=EUW1_123 */
export function parseMatchLink(link: string): { account: RiotAccount; matchId: string } | null {
  try {
    const url = new URL(link.trim().startsWith('http') ? link.trim() : `https://${link.trim()}`)
    if (!url.hostname.endsWith('metatft.com')) return null
    const parts = url.pathname.split('/').filter(Boolean)
    const i = parts.indexOf('player')
    const matchId = url.searchParams.get('match')
    if (i < 0 || parts.length < i + 3 || !matchId) return null
    const riot = decodeURIComponent(parts[i + 2])
    const cut = riot.lastIndexOf('-')
    if (cut < 0) return null
    return { account: { region: parts[i + 1].toLowerCase(), name: riot.slice(0, cut), tag: riot.slice(cut + 1) }, matchId }
  } catch {
    return null
  }
}

export async function fetchProfile(acc: RiotAccount): Promise<any> {
  const url =
    `https://api.metatft.com/public/profile/lookup_by_riotid/${acc.region}/` +
    `${encodeURIComponent(acc.name)}/${encodeURIComponent(acc.tag)}?source=full_profile`
  return getJson(url)
}

/**
 * Demande à MetaTFT de relire le profil chez Riot (le bouton « Rafraîchir » du site).
 * Sans ça, le champ `ranked` (rang du set en cours) peut manquer ou dater.
 * Au mieux : si ça échoue ou traîne, on lit le profil tel qu'il est.
 */
export async function refreshProfile(acc: RiotAccount, maxWaitMs = 15000): Promise<boolean> {
  const base =
    `https://api.metatft.com/public/profile/refresh_by_riotid/${acc.region}/` +
    `${encodeURIComponent(acc.name)}/${encodeURIComponent(acc.tag)}`
  const deadline = Date.now() + maxWaitMs
  try {
    let r: any = await getJson(`${base}?tier=1`, maxWaitMs, 'POST')
    for (let wait = 1000; r?.status !== 'completed'; wait *= 2) {
      if (r?.status === 'error' || Date.now() + wait > deadline) return false
      await new Promise((ok) => setTimeout(ok, wait))
      r = await getJson(base, Math.max(deadline - Date.now(), 1000))
    }
    return true
  } catch {
    return false
  }
}

/** Les dates de MetaTFT sont en UTC, parfois sans le « Z ». */
function parseUtc(s: unknown): number {
  if (typeof s !== 'string' || !s) return NaN
  return Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(s) ? s : `${s}Z`)
}

/** Évolution du rang classé sur le set, d'après MetaTFT (une entrée par rafraîchissement). */
export function rankHistoryFromProfile(profile: any, set: string): RankSnapshot[] {
  return (profile?.ranked_rating_changes ?? [])
    .filter((c: any) => c?.queue_id === 1100 && c.tft_set_name === set && c.rating_text)
    .map((c: any) => ({ at: parseUtc(c.created_timestamp), set, text: c.rating_text, numeric: c.rating_numeric ?? null }))
    .filter((c: RankSnapshot) => Number.isFinite(c.at))
    .sort((a: RankSnapshot, b: RankSnapshot) => a.at - b.at)
}

/**
 * Rang classé actuel sur le set en cours.
 * `ranked` = le rang actuel ; `rating_history` ne garde que les sets terminés (dernier recours).
 */
export function rankFromProfile(profile: any, set: string): RankSnapshot | null {
  const found: RankSnapshot[] = rankHistoryFromProfile(profile, set)
  const cur = profile?.ranked
  if (cur?.rating_text) {
    found.push({ at: parseUtc(cur.timestamp) || Date.now(), set, text: cur.rating_text, numeric: cur.rating_numeric ?? null })
  }
  if (found.length) return found.reduce((a, b) => (b.at >= a.at ? b : a))
  const old = profile?.rating_history?.[set]?.['1100']
  if (!old?.rating_text) return null
  return { at: parseUtc(old.timestamp) || Date.now(), set, text: old.rating_text, numeric: old.rating_numeric ?? null }
}

// ----------------------------------------------------------------------------- données du set

function cacheDir(): string {
  const dir = join(app.getPath('userData'), 'cache')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

const lookupMemo = new Map<string, any>()

export async function loadLookup(set: string, lang: Lang): Promise<any> {
  const locale = lang === 'fr' ? 'fr_fr' : 'en_us'
  const key = `${set}_${locale}`
  if (lookupMemo.has(key)) return lookupMemo.get(key)
  const file = join(cacheDir(), `${key}.json`)
  let data: any = null
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < 24 * 3600 * 1000) {
    data = JSON.parse(readFileSync(file, 'utf-8'))
  } else {
    try {
      data = await getJson(`https://data.metatft.com/lookups/${set}_latest_${locale}.json`, 60000)
      writeFileSync(file, JSON.stringify(data))
    } catch {
      data = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : {}
    }
  }
  lookupMemo.set(key, data)
  return data
}

const pretty = (api: string): string =>
  (api || '?')
    .replace(/^(DA_|TFT\d*_)/, '')
    .replace(/^(Component_|Consumable_)/, '')
    .replace(/\d+/g, '')
    .replace(/_/g, ' ')
    .trim() || api

function fmtNum(v: unknown): string {
  if (typeof v !== 'number') return String(v)
  return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100)
}

export function cleanDesc(text: string | null | undefined, curve: Record<string, any> | null | undefined): string {
  if (!text) return ''
  const c = curve ?? {}
  let out = text.replace(/<TFTCurveTable\s+([^>]*?)\/?>/g, (_m, attrStr: string) => {
    const attrs: Record<string, string> = {}
    for (const [, k, v] of attrStr.matchAll(/(\w+)="([^"]*)"/g)) attrs[k] = v
    const vals = c[attrs.row ?? '']
    if (!Array.isArray(vals) || !vals.length) return '?'
    let value: unknown = undefined
    if (attrs.column !== undefined) {
      const hit = vals.find((p: any) => Array.isArray(p) && String(p[0]) === attrs.column)
      if (hit) value = hit[1]
    }
    if (value === undefined) value = Array.isArray(vals[0]) ? vals[0][1] : vals[0]
    if (attrs.format === 'percent' && typeof value === 'number') return `${fmtNum(Math.round(value * 1000) / 10)}%`
    return fmtNum(value)
  })
  out = out
    .replace(/<br\s*\/?>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/[  ]/g, ' ')
  return out.replace(/\s+/g, ' ').trim()
}

export class Names {
  units = new Map<string, any>()
  items = new Map<string, any>()
  traits = new Map<string, any>()
  augments = new Map<string, any>()
  misc = new Map<string, any>()
  nameCount = new Map<string, number>()

  constructor(public data: any) {
    for (const u of data?.units ?? []) {
      for (const k of [u.apiName, u.characterName, ...(u.assetNames ?? [])]) if (k && !this.units.has(k)) this.units.set(k, u)
      if (u.traits?.length) this.nameCount.set(u.name, (this.nameCount.get(u.name) ?? 0) + 1)
    }
    for (const [asset, api] of Object.entries<string>(data?.unitAssetNames ?? {})) {
      if (this.units.has(api) && !this.units.has(asset)) this.units.set(asset, this.units.get(api))
    }
    for (const i of [...(data?.items ?? []), ...(data?.armory_items ?? [])]) if (i.apiName) this.items.set(i.apiName, i)
    for (const t of data?.traits ?? []) if (t.apiName) this.traits.set(t.apiName, t)
    for (const a of data?.augments ?? []) if (a.apiName) this.augments.set(a.apiName, a)
    for (const x of [...(data?.charms ?? []), ...(data?.encounters ?? [])]) if (x.apiName) this.misc.set(x.apiName, x)
  }

  unit(key: string): string {
    const u = this.units.get(key)
    if (!u) return pretty(key)
    let name: string = u.name || pretty(key)
    if ((this.nameCount.get(name) ?? 0) > 1) {
      let form = ''
      if (key !== u.apiName && key !== u.characterName) {
        const base = pretty(u.apiName ?? '').replace(/\s/g, '')
        form = pretty(key).replace(/\s/g, '').replace(base, '')
      }
      if (!form && u.traits?.length) form = u.traits[0]
      if (form) name = `${name} (${form})`
    }
    return name
  }
  cost(key: string): number | null {
    return this.units.get(key)?.cost ?? null
  }
  item(key: string): string {
    return this.items.get(key)?.name || pretty(key)
  }
  trait(key: string): string {
    return this.traits.get(key)?.name || pretty(key)
  }
  any(key: string): string {
    for (const t of [this.items, this.augments, this.misc, this.traits]) {
      const v = t.get(key)
      if (v?.name) return String(v.name).replace(/<[^>]+>/g, '').trim()
    }
    return this.units.has(key) ? this.unit(key) : pretty(key)
  }
  labelize(obj: unknown): unknown {
    if (typeof obj === 'string') return /^(DA_|TFT\d*_)/.test(obj) ? this.any(obj) : obj
    if (Array.isArray(obj)) return obj.map((x) => this.labelize(x))
    if (obj && typeof obj === 'object') return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, this.labelize(v)]))
    return obj
  }
}

// ----------------------------------------------------------------------------- rounds

const toNum = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

function unitSnap(n: Names, id: string, stars: unknown, items: unknown[] | undefined, loc?: string): UnitSnap {
  const its: ItemRef[] = (items ?? [])
    .filter((i): i is string => typeof i === 'string' && i.length > 0)
    .map((i) => ({ id: i, name: n.item(i) }))
  return { id, name: n.unit(id), cost: n.cost(id), stars: toNum(stars), items: its, ...(loc ? { loc } : {}) }
}

function piecesToUnits(n: Names, pieces: Record<string, any> | undefined): UnitSnap[] {
  return Object.values(pieces ?? {}).map((p: any) =>
    unitSnap(n, p.name ?? '?', p.level, p.items?.length ? p.items : [p.item_1, p.item_2, p.item_3])
  )
}

export function buildRounds(n: Names, stageData: any[], me: string): RoundSnap[] {
  const rounds: RoundSnap[] = []
  let prevCulm: number | null = null
  for (const r of stageData) {
    const mi = r.match_info ?? {}
    const rt = mi.round_type ?? {}
    const meState = r.me ?? {}
    const xp = meState.xp ?? {}
    const culm = toNum(r.metrics?.culm_rerolls)
    let rolls: number | null = null
    if (culm !== null) rolls = prevCulm !== null ? Math.max(culm - prevCulm, 0) : culm
    else if (typeof r.rerolls === 'number') rolls = Math.max(r.rerolls - 1, 0)
    if (culm !== null) prevCulm = culm

    const mb = r.matchup_boards ?? {}
    let board = (mb.player_board ?? []).map((u: any) => unitSnap(n, u.unit ?? '?', u.tier, u.items, u.loc))
    if (!board.length) board = piecesToUnits(n, r.board?.board_pieces)
    const opponentBoard = (mb.opponent_board ?? []).map((u: any) => unitSnap(n, u.unit ?? '?', u.tier, u.items, u.loc))

    const benchItems = (r.item_bench ?? [])
      .filter((e: any) => e.summoner === me)
      .flatMap((e: any) => e.bench_items ?? [])
      .map((i: any) => ({ id: i.name, name: n.item(i.name), count: i.count ?? 1 }))

    const shops: ShopSlot[][] = (r.shops ?? [])
      .map((s: any) =>
        Object.values(s.shop_pieces ?? {})
          .filter((x: any) => x?.name)
          .map((x: any) => ({ id: x.name, name: n.unit(x.name), cost: n.cost(x.name), bought: !!x.bought }))
      )
      .filter((s: ShopSlot[]) => s.length)

    const damage = (r.damage_tracker ?? [])
      .filter((t: any) => t.team === 0)
      .flatMap((t: any) => t.units ?? [])
      .map((u: any) => ({ name: n.unit(u.name ?? '?'), dmg: u.total_dmg ?? 0 }))
      .sort((a: any, b: any) => b.dmg - a.dmg)

    const lobby: LobbyEntry[] = Object.entries<any>(r.roster?.player_status ?? {})
      .map(([name, st]) => ({ name, hp: toNum(st.health), level: toNum(st.xp), me: name === me }))
      .sort((a, b) => (b.hp ?? -99) - (a.hp ?? -99))

    const extras: Record<string, unknown> = {}
    for (const k of ['augments', 'augment_choices', 'item_select', 'encounters', 'charms', 'activeCharms', 'exalted', 'tft15_powerup_armory']) {
      const v = r[k]
      if (v && (Array.isArray(v) ? v.length : Object.keys(v).length)) extras[k] = n.labelize(v)
    }

    rounds.push({
      stage: rt.stage ?? '?',
      name: rt.name ?? '',
      type: rt.type ?? '',
      opponent: mi.opponent?.name,
      outcome: mi.round_outcome?.[me]?.outcome,
      hpStart: toNum(r.round_start_health?.player_status?.[me]?.health),
      hpEnd: toNum(meState.health),
      gold: toNum(meState.gold),
      level: toNum(xp.level),
      xp: xp.xp_max ? `${xp.current_xp}/${xp.xp_max}` : null,
      rolls,
      board,
      bench: piecesToUnits(n, r.bench?.bench_pieces),
      opponentBoard,
      benchItems,
      shops,
      winChance: toNum(r.winrate_info?.model_data?.prediction),
      damage,
      lobby,
      ...(Object.keys(extras).length ? { extras } : {})
    })
  }
  return rounds
}

const KEY_STAGES = ['2-1', '2-5', '3-1', '3-2', '3-5', '4-1', '4-2', '4-5', '5-1', '5-5', '6-1']

export function computeMetrics(rounds: RoundSnap[], matchMetrics: any): GameMetrics {
  const levelAt: Record<string, number | null> = {}
  const goldAt: Record<string, number | null> = {}
  const hpAt: Record<string, number | null> = {}
  const benchComponentsAt: Record<string, number | null> = {}
  const rollsByStage: Record<string, number> = {}
  for (const r of rounds) {
    if (KEY_STAGES.includes(r.stage) || stageCode(r.stage) !== null) {
      levelAt[r.stage] = r.level
      goldAt[r.stage] = r.gold
      hpAt[r.stage] = r.hpStart ?? r.hpEnd
      benchComponentsAt[r.stage] = r.benchItems.filter((i) => /Component_/.test(i.id)).reduce((s, i) => s + i.count, 0)
    }
    const st = r.stage.split('-')[0]
    rollsByStage[st] = (rollsByStage[st] ?? 0) + (r.rolls ?? 0)
  }
  const rollsByLevel: Record<string, number> = {}
  for (const x of matchMetrics?.rerolls ?? []) if (x.rolls >= 0) rollsByLevel[String(x.level)] = x.rolls
  const total = Object.values(rollsByLevel).reduce((a, b) => a + b, 0)

  let win = 0, loss = 0, bestWin = 0, bestLoss = 0
  for (const r of rounds) {
    if (r.type !== 'PVP' || !r.outcome) continue
    if (r.outcome === 'victory') { win++; loss = 0 } else if (r.outcome === 'defeat') { loss++; win = 0 } else { win = 0; loss = 0 }
    bestWin = Math.max(bestWin, win)
    bestLoss = Math.max(bestLoss, loss)
  }
  return {
    levelAt,
    goldAt,
    hpAt,
    rollsByStage,
    rollsByLevel,
    totalRolls: Object.keys(rollsByLevel).length ? total : null,
    benchComponentsAt,
    threeItemCarryStage: matchMetrics?.first_3_item_carry?.stage ?? null,
    longestWinStreak: bestWin,
    longestLossStreak: bestLoss
  }
}

// ----------------------------------------------------------------------------- rapport texte

const OUTCOME: Record<Lang, Record<string, string>> = {
  fr: { victory: 'Victoire', defeat: 'Défaite', draw: 'Égalité' },
  en: { victory: 'Win', defeat: 'Loss', draw: 'Draw' }
}

export function unitText(u: UnitSnap): string {
  let s = `${u.name}${u.stars ? `★${u.stars}` : ''}`
  if (u.cost) s += ` (${u.cost}g)`
  if (u.items.length) s += ` [${u.items.map((i) => i.name).join(', ')}]`
  if (u.loc) s += ` @${u.loc}`
  return s
}

function roundText(r: RoundSnap, lang: Lang): string {
  let head = `### ${r.stage} — ${r.name} (${r.type})`
  if (r.opponent) head += ` vs ${r.opponent}`
  if (r.outcome) head += ` → ${OUTCOME[lang][r.outcome] ?? r.outcome}`
  const lines = [head]
  const eco: string[] = []
  eco.push(r.hpStart !== null && r.hpEnd !== null ? `HP ${r.hpStart}→${r.hpEnd}` : `HP ${r.hpEnd ?? r.hpStart}`)
  if (r.gold !== null) eco.push(`gold ${r.gold}`)
  eco.push(`level ${r.level}${r.xp ? ` (${r.xp} XP)` : ''}`)
  if (r.rolls !== null) eco.push(`rolls this round: ${r.rolls}`)
  lines.push('- ' + eco.join(' · '))
  lines.push('- Board: ' + (r.board.map(unitText).join(', ') || 'empty'))
  if (r.bench.length) lines.push('- Bench: ' + r.bench.map(unitText).join(', '))
  if (r.benchItems.length) lines.push('- Items held: ' + r.benchItems.map((i) => `${i.name}×${i.count}`).join(', '))
  if (r.opponentBoard.length) lines.push('- Opponent board: ' + r.opponentBoard.map(unitText).join(', '))
  if (r.winChance !== null) lines.push(`- MetaTFT win chance before the fight: ${Math.round(r.winChance * 100)}%`)
  if (r.damage.length) lines.push('- Damage dealt: ' + r.damage.map((d) => `${d.name} ${d.dmg}`).join(', '))
  if (r.shops.length) {
    lines.push(`- Shops seen (${r.shops.length}):`)
    r.shops.forEach((s, i) =>
      lines.push(`    ${i + 1}. ` + s.map((x) => `${x.name}${x.cost ? `(${x.cost})` : ''}${x.bought ? ' ✔bought' : ''}`).join(' | '))
    )
  }
  if (r.lobby.length) lines.push('- Lobby: ' + r.lobby.map((p) => `${p.name}${p.me ? ' (ME)' : ''} ${p.hp}HP/lvl${p.level}`).join(' · '))
  if (r.extras) lines.push('- Choices / bonuses: ' + JSON.stringify(r.extras))
  return lines.join('\n')
}

function setReference(n: Names, traitKeys: Set<string>, itemKeys: Set<string>): string[] {
  const out: string[] = []
  const byCost = new Map<number, Set<string>>()
  for (const u of n.data?.units ?? []) {
    if (!u.traits?.length || !u.cost) continue
    if (!byCost.has(u.cost)) byCost.set(u.cost, new Set())
    byCost.get(u.cost)!.add(`${n.unit(u.apiName)} (${u.traits.join(', ')})`)
  }
  if (byCost.size) {
    out.push('Champions by cost:')
    for (const c of [...byCost.keys()].sort((a, b) => a - b)) out.push(`- ${c}g: ${[...byCost.get(c)!].sort().join(' ; ')}`)
  }
  const traits = [...traitKeys].sort().map((k) => n.traits.get(k)).filter(Boolean)
  if (traits.length) {
    out.push('', 'Traits seen in this game:')
    for (const t of traits) {
      const steps = (t.effects ?? []).map((e: any) => e.minUnits).filter(Boolean)
      const effects = (t.effects ?? [])
        .map((e: any) => cleanDesc(e.desc, t.curveValues))
        .filter(Boolean)
        .join(' | ')
      out.push(`- ${t.name} (${steps.join('/') || '—'}): ${cleanDesc(t.desc, t.curveValues).slice(0, 500)}${effects ? ` Effects: ${effects.slice(0, 500)}` : ''}`)
    }
  }
  const items = [...itemKeys].filter((k) => !k.includes('Component')).sort().map((k) => n.items.get(k)).filter(Boolean)
  if (items.length) {
    out.push('', 'Items used in this game:')
    for (const i of items) out.push(`- ${i.name}: ${cleanDesc(i.desc, i.curveValues).slice(0, 300)}`)
  }
  return out
}

function metricsText(n: Names, mm: any): string[] {
  const out: string[] = []
  const rr = (mm?.rerolls ?? []).filter((r: any) => r.rolls >= 0)
  if (rr.length) {
    const total = rr.reduce((s: number, r: any) => s + r.rolls, 0)
    out.push(`Paid rolls by level: ${rr.map((r: any) => `lvl ${r.level}: ${r.rolls}`).join(' · ')} (total ${total})`)
  }
  const fus = mm?.first_unit_star ?? {}
  const parts = Object.entries<any>(fus).map(
    ([k, st]) => `${n.unit(k)}: ` + Object.entries<any>(st).filter(([, v]) => v).map(([s, v]) => `${s.split('_')[1]}★ at ${v}`).join(', ')
  )
  if (parts.length) out.push(`First time each unit reached each star level: ${parts.join(' ; ')}`)
  const c = mm?.first_3_item_carry
  out.push(`First 3-item carry: ${c ? `${n.unit(c.unit)} at ${c.stage}` : 'never'}`)
  const t = mm?.first_3_item_tank
  out.push(`First 3-item tank: ${t ? `${n.unit(t.unit)} at ${t.stage}` : 'never'}`)
  for (const [k, label] of [
    ['first_shred_item', 'First MR shred item'],
    ['first_sunder_item', 'First armor shred item'],
    ['first_antiheal_item', 'First anti-heal item']
  ]) {
    const v = mm?.[k]
    out.push(`${label}: ${v ? `${n.item(v.item)} on ${n.unit(v.unit)} at ${v.stage}` : 'never'}`)
  }
  return out
}

// ----------------------------------------------------------------------------- assemblage d'une partie

interface ProfileCache {
  profile: any
}

/** Télécharge une partie et construit tout ce dont l'app et le coach ont besoin. */
export async function buildGameRecord(
  matchId: string,
  acc: RiotAccount,
  lang: Lang,
  cache?: ProfileCache
): Promise<GameRecord> {
  const match = await getJson(`https://matches3.metatft.com/${encodeURIComponent(matchId)}.json`)
  const info = match?.info ?? {}
  const set: string = info.tft_set_core_name ?? 'TFTSet19'
  const parts: any[] = info.participants ?? []
  const me = parts.find(
    (p) =>
      (p.riotIdGameName ?? '').toLowerCase() === acc.name.toLowerCase() &&
      (p.riotIdTagline ?? '').toLowerCase() === acc.tag.toLowerCase()
  )
  if (!me) throw new MetaTFTError(`${acc.name}#${acc.tag} absent de ${matchId}`)

  const profile = cache?.profile ?? (await fetchProfile(acc).catch(() => null))
  let timeline: any = null
  let stageData: any[] = []
  const end: number | undefined = info.game_datetime
  const candidates = (profile?.app_matches ?? []).filter((m: any) => m.match_data_url && m.created_timestamp)
  if (end && candidates.length) {
    const best = candidates.reduce((a: any, b: any) =>
      Math.abs(a.created_timestamp - end) <= Math.abs(b.created_timestamp - end) ? a : b
    )
    if (Math.abs(best.created_timestamp - end) <= MAX_TIMELINE_GAP_MS) {
      try {
        timeline = await getJson(best.match_data_url, 60000)
        stageData = JSON.parse(timeline.stage_data || '[]')
      } catch {
        timeline = null
        stageData = []
      }
    }
  }

  const n = new Names(await loadLookup(set, lang))
  const meName: string = timeline?.summoner_name ?? me.riotIdGameName
  const rounds = timeline ? buildRounds(n, stageData, meName) : []
  const metrics = timeline ? computeMetrics(rounds, timeline.match_metrics) : null
  const meta = match?._metatft ?? {}
  const profMatch = (profile?.matches ?? []).find((m: any) => m.riot_match_id === matchId) ?? {}
  const rank = rankFromProfile(profile, set)

  const finalBoard = (me.units ?? []).map((u: any) => unitSnap(n, u.character_id, u.tier, u.itemNames))
  const carries = [...finalBoard]
    .sort((a, b) => b.items.length * 10 + (b.stars ?? 0) * 3 + (b.cost ?? 0) - (a.items.length * 10 + (a.stars ?? 0) * 3 + (a.cost ?? 0)))
    .slice(0, 3)
  const activeTraits = (me.traits ?? [])
    .filter((t: any) => (t.style ?? 0) > 0 && t.tier_current > 0)
    .sort((a: any, b: any) => (b.style ?? 0) - (a.style ?? 0) || b.num_units - a.num_units)
  const cluster = timeline?.comp_cluster?.comp_name_parts as any[] | undefined
  const comp = cluster?.length
    ? cluster.map((p) => n.any(p.name)).join(' + ')
    : activeTraits.slice(0, 2).map((t: any) => n.trait(t.name)).join(' + ') || carries.map((c) => c.name).join(' + ')

  const lobby = [...parts]
    .sort((a, b) => a.placement - b.placement)
    .map((p) => ({ name: p.riotIdGameName, placement: p.placement, level: p.level, me: p === me }))

  // ---- rapport complet pour le coach
  const L: string[] = [
    `# Game ${matchId} — ${set} (patch ${meta.patch ?? '?'}), queue ${info.queue_id} (${SUPPORTED_QUEUES[info.queue_id] ?? 'other'})`,
    `Player: ${me.riotIdGameName}#${me.riotIdTagline}`,
    `Final placement: ${me.placement}/8 — level ${me.level} — gold left ${me.gold_left} — ${Math.round((info.game_length ?? 0) / 60)} min`
  ]
  if (rank) L.push(`Player rank this set: ${rank.text}`)
  if (profMatch.avg_rating) L.push(`Lobby average rank: ${profMatch.avg_rating}`)
  if (comp) L.push(`Comp: ${comp}`)
  L.push('', '## End of game, whole lobby (by placement)')
  for (const p of [...parts].sort((a, b) => a.placement - b.placement)) {
    const units = (p.units ?? []).map((u: any) => unitText(unitSnap(n, u.character_id, u.tier, u.itemNames))).join(', ')
    const traits = (p.traits ?? [])
      .filter((t: any) => (t.style ?? 0) > 0 || (t.tier_current ?? 0) > 0)
      .sort((a: any, b: any) => b.num_units - a.num_units)
      .map((t: any) => `${n.trait(t.name)} ${t.num_units}`)
      .join(', ')
    L.push(`${p.placement}. ${p.riotIdGameName}${p === me ? ' (ME)' : ''} — level ${p.level}, gold left ${p.gold_left}`)
    L.push(`   Units: ${units}`)
    L.push(`   Active traits: ${traits || '—'}`)
  }
  if (timeline) {
    L.push('', '## MetaTFT game stats', ...metricsText(n, timeline.match_metrics).map((x) => `- ${x}`))
    L.push(
      '',
      '## Round by round',
      'Legend: "HP a→b" = HP at start → end of round; gold and level are snapshots taken during the round; ★ = star level; (xg) = cost; [..] = items; @A4 = hex (row A = front, D = back, columns 1-7); rolls = paid shop refreshes during the round; shops = every shop seen (✔ = unit bought).'
    )
    for (const r of rounds) L.push('', roundText(r, lang))
  } else {
    L.push('', '## Round by round', 'Not available: the MetaTFT app was not running during this game. End-of-game data only.')
  }
  const traitKeys = new Set<string>((me.traits ?? []).map((t: any) => t.name))
  const itemKeys = new Set<string>((me.units ?? []).flatMap((u: any) => u.itemNames ?? []))
  for (const r of stageData) {
    for (const p of Object.values<any>(r.board?.board_pieces ?? {})) for (const t of p.traits ?? []) traitKeys.add(t)
    for (const u of r.matchup_boards?.player_board ?? []) for (const i of u.items ?? []) itemKeys.add(i)
  }
  const ref = setReference(n, traitKeys, itemKeys)
  if (ref.length) L.push('', `## Set reference (${set}, MetaTFT data)`, ...ref)

  // ---- résumé compact (pour le bilan et l'historique)
  const pick = (s: string) => rounds.find((r) => r.stage === s)
  const keyLine = ['2-1', '3-2', '4-1', '5-1']
    .map((s) => {
      const r = pick(s)
      return r ? `${s}: lvl${r.level} ${r.gold ?? '?'}g ${r.hpStart ?? r.hpEnd}HP` : null
    })
    .filter(Boolean)
    .join(' | ')
  const compact = [
    `${matchId} (${new Date(end ?? Date.now()).toISOString().slice(0, 10)}, ${SUPPORTED_QUEUES[info.queue_id] ?? info.queue_id}) — placement ${me.placement}/8, level ${me.level}, gold left ${me.gold_left}, comp: ${comp}`,
    `  Final board: ${finalBoard.map(unitText).join(', ')}`,
    metrics
      ? `  Key rounds: ${keyLine} | total rolls ${metrics.totalRolls ?? '?'} (by level ${JSON.stringify(metrics.rollsByLevel)}) | first 3-item carry ${metrics.threeItemCarryStage ?? 'never'} | longest win streak ${metrics.longestWinStreak}, loss streak ${metrics.longestLossStreak}`
      : '  (no round-by-round data)'
  ].join('\n')

  return {
    matchId,
    date: end ?? Date.now(),
    queue: info.queue_id,
    placement: me.placement,
    set,
    patch: meta.patch ?? '',
    level: me.level,
    goldLeft: me.gold_left ?? 0,
    comp,
    hasTimeline: !!timeline,
    carries,
    debriefed: false,
    report: L.join('\n'),
    compactSummary: compact,
    rounds,
    finalBoard,
    lobby,
    metrics
  }
}
