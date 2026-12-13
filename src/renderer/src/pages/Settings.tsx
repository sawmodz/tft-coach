import { Check, CodeXml, FolderOpen, KeyRound, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { estimateCost, MODEL_PLANS } from '@shared/models'
import type { Effort, Lang, ModelPlan, UpdateState } from '@shared/types'
import { Shell } from '../components/Shell'
import { Button, Card, cx, Pill } from '../components/ui'
import { useI18n, type TKey } from '../i18n'
import { moneyFor } from '../lib/format'
import { ui, useUi } from '../lib/store'
import { useData } from '../lib/useData'
import { AccountForm, GoalPicker, KeyForm, REGIONS } from './Onboarding'

function Row({ title, children, sub }: { title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[220px_1fr] gap-8 py-6 border-b border-line last:border-0">
      <div>
        <div className="font-medium">{title}</div>
        {sub && <div className="text-xs text-ink-3 mt-1 leading-relaxed">{sub}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function Toggle({ on, onChange, title, sub }: { on: boolean; onChange: (v: boolean) => void; title: string; sub?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="w-full flex items-start gap-4 text-left py-2 cursor-pointer"
    >
      <span className={cx('mt-0.5 relative inline-flex h-5 w-9 shrink-0 rounded-full transition', on ? 'bg-gold' : 'bg-panel-3 ring-1 ring-line')}>
        <span className={cx('absolute top-0.5 size-4 rounded-full bg-white shadow transition-all', on ? 'left-[18px]' : 'left-0.5')} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        {sub && <span className="block text-xs text-ink-3 mt-0.5 leading-relaxed">{sub}</span>}
      </span>
    </button>
  )
}

export function Settings() {
  const { t, lang } = useI18n()
  const settings = useUi((s) => s.settings)!
  const { data: info } = useData(() => window.api.app.info())
  const [editAccount, setEditAccount] = useState(false)
  const [editKey, setEditKey] = useState(false)
  const [upd, setUpd] = useState<UpdateState | null>(null)
  useEffect(() => window.api.onUpdate(setUpd), [])

  const save = async (patch: Parameters<typeof window.api.settings.set>[0]) => {
    ui.setSettings(await window.api.settings.set(patch))
    ui.toast(t('set.saved'), 'good')
  }

  const money = moneyFor(lang)
  const plans: { id: ModelPlan; label: TKey; sub: TKey }[] = MODEL_PLANS.map((id) => ({
    id,
    label: `set.model.${id}` as TKey,
    sub: `set.model.${id}Sub` as TKey
  }))

  const efforts: { id: Effort; label: string; sub: string }[] = [
    { id: 'medium', label: t('set.effort.medium'), sub: t('set.effort.mediumSub') },
    { id: 'high', label: t('set.effort.high'), sub: t('set.effort.highSub') },
    { id: 'xhigh', label: t('set.effort.xhigh'), sub: t('set.effort.xhighSub') }
  ]

  const updText = (s: UpdateState | null) => {
    if (!s) return null
    if (s.status === 'checking') return t('upd.checking')
    if (s.status === 'downloading') return t('upd.downloading', { p: s.percent ?? 0 })
    if (s.status === 'ready') return t('upd.ready', { v: s.version ?? '' })
    if (s.status === 'none') return s.message === 'DEV' ? t('upd.dev') : t('upd.none')
    if (s.status === 'error') return `${t('upd.error')} : ${s.message ?? ''}`
    return null
  }

  return (
    <Shell title={t('set.title')}>
      <Card className="px-8 animate-fade-in">
        <Row title={t('set.lang')}>
          <div className="flex gap-2">
            {(['fr', 'en'] as Lang[]).map((l) => (
              <button
                key={l}
                onClick={() => save({ lang: l })}
                className={cx(
                  'h-10 px-5 rounded-lg ring-1 text-sm cursor-pointer transition',
                  settings.lang === l ? 'bg-gold/10 ring-gold/50 font-semibold' : 'bg-panel-2 ring-line text-ink-2 hover:ring-line-2'
                )}
              >
                {l === 'fr' ? 'Français' : 'English'}
              </button>
            ))}
          </div>
        </Row>

        <Row title={t('set.account')}>
          {editAccount || !settings.account ? (
            <div className="max-w-md">
              <AccountForm
                t={t}
                lang={lang}
                initial={settings.account}
                onDone={async (acc) => {
                  await save({ account: acc })
                  setEditAccount(false)
                }}
              />
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <span className="font-medium">
                {settings.account.name}
                <span className="text-ink-3">#{settings.account.tag}</span>
              </span>
              <Pill>{REGIONS.find((r) => r.id === settings.account?.region)?.label ?? settings.account.region}</Pill>
              <Button size="sm" variant="ghost" onClick={() => setEditAccount(true)}>
                {t('set.keyReplace')}
              </Button>
            </div>
          )}
        </Row>

        <Row title={t('set.key')} sub={t('onb.keyCost')}>
          {editKey || !settings.hasApiKey ? (
            <div className="max-w-md flex flex-col gap-3">
              <Button
                size="sm"
                variant="secondary"
                className="self-start"
                onClick={() => window.api.app.openExternal('https://platform.claude.com/keys/api-keys')}
              >
                {t('onb.getKey')}
              </Button>
              <KeyForm
                t={t}
                onDone={async () => {
                  ui.setSettings(await window.api.settings.get())
                  setEditKey(false)
                }}
              />
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Pill tone="good">
                <KeyRound className="size-3" />
                {t('set.keyOk')}
              </Pill>
              <Button size="sm" variant="ghost" onClick={() => setEditKey(true)}>
                {t('set.keyReplace')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await window.api.key.clear()
                  ui.setSettings(await window.api.settings.get())
                }}
              >
                {t('set.keyRemove')}
              </Button>
            </div>
          )}
        </Row>

        <Row title={t('set.goal')}>
          <div className="max-w-lg">
            <GoalPicker value={settings.goal} onChange={(g) => save({ goal: g })} lang={lang} />
          </div>
        </Row>

        <Row title={t('set.effort')}>
          <div className="grid grid-cols-3 gap-2 max-w-lg">
            {efforts.map((e) => (
              <button
                key={e.id}
                onClick={() => save({ effort: e.id })}
                className={cx(
                  'rounded-xl ring-1 px-4 py-3 text-left cursor-pointer transition',
                  settings.effort === e.id ? 'bg-gold/10 ring-gold/50' : 'bg-panel-2 ring-line hover:ring-line-2'
                )}
              >
                <div className="text-sm font-semibold flex items-center gap-1.5">
                  {settings.effort === e.id && <Check className="size-3.5 text-gold" />}
                  {e.label}
                </div>
                <div className="text-xs text-ink-3 mt-0.5">{e.sub}</div>
              </button>
            ))}
          </div>
        </Row>

        <Row title={t('set.model')} sub={t('set.modelSub')}>
          <div className="grid grid-cols-3 gap-2 max-w-lg">
            {plans.map((p) => (
              <button
                key={p.id}
                onClick={() => save({ model: p.id })}
                className={cx(
                  'rounded-xl ring-1 px-4 py-3 text-left cursor-pointer transition',
                  settings.model === p.id ? 'bg-gold/10 ring-gold/50' : 'bg-panel-2 ring-line hover:ring-line-2'
                )}
              >
                <div className="text-sm font-semibold flex items-center gap-1.5">
                  {settings.model === p.id && <Check className="size-3.5 text-gold" />}
                  {t(p.label)}
                </div>
                <div className="text-xs text-ink-3 mt-0.5">{t(p.sub)}</div>
                <div className="text-xs text-ink-2 mt-1.5 num">{t('set.model.perDebrief', { cost: money(estimateCost(p.id, 'debrief')) })}</div>
              </button>
            ))}
          </div>
        </Row>

        <Row title={t('set.companion')} sub={t('set.companionSub')}>
          <div className="max-w-lg flex flex-col gap-1">
            <Toggle on={settings.autoImport} onChange={(v) => save({ autoImport: v })} title={t('set.autoImport')} sub={t('set.autoImportSub')} />
            <Toggle on={settings.miniCoach} onChange={(v) => save({ miniCoach: v })} title={t('set.miniCoach')} sub={t('set.miniCoachSub')} />
            <Toggle on={settings.background} onChange={(v) => save({ background: v })} title={t('set.background')} sub={t('set.backgroundSub')} />
            <Toggle on={settings.openAtLogin} onChange={(v) => save({ openAtLogin: v })} title={t('set.openAtLogin')} sub={t('set.openAtLoginSub')} />
          </div>
        </Row>

        <Row title={t('set.data')} sub={t('set.dataText')}>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" icon={<FolderOpen className="size-3.5" />} onClick={() => window.api.app.openDataDir()}>
              {t('set.openData')}
            </Button>
            <Button
              size="sm"
              variant="danger"
              icon={<Trash2 className="size-3.5" />}
              onClick={async () => {
                if (!window.confirm(t('set.wipeConfirm'))) return
                ui.setSettings(await window.api.app.wipe())
                ui.bump()
              }}
            >
              {t('set.wipe')}
            </Button>
          </div>
        </Row>

        <Row title={t('set.about')}>
          <div className="flex flex-col gap-3 text-sm">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-medium">{t('set.version', { v: info?.version ?? '' })}</span>
              <Button size="sm" variant="ghost" icon={<RefreshCw className="size-3.5" />} onClick={async () => setUpd(await window.api.update.check())}>
                {t('set.checkUpdate')}
              </Button>
              {upd?.status === 'ready' && (
                <Button size="sm" variant="primary" onClick={() => window.api.update.install()}>
                  {t('upd.install')}
                </Button>
              )}
              <Button size="sm" variant="ghost" icon={<CodeXml className="size-3.5" />} onClick={() => window.api.app.openExternal('https://github.com/sawmodz/tft-coach')}>
                {t('set.github')}
              </Button>
            </div>
            {updText(upd) && <div className="text-xs text-ink-2">{updText(upd)}</div>}
            <div className="max-w-lg">
              <Toggle on={settings.beta} onChange={(v) => save({ beta: v })} title={t('set.beta')} sub={t('set.betaSub')} />
            </div>
            <p className="text-xs text-ink-3 leading-relaxed max-w-xl">{t('set.credits')}</p>
            <p className="text-xs text-ink-3 leading-relaxed max-w-xl">{t('set.disclaimer')}</p>
          </div>
        </Row>
      </Card>
    </Shell>
  )
}
