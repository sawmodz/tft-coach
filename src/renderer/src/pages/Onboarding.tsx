import { ArrowRight, Check, ExternalLink, GraduationCap, KeyRound, Lock, Search, Sparkles, Target, UserRound } from 'lucide-react'
import { useState } from 'react'
import { RANKS } from '@shared/curriculum'
import type { Lang, Settings } from '@shared/types'
import { Button, cx } from '../components/ui'
import { describeError, makeT } from '../i18n'
import { rankLabel, RANK_COLORS, tierLabel } from '../lib/format'
import { ui } from '../lib/store'

export const REGIONS: { id: string; label: string }[] = [
  { id: 'euw1', label: 'EUW' },
  { id: 'eun1', label: 'EUNE' },
  { id: 'na1', label: 'NA' },
  { id: 'kr', label: 'KR' },
  { id: 'br1', label: 'BR' },
  { id: 'la1', label: 'LAN' },
  { id: 'la2', label: 'LAS' },
  { id: 'oc1', label: 'OCE' },
  { id: 'tr1', label: 'TR' },
  { id: 'ru', label: 'RU' },
  { id: 'jp1', label: 'JP' },
  { id: 'me1', label: 'ME' },
  { id: 'sg2', label: 'SEA' },
  { id: 'tw2', label: 'TW' },
  { id: 'vn2', label: 'VN' }
]

export const GOALS = RANKS.filter((r) => !['IRON', 'BRONZE'].includes(r))

