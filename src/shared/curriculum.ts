import type { Lang } from './types'

export interface LessonModule {
  id: string
  order: number
  icon: string // nom d'icône lucide
  title: Record<Lang, string>
  pitch: Record<Lang, string> // une ligne : ce que tu sauras faire après
  concepts: string[] // pour le coach (en anglais, il répond dans la langue du joueur)
}

/** Le programme, dans l'ordre où un coach l'enseignerait pour viser Master. */
export const CURRICULUM: LessonModule[] = [
  {
    id: 'economy',
    order: 1,
    icon: 'Coins',
    title: { fr: 'Économie et intérêts', en: 'Economy & interest' },
    pitch: { fr: 'Gagner plus d’or que les autres sans perdre trop de PV.', en: 'Earn more gold than the lobby without bleeding HP.' },
    concepts: [
      'interest breakpoints (10/20/30/40/50 gold) and why to stop just above them',
      'win streak / loss streak gold and when a streak is worth chasing',
      'selling and buying to stay on breakpoints, pairs vs singles on the bench',
      'when spending below 50 is correct (tempo, saving HP, strong spike)'
    ]
  },
  {
    id: 'leveling',
    order: 2,
    icon: 'ArrowUpCircle',
    title: { fr: 'Les timings de niveau', en: 'Leveling timings' },
    pitch: { fr: 'Savoir quand monter de niveau selon ta compo et tes PV.', en: 'Know when to level based on your comp and HP.' },
    concepts: [
      'standard leveling lines (lvl 4 at 2-1, 5 at 2-5, 6 at 3-2, 7 at 4-1, 8 at 4-5 or 5-1) and why they exist',
      'fast 8 vs reroll lines: when to deviate',
      'odds per level and what they mean for the units you want',
      'using XP to save HP vs greeding econ'
    ]
  },
  {
    id: 'hp',
    order: 3,
    icon: 'Heart',
    title: { fr: 'Les PV sont une ressource', en: 'HP is a resource' },
    pitch: { fr: 'Dépenser tes PV intelligemment, et savoir quand arrêter de saigner.', en: 'Spend your HP wisely and know when to stop bleeding.' },
    concepts: [
      'HP thresholds by stage (how much you can afford to lose before stage 4)',
      'loss streaking on purpose vs accidental bleeding',
      'reading damage taken per stage and when to stabilize',
      'the cost of dropping below 40 HP before 4-1'
    ]
  },
  {
    id: 'rolldown',
    order: 4,
    icon: 'RefreshCw',
    title: { fr: 'Les rolldowns', en: 'Rolldowns' },
    pitch: { fr: 'Roll au bon moment, au bon niveau, et savoir quand t’arrêter.', en: 'Roll at the right time and level, and know when to stop.' },
    concepts: [
      'when to roll: key stages (3-2, 4-1, 4-2, 5-1) and HP-based triggers',
      'how much to roll and what to keep (pairs, upgrades, pivots)',
      'rolling at the right level for the target units (odds)',
      'avoiding "slow bleed" rolling: small rolls every round that kill econ'
    ]
  },
  {
    id: 'items',
    order: 5,
    icon: 'Swords',
    title: { fr: 'Les objets', en: 'Itemization' },
    pitch: { fr: 'Slam tôt ou attendre ? Construire les bons objets pour ton carry.', en: 'Slam early or hold? Build the right items for your carry.' },
    concepts: [
      'slamming strong items early for tempo vs holding components',
      'never leaving components unused on the bench in stage 4+',
      'best-in-slot items vs good-enough items, item holders',
      'utility: anti-heal, armor/MR shred, and when they matter'
    ]
  },
  {
    id: 'comps',
    order: 6,
    icon: 'LayoutGrid',
    title: { fr: 'Maîtriser 2-3 compos du patch', en: 'Master 2-3 comps of the patch' },
    pitch: { fr: 'Avoir un plan clair en début de partie, adapté au patch.', en: 'Start every game with a clear, patch-appropriate plan.' },
    concepts: [
      'why a small comp pool beats forcing one comp or playing everything',
      'early boards that transition into the comp, key units and items',
      'the conditions that make a comp good in a given game (items, contested, augments)',
      'using the comps that worked in the player\'s own games as anchors'
    ]
  },
  {
    id: 'flex',
    order: 7,
    icon: 'Shuffle',
    title: { fr: 'Lire le lobby et pivoter', en: 'Reading the lobby & pivoting' },
    pitch: { fr: 'Repérer ce que jouent les autres et changer de plan à temps.', en: 'Spot what others play and change plans in time.' },
    concepts: [
      'scouting: when and what to look at (contested units, HP, levels)',
      'contested comps and how to pivot without losing tempo',
      'playing around strong players and lobby HP',
      'flexible openers'
    ]
  },
  {
    id: 'positioning',
    order: 8,
    icon: 'Grid3x3',
    title: { fr: 'Le positionnement', en: 'Positioning' },
    pitch: { fr: 'Placer tes unités pour gagner les combats serrés.', en: 'Place units to win close fights.' },
    concepts: [
      'frontline vs backline, protecting the carry',
      'adapting to assassins, AoE and hooks',
      'corner vs spread positioning',
      'positioning against the opponents you will most likely face'
    ]
  },
  {
    id: 'lategame',
    order: 9,
    icon: 'Crown',
    title: { fr: 'Le late game', en: 'Late game' },
    pitch: { fr: 'Transformer un top 4 en top 1 et ne pas lâcher de places à la fin.', en: 'Turn top 4s into wins and stop losing placements late.' },
    concepts: [
      'level 9 vs rolling for upgrades at 8',
      'capping the board: legendaries, 3-stars, final items',
      'gold left at elimination = wasted resources',
      'playing for top 4 vs going for first'
    ]
  },
  {
    id: 'mental',
    order: 10,
    icon: 'Brain',
    title: { fr: 'Mental et routine', en: 'Mental & routine' },
    pitch: { fr: 'Garder la tête froide et progresser même dans les mauvaises séries.', en: 'Stay calm and keep improving through bad streaks.' },
    concepts: [
      'tilt signs and when to stop a session',
      'judging decisions, not results',
      'a short pre-game and post-game routine',
      'volume vs focused practice'
    ]
  }
]

