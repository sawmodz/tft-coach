import { useEffect } from 'react'
import { useImportJob } from './components/blocks'
import { Toasts } from './components/Shell'
import { I18nProvider, useI18n } from './i18n'
import { ui, useUi, type Route } from './lib/store'
import { Game } from './pages/Game'
import { Games } from './pages/Games'
import { Home } from './pages/Home'
import { Lesson, Lessons } from './pages/Lessons'
import { Onboarding } from './pages/Onboarding'
import { Progress } from './pages/Progress'
import { Replay } from './pages/Replay'
import { Review } from './pages/Review'
import { Settings } from './pages/Settings'

function Router() {
  const route = useUi((s) => s.route)
  const { t } = useI18n()
  const { importAll } = useImportJob()
  useEffect(() => {
    const onFirst = () => importAll()
    window.addEventListener('tftcoach:first-import', onFirst)
    return () => window.removeEventListener('tftcoach:first-import', onFirst)
  }, [importAll])
  // parties importées en arrière-plan, et clic sur une notification
  useEffect(() => {
    const offGames = window.api.onGamesChanged(({ result, toast }) => {
      ui.bump()
      if (!toast) return
      if (result.added.length) ui.toast(t('home.imported', { n: result.added.length }), 'good')
      for (const title of result.validated) ui.toast(t('home.validated', { t: title }), 'good')
    })
    const offNav = window.api.onNavigate((r) => {
      ui.bump()
      ui.go(r as Route)
    })
    return () => {
      offGames()
      offNav()
    }
  }, [t])
  switch (route.page) {
    case 'home':
      return <Home />
    case 'games':
      return <Games />
    case 'game':
      return <Game key={route.id} id={route.id} />
    case 'review':
      return <Review key={route.id} id={route.id} />
    case 'replay':
      return <Replay key={`${route.id}:${route.stage ?? ''}`} id={route.id} stage={route.stage} />
    case 'lessons':
      return <Lessons />
    case 'lesson':
      return <Lesson key={route.id} id={route.id} />
    case 'progress':
      return <Progress />
    case 'settings':
      return <Settings />
  }
}

export function App() {
  const settings = useUi((s) => s.settings)
  useEffect(() => {
    window.api.settings.get().then(ui.setSettings)
  }, [])
  useEffect(() => {
    if (settings) document.documentElement.lang = settings.lang
  }, [settings?.lang])
  if (!settings) return null
  return (
    <I18nProvider lang={settings.lang}>
      {settings.onboarded ? <Router /> : <Onboarding settings={settings} />}
      <Toasts />
    </I18nProvider>
  )
}