export function parseRiotInput(v: string): { name: string; tag: string } | null {
  const m = v.trim().match(/^(.+?)\s*#\s*([A-Za-z0-9]{2,6})$/)
  return m ? { name: m[1].trim(), tag: m[2] } : null
}

function Steps({ i, n }: { i: number; n: number }) {
  return (
    <div className="flex gap-1.5">
      {Array.from({ length: n }).map((_, k) => (
        <span key={k} className={cx('h-1 rounded-full transition-all', k === i ? 'w-8 bg-gold' : k < i ? 'w-4 bg-gold/50' : 'w-4 bg-white/10')} />
      ))}
    </div>
  )
}

export function AccountForm({
  t,
  lang,
  initial,
  onDone
}: {
  t: ReturnType<typeof makeT>
  lang: Lang
  initial?: Settings['account']
  onDone: (acc: NonNullable<Settings['account']>, rank: string | null) => void
}) {
  const [riot, setRiot] = useState(initial ? `${initial.name}#${initial.tag}` : '')
  const [region, setRegion] = useState(initial?.region ?? 'euw1')
  const [state, setState] = useState<{ busy?: boolean; error?: string; ok?: string }>({})

  const verify = async () => {
    const id = parseRiotInput(riot)
    if (!id) return setState({ error: t('onb.badRiotId') })
    setState({ busy: true })
    const acc = { ...id, region }
    const r = await window.api.account.check(acc)
    if (!r.ok) return setState({ error: r.message === 'NOT_FOUND' ? t('onb.notFound') : describeError(t, r.message ?? 'NETWORK') })
    setState({
      ok: t('onb.found', {
        rank: rankLabel(r.rank, lang) ?? t('onb.unranked'),
        games: r.games ? t('onb.foundGames', { n: r.games }) : ''
      })
    })
    setTimeout(() => onDone(acc, r.rank ?? null), 900)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <input
          autoFocus
          value={riot}
          onChange={(e) => {
            setRiot(e.target.value)
            setState({})
          }}
          onKeyDown={(e) => e.key === 'Enter' && verify()}
          placeholder={t('onb.riotId')}
          className="flex-1 h-12 rounded-xl bg-panel-2 ring-1 ring-line focus:ring-gold/50 outline-none px-4 text-[15px] placeholder:text-ink-3"
        />
        <select
          value={region}
          onChange={(e) => setRegion(e.target.value)}
          aria-label={t('onb.region')}
          className="h-12 rounded-xl bg-panel-2 ring-1 ring-line outline-none px-3 text-[15px] cursor-pointer"
        >
          {REGIONS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
      </div>
      <Button variant="primary" size="lg" icon={state.ok ? <Check className="size-4" /> : <Search className="size-4" />} loading={state.busy} onClick={verify}>
        {t('onb.verify')}
      </Button>
      {state.error && <div className="text-sm text-bad">{state.error}</div>}
      {state.ok && <div className="text-sm text-good flex items-center gap-2 animate-fade-in">{state.ok}</div>}
    </div>
  )
}

export function KeyForm({ t, onDone }: { t: ReturnType<typeof makeT>; onDone: () => void }) {
  const [key, setKey] = useState('')
  const [state, setState] = useState<{ busy?: boolean; error?: string; ok?: boolean }>({})
  const save = async () => {
    setState({ busy: true })
    const r = await window.api.key.set(key)
    if (!r.ok) return setState({ error: describeError(t, r.message ?? 'INVALID_KEY') })
    setState({ ok: true })
    setTimeout(onDone, 700)
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <input
          type="password"
          value={key}
          onChange={(e) => {
            setKey(e.target.value)
            setState({})
          }}
          onKeyDown={(e) => e.key === 'Enter' && key && save()}
          placeholder={t('onb.keyPlaceholder')}
          className="flex-1 h-12 rounded-xl bg-panel-2 ring-1 ring-line focus:ring-gold/50 outline-none px-4 text-[15px] placeholder:text-ink-3 font-mono"
        />
        <Button variant="primary" size="lg" loading={state.busy} disabled={!key} onClick={save} icon={state.ok ? <Check className="size-4" /> : undefined}>
          {t('onb.verify')}
        </Button>
      </div>
      {state.error && <div className="text-sm text-bad">{state.error}</div>}
      {state.ok && <div className="text-sm text-good animate-fade-in">{t('onb.keyOk')}</div>}
      <div className="flex items-start gap-2 text-xs text-ink-3">
        <Lock className="size-3.5 shrink-0 mt-0.5" />
        {t('onb.keySafe')}
      </div>
    </div>
  )
}

export function GoalPicker({ value, onChange, lang }: { value: string; onChange: (v: string) => void; lang: Lang }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {GOALS.map((r) => (
        <button
          key={r}
          onClick={() => onChange(r)}
          className={cx(
            'h-16 rounded-xl ring-1 flex flex-col items-center justify-center gap-1.5 text-sm transition cursor-pointer',
            value === r ? 'bg-gold/10 ring-gold/60 text-ink font-semibold' : 'bg-panel-2 ring-line text-ink-2 hover:ring-line-2'
          )}
        >
          <span className="size-3 rounded-full" style={{ background: RANK_COLORS[r] }} />
          {tierLabel(r, lang)}
        </button>
      ))}
    </div>
  )
}

export function Onboarding({ settings }: { settings: Settings }) {
  const [step, setStep] = useState(0)
  const [lang, setLang] = useState<Lang>(settings.lang)
  const [goal, setGoal] = useState(settings.goal || 'MASTER')
  const t = makeT(lang)
  const N = 4

  const pickLang = async (l: Lang) => {
    setLang(l)
    ui.setSettings(await window.api.settings.set({ lang: l }))
    setStep(1)
  }
  const finish = async () => {
    ui.setSettings(await window.api.settings.set({ goal, onboarded: true }))
    ui.go({ page: 'home' })
    // première visite : on importe tout de suite les parties récentes
    window.dispatchEvent(new CustomEvent('tftcoach:first-import'))
  }

  const icons = [null, UserRound, KeyRound, Target]
  const Icon = icons[step]

  return (
    <div className="h-full flex flex-col app-glow">
      <div className="drag h-12 shrink-0" />
      <div className="flex-1 grid place-items-center px-6 pb-12 overflow-y-auto">
        <div key={step} className="w-full max-w-[480px] animate-rise">
          {step === 0 ? (
            <div className="flex flex-col items-center text-center">
              <svg viewBox="0 0 32 32" className="size-16 mb-6" aria-hidden>
                <defs>
                  <linearGradient id="lg2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#f6d27a" />
                    <stop offset="1" stopColor="#c8901f" />
                  </linearGradient>
                </defs>
                <path d="M16 2 28 9v14l-12 7-12-7V9z" fill="url(#lg2)" />
                <path d="M10 20.5 14.5 14l3 3.5L22 11" stroke="#1a1305" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight">TFT Coach</h1>
              <p className="text-ink-2 mt-3 max-w-sm leading-relaxed">
                {makeT('fr')('onb.welcomeSub')}
                <br />
                <span className="text-ink-3 text-sm">{makeT('en')('onb.welcomeSub')}</span>
              </p>
              <div className="grid grid-cols-3 gap-2 w-full mt-8">
                {[
                  { icon: Sparkles, fr: makeT('fr')('onb.f1'), en: makeT('en')('onb.f1') },
                  { icon: Target, fr: makeT('fr')('onb.f2'), en: makeT('en')('onb.f2') },
                  { icon: GraduationCap, fr: makeT('fr')('onb.f3'), en: makeT('en')('onb.f3') }
                ].map((f) => (
                  <div key={f.fr} className="rounded-xl bg-panel/70 ring-1 ring-line px-3 py-3 flex flex-col items-center gap-2">
                    <f.icon className="size-5 text-gold" />
                    <div className="text-xs leading-snug">{f.fr}</div>
                    <div className="text-[11px] leading-snug text-ink-3 -mt-1">{f.en}</div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3 w-full mt-6">
                {(['fr', 'en'] as Lang[]).map((l) => (
                  <button
                    key={l}
                    onClick={() => pickLang(l)}
                    className="h-20 rounded-2xl bg-panel ring-1 ring-line hover:ring-gold/50 hover:bg-panel-2 transition flex flex-col items-center justify-center gap-1 cursor-pointer"
                  >
                    <span className="text-xs font-bold text-ink-3 tracking-widest">{l.toUpperCase()}</span>
                    <span className="font-semibold">{l === 'fr' ? 'Français' : 'English'}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-8">
                <Steps i={step - 1} n={N - 1} />
                <span className="text-xs text-ink-3">{t('onb.step', { i: step, n: N - 1 })}</span>
              </div>
              {Icon && (
                <div className="size-12 rounded-2xl bg-gold/10 ring-1 ring-gold/25 grid place-items-center text-gold mb-5">
                  <Icon className="size-6" />
                </div>
              )}
              {step === 1 && (
                <>
                  <h1 className="text-2xl font-semibold tracking-tight">{t('onb.account')}</h1>
                  <p className="text-ink-2 mt-2 mb-6">{t('onb.accountSub')}</p>
                  <AccountForm
                    t={t}
                    lang={lang}
                    initial={settings.account}
                    onDone={async (acc) => {
                      ui.setSettings(await window.api.settings.set({ account: acc }))
                      setStep(2)
                    }}
                  />
                </>
              )}
              {step === 2 && (
                <>
                  <h1 className="text-2xl font-semibold tracking-tight">{t('onb.key')}</h1>
                  <p className="text-ink-2 mt-2 mb-5">{t('onb.keySub')}</p>
                  <ol className="flex flex-col gap-2.5 mb-5">
                    {[t('onb.keyStep1'), t('onb.keyStep2')].map((s, i) => (
                      <li key={i} className="flex gap-3 text-sm">
                        <span className="size-6 rounded-full bg-panel-3 grid place-items-center text-xs font-bold text-gold shrink-0">{i + 1}</span>
                        <span className="pt-0.5 text-ink-2">{s}</span>
                      </li>
                    ))}
                  </ol>
                  <Button
                    variant="secondary"
                    className="mb-5"
                    icon={<ExternalLink className="size-4" />}
                    onClick={() => window.api.app.openExternal('https://platform.claude.com/keys/api-keys')}
                  >
                    {t('onb.getKey')}
                  </Button>
                  <KeyForm t={t} onDone={() => setStep(3)} />
                  <div className="text-xs text-ink-3 mt-4">{t('onb.keyCost')}</div>
                  <button onClick={() => setStep(3)} className="mt-6 text-sm text-ink-3 hover:text-ink-2 cursor-pointer">
                    {t('onb.later')} →
                  </button>
                </>
              )}
              {step === 3 && (
                <>
                  <h1 className="text-2xl font-semibold tracking-tight">{t('onb.goal')}</h1>
                  <p className="text-ink-2 mt-2 mb-6">{t('onb.goalSub')}</p>
                  <GoalPicker value={goal} onChange={setGoal} lang={lang} />
                  <Button variant="primary" size="lg" className="w-full mt-8" onClick={finish}>
                    {t('onb.start')}
                    <ArrowRight className="size-4" />
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
