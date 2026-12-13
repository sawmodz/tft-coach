import { BookOpen, ChevronDown, Coins, Dices, Hourglass, Lightbulb, Scale, TrendingUp, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { LAWS, lawById, type Law, type LawId } from '@shared/laws'
import { useI18n } from '../i18n'
import { cx } from './ui'

const ICONS: Record<string, LucideIcon> = { Hourglass, Coins, Scale, TrendingUp, Dices }

export function LawIcon({ law, className }: { law: Law; className?: string }) {
  const Icon = ICONS[law.icon] ?? BookOpen
  return <Icon className={className} />
}

function LawDetail({ law }: { law: Law }) {
  const { t, lang } = useI18n()
  return (
    <div className="flex flex-col gap-2.5 text-[13px] leading-relaxed">
      <p className="text-ink-2">{law.body[lang]}</p>
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-3 mb-1">{t('laws.rules')}</div>
        <ul className="flex flex-col gap-0.5 text-ink-2">
          {law.rules[lang].map((r) => (
            <li key={r} className="flex gap-2">
              <span className="text-ink-3">·</span>
              {r}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/** « Pourquoi ? » : la loi du jeu derrière une note, dépliable sur place. */
export function LawHint({ id }: { id: LawId | undefined }) {
  const { t, lang } = useI18n()
  const [open, setOpen] = useState(false)
  const law = lawById(id)
  if (!law) return null
  return (
    <div className={cx('rounded-xl ring-1 transition', open ? 'bg-panel-2 ring-line-2' : 'ring-line')}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex items-center gap-2 px-3 py-2 text-left text-[13px] cursor-pointer hover:bg-white/[0.03] rounded-xl"
      >
        <Lightbulb className="size-3.5 text-gold shrink-0" />
        <span className="text-ink-3 shrink-0">{t('laws.why')}</span>
        <span className="font-medium leading-snug min-w-0">{law.title[lang]}</span>
        <ChevronDown className={cx('size-3.5 ml-auto text-ink-3 shrink-0 transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="px-3 pb-3 flex flex-col gap-2.5">
          <p className="text-[13px] font-medium leading-relaxed">{law.idea[lang]}</p>
          <LawDetail law={law} />
        </div>
      )}
    </div>
  )
}

/** Les lois du jeu, en tête de la page des cours. */
export function LawsSection() {
  const { t, lang } = useI18n()
  const [open, setOpen] = useState<LawId | null>(null)
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">{t('laws.title')}</h2>
        <p className="text-sm text-ink-2 mt-1 max-w-2xl">{t('laws.sub')}</p>
      </div>
      <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 items-start">
        {LAWS.map((law) => {
          const isOpen = open === law.id
          return (
            <button
              key={law.id}
              onClick={() => setOpen(isOpen ? null : law.id)}
              aria-expanded={isOpen}
              className={cx(
                'text-left rounded-2xl ring-1 p-4 flex flex-col gap-2 cursor-pointer transition',
                isOpen ? 'bg-panel-2 ring-gold/30' : 'bg-panel ring-line hover:ring-line-2'
              )}
            >
              <div className="flex items-center gap-2.5">
                <div className="size-8 rounded-lg grid place-items-center bg-gold/10 text-gold ring-1 ring-gold/20 shrink-0">
                  <LawIcon law={law} className="size-4" />
                </div>
                <div className="font-semibold text-[14px] leading-snug flex-1">{law.title[lang]}</div>
                <ChevronDown className={cx('size-4 text-ink-3 shrink-0 transition', isOpen && 'rotate-180')} />
              </div>
              <p className="text-[13px] text-ink-2 leading-relaxed">{law.idea[lang]}</p>
              {isOpen && <LawDetail law={law} />}
            </button>
          )
        })}
      </div>
    </section>
  )
}
