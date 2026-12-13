import type { Lang } from './types'

/**
 * Les lois du jeu : le « pourquoi » derrière toutes les règles (paliers d'intérêts, timings de niveau,
 * repères de PV…). Le coach rattache chaque note à une loi, l'app l'explique à côté.
 */
export type LawId = 'hp' | 'gold' | 'relative' | 'late' | 'odds'

export interface Law {
  id: LawId
  icon: string // nom d'icône lucide
  title: Record<Lang, string>
  /** l'idée en une phrase */
  idea: Record<Lang, string>
  /** l'explication, avec un exemple */
  body: Record<Lang, string>
  /** les règles qui en découlent */
  rules: Record<Lang, string[]>
  /** l'énoncé pour le coach */
  coach: string
}

export const LAWS: Law[] = [
  {
    id: 'hp',
    icon: 'Hourglass',
    title: { fr: 'Tes PV, c’est ton temps', en: 'HP is time' },
    idea: {
      fr: 'Tes PV ne te font pas gagner : ils t’achètent du temps pour construire ton board.',
      en: 'HP does not win games: it buys you time to build your board.'
    },
    body: {
      fr: 'Tant que tu as beaucoup de PV, tu peux te permettre d’attendre : garder ton or, enchaîner les défaites exprès, chercher tes unités. Quand tes PV baissent, il te reste moins de combats à perdre, donc moins de temps pour que ces économies servent. Le 1er n’a pas forcément le plus de PV : il les dépense pour s’enrichir, puis il dépense son or au bon moment et arrête de perdre.',
      en: 'While your HP is high you can afford to wait: save gold, lose on purpose, look for your units. As HP drops you have fewer fights left to lose, so less time for those savings to pay off. The winner does not always have the most HP: they spend HP to get rich, then spend their gold at the right moment and stop losing.'
    },
    rules: {
      fr: ['Les repères de PV par stage (50 et plus à 4-1, 35 et plus à 5-1)', 'Stabiliser dès que tu passes sous 50 PV au stage 4', 'Une série de défaites se décide tôt, pas au stage 4'],
      en: ['HP checkpoints by stage (50+ at 4-1, 35+ at 5-1)', 'Stabilize as soon as you drop below 50 HP in stage 4', 'A loss streak is planned early, not in stage 4']
    },
    coach:
      'HP is time: HP buys time to build a board. High HP lets the student invest (save gold, loss streak, wait for units); low HP means few fights left for an investment to pay off. Winners often have less HP but spend their gold at the right moment and then stop losing.'
  },
  {
    id: 'gold',
    icon: 'Coins',
    title: { fr: 'L’or ne vaut que ce qu’il achète', en: 'Gold is only worth what it buys' },
    idea: {
      fr: 'L’or dans ta poche ne se bat pas : il ne vaut que ce que tu en feras.',
      en: 'Gold in your pocket does not fight: it is only worth what you will do with it.'
    },
    body: {
      fr: 'Les intérêts sont un placement : tu gardes de l’or maintenant pour en avoir plus à dépenser plus tard. Ça ne marche que si ce « plus tard » arrive avant qu’il soit trop tard. Au-dessus de 50, l’or ne rapporte rien de plus : les intérêts plafonnent à +5 par round. Et l’or qu’il te reste quand tu es éliminé est perdu, comme si tu ne l’avais jamais gagné.',
      en: 'Interest is an investment: you keep gold now to have more to spend later. It only works if that "later" comes before it is too late. Above 50, gold earns nothing more: interest caps at +5 per round. And gold left when you are eliminated is lost, as if you had never earned it.'
    },
    rules: {
      fr: ['S’arrêter juste au-dessus des paliers de 10', 'Dépenser ce qui dépasse 50', 'Ne jamais être éliminé avec de l’or'],
      en: ['Stop just above the 10-gold breakpoints', 'Spend whatever is above 50', 'Never get eliminated with gold left']
    },
    coach:
      'Gold is only worth what it buys: interest is an investment that pays only if the gold gets spent later, while it still matters. Gold above 50 earns nothing more (interest caps at +5); gold left at elimination is wasted.'
  },
  {
    id: 'relative',
    icon: 'Scale',
    title: { fr: 'Seule ta force face au lobby compte', en: 'Only your strength against the lobby counts' },
    idea: {
      fr: 'Pas besoin d’un board parfait : il suffit qu’il soit plus fort que ceux que tu affrontes.',
      en: 'Your board does not need to be perfect, only stronger than the ones you face.'
    },
    body: {
      fr: 'Un board qui gagne au stage 2 peut perdre au stage 4 sans avoir changé : ce sont les autres qui ont progressé. Quand le lobby monte niveau 7, rester niveau 6, c’est jouer avec une unité de moins que tes adversaires. À l’inverse, si tout le lobby est faible, tu peux garder ton or un peu plus longtemps.',
      en: 'A board that wins in stage 2 can lose in stage 4 without changing: the others got stronger. When the lobby goes level 7, staying level 6 means playing with one unit fewer than your opponents. If the whole lobby is weak, you can keep your gold a little longer.'
    },
    rules: {
      fr: ['Les timings de niveau (6 à 3-2, 7 à 4-1, 8 vers 4-5)', 'Regarder le niveau et les PV des autres', 'Garder son or tant que tu gagnes, pas quand tu perds'],
      en: ['Level timings (6 at 3-2, 7 at 4-1, 8 around 4-5)', 'Check the other players’ levels and HP', 'Keep your gold while you win, not while you lose']
    },
    coach:
      'Only strength relative to the lobby matters: a board only needs to beat the boards it faces now. A board that wins in stage 2 loses in stage 4 if the lobby got stronger; being a level behind the lobby means one unit fewer.'
  },
  {
    id: 'late',
    icon: 'TrendingUp',
    title: { fr: 'Plus la partie avance, plus le présent compte', en: 'The later it gets, the more now matters' },
    idea: {
      fr: 'Une défaite coûte de plus en plus cher, et il reste de moins en moins de rounds pour que tes économies servent.',
      en: 'Losses cost more and more, and fewer rounds are left for your savings to pay off.'
    },
    body: {
      fr: 'Au stage 2, perdre coûte quelques PV, et il reste toute la partie pour profiter de ton or : c’est le moment d’investir. Au stage 4, une défaite coûte souvent 10 PV ou plus, et il ne reste que quelques combats : c’est le moment de dépenser pour être fort tout de suite. La même décision, garder 50 or par exemple, peut être excellente au stage 2 et grave au stage 4.',
      en: 'In stage 2 a loss costs a few HP and the whole game is left to use your gold: time to invest. In stage 4 a loss often costs 10 HP or more and only a few fights are left: time to spend and be strong now. The same decision, like holding 50 gold, can be excellent in stage 2 and a serious mistake in stage 4.'
    },
    rules: {
      fr: ['Faire ses intérêts en début de partie', 'Faire son gros roll à 4-1 ou 4-2', 'Aux stages 4 et 5, la force du board passe avant l’économie'],
      en: ['Build interest early', 'Do your big roll at 4-1 or 4-2', 'In stages 4 and 5, board strength comes before economy']
    },
    coach:
      'The later it gets, the more now matters: losses cost more HP every stage and fewer rounds remain for an investment to pay off. Early: invest. Stage 4+: spend for immediate strength. The same decision (holding 50 gold) can be right in stage 2 and a blunder in stage 4.'
  },
  {
    id: 'odds',
    icon: 'Dices',
    title: { fr: 'Tu choisis tes chances, pas tes tirages', en: 'You choose your odds, not your draws' },
    idea: {
      fr: 'Chaque boutique est un tirage au hasard, mais ton niveau, ton or et tes concurrents décident de tes chances.',
      en: 'Every shop is random, but your level, your gold and your competitors set your odds.'
    },
    body: {
      fr: 'Les champions viennent d’une réserve commune à tout le lobby : si deux autres joueurs prennent les mêmes que toi, il en reste moins pour toi. Ton niveau change les chances de voir chaque coût : les 4 coûts sortent bien plus souvent au niveau 8 qu’au niveau 7. Bien roll, c’est le faire au niveau où tes unités sortent le plus, avec assez d’or pour aller au bout.',
      en: 'Champions come from a pool shared by the whole lobby: if two other players take the same units, fewer are left for you. Your level changes the odds of each cost: 4-costs show up far more at level 8 than at level 7. Rolling well means rolling at the level where your units show up most, with enough gold to finish.'
    },
    rules: {
      fr: ['Roll au niveau qui correspond au coût de tes unités', 'Garder ses paires', 'Changer de compo quand elle est disputée'],
      en: ['Roll at the level that fits your units’ cost', 'Keep your pairs', 'Switch comps when yours is contested']
    },
    coach:
      'You choose your odds, not your draws: the unit pool is shared by the lobby (contested units are rarer), the level sets the odds of each cost, and rolling works best at the level where the target units show up most, with enough gold to finish.'
  }
]

export const LAW_IDS = LAWS.map((l) => l.id)

export const lawById = (id: string | null | undefined): Law | undefined => LAWS.find((l) => l.id === id)