export const lessonById = (id: string | null | undefined): LessonModule | undefined =>
  CURRICULUM.find((m) => m.id === id)

export const RANKS = [
  'IRON',
  'BRONZE',
  'SILVER',
  'GOLD',
  'PLATINUM',
  'EMERALD',
  'DIAMOND',
  'MASTER',
  'GRANDMASTER',
  'CHALLENGER'
] as const

export const RANK_LABELS: Record<Lang, Record<string, string>> = {
  fr: {
    IRON: 'Fer',
    BRONZE: 'Bronze',
    SILVER: 'Argent',
    GOLD: 'Or',
    PLATINUM: 'Platine',
    EMERALD: 'Émeraude',
    DIAMOND: 'Diamant',
    MASTER: 'Maître',
    GRANDMASTER: 'Grand Maître',
    CHALLENGER: 'Challenger'
  },
  en: {
    IRON: 'Iron',
    BRONZE: 'Bronze',
    SILVER: 'Silver',
    GOLD: 'Gold',
    PLATINUM: 'Platinum',
    EMERALD: 'Emerald',
    DIAMOND: 'Diamond',
    MASTER: 'Master',
    GRANDMASTER: 'Grandmaster',
    CHALLENGER: 'Challenger'
  }
}

/** "GOLD IV 91 LP" -> { tier: 'GOLD', division: 'IV', lp: 91 } */
export function parseRank(text: string | null | undefined): { tier: string; division: string; lp: number } | null {
  if (!text) return null
  const m = text.toUpperCase().match(/^([A-Z]+)\s*(I{1,3}|IV)?\s*(\d+)?\s*LP?/)
  if (!m) return null
  return { tier: m[1], division: m[2] ?? '', lp: m[3] ? Number(m[3]) : 0 }
}

/**
 * Les points de la section « checklist » d'un cours généré (titre qui contient « checklist »),
 * sans la mise en forme Markdown. Vide si le cours n'en a pas.
 */
export function lessonChecklist(content: string | null | undefined): string[] {
  const lines = (content ?? '').split(/\r?\n/)
  const start = lines.findIndex((l) => /^#{1,6}\s.*checklist/i.test(l))
  if (start < 0) return []
  const out: string[] = []
  for (const l of lines.slice(start + 1)) {
    if (/^#{1,6}\s/.test(l)) break
    const m = l.match(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.+)$/)
    if (m) out.push(m[1].replace(/\*\*|__|`/g, '').replace(/\[\[ROUND ([^\]]+)\]\]/g, '$1').trim())
  }
  return out.filter(Boolean)
}
