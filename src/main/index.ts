import { app, BrowserWindow, ipcMain, Menu, nativeImage, Notification, screen, shell, Tray } from 'electron'
import electronUpdater from 'electron-updater'
import { join } from 'path'
import type { AccountCheck, CoachEventBody, ImportResult, Lang, RiotAccount, Settings, UpdateState } from '@shared/types'
import * as coach from './coach'
import { syncFocus } from './focus'
import { watchLeague } from './league'
import {
  buildGameRecord,
  fetchProfile,
  MetaTFTError,
  parseMatchLink,
  rankFromProfile,
  rankHistoryFromProfile,
  refreshProfile,
  SUPPORTED_QUEUES
} from './metatft'
import * as store from './store'

const { autoUpdater } = electronUpdater
let win: BrowserWindow | null = null
let mini: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
let inGame = false

/** Lancée par Windows au démarrage de session : on reste dans la zone de notification. */
const startHidden = process.argv.includes('--hidden')

// ----------------------------------------------------------------------------- textes du processus principal

const TEXT: Record<Lang, Record<string, string>> = {
  fr: {
    open: 'Ouvrir TFT Coach',
    mini: 'Mini coach',
    import: 'Importer mes parties',
    quit: 'Quitter',
    imported: 'Partie importée : {p}',
    importedMany: '{n} parties importées',
    importedBody: 'Clique pour voir la partie.',
    validated: 'Axe validé : {t}',
    validatedBody: 'Bien joué ! Ton coach te proposera le suivant au prochain débrief ou bilan.',
    trayTitle: 'TFT Coach reste ouvert',
    trayBody: 'Il importe tes parties en arrière-plan. Clic droit sur l’icône pour quitter.',
    nothingNew: 'Aucune nouvelle partie pour l’instant.'
  },
  en: {
    open: 'Open TFT Coach',
    mini: 'Mini coach',
    import: 'Import my games',
    quit: 'Quit',
    imported: 'Game imported: {p}',
    importedMany: '{n} games imported',
    importedBody: 'Click to see the game.',
    validated: 'Focus point validated: {t}',
    validatedBody: 'Well done! Your coach will set the next one at your next debrief or review.',
    trayTitle: 'TFT Coach keeps running',
    trayBody: 'It imports your games in the background. Right-click the icon to quit.',
    nothingNew: 'No new games yet.'
  }
}

function tr(key: string, vars: Record<string, string | number> = {}): string {
  let s = TEXT[store.getSettings().lang]?.[key] ?? TEXT.fr[key] ?? key
  for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
  return s
}

const ordinal = (n: number, lang: Lang) =>
  lang === 'fr' ? (n === 1 ? '1er' : `${n}e`) : `${n}${['th', 'st', 'nd', 'rd'][n % 100 >= 11 && n % 100 <= 13 ? 0 : n % 10] ?? 'th'}`

// ----------------------------------------------------------------------------- fenêtres

const preload = () => join(__dirname, '../preload/index.js')

function guard(w: BrowserWindow): void {
  // Les liens externes s'ouvrent dans le navigateur, jamais dans l'app.
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
  w.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('http://localhost') && !url.startsWith('file://')) e.preventDefault()
  })
}

function load(w: BrowserWindow, hash?: string): void {
  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) w.loadURL(`${process.env['ELECTRON_RENDERER_URL']}${hash ? `#${hash}` : ''}`)
  else w.loadFile(join(__dirname, '../renderer/index.html'), hash ? { hash } : undefined)
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: '#0a0d14',
    title: 'TFT Coach',
    icon: join(__dirname, '../../resources/icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0a0d14', symbolColor: '#8b95a7', height: 44 },
    webPreferences: { preload: preload(), contextIsolation: true, nodeIntegration: false, sandbox: true }
  })
  win.on('ready-to-show', () => {
    if (!startHidden || !store.getSettings().onboarded) win?.show()
  })
  // Fermer la fenêtre la range dans la zone de notification (si l'option est active) : l'import auto continue.
  win.on('close', (e) => {
    const s = store.getSettings()
    if (quitting || !s.background || !s.onboarded) return
    e.preventDefault()
    win?.hide()
    if (!s.trayHintShown) {
      notify(tr('trayTitle'), tr('trayBody'))
      store.saveSettings({ trayHintShown: true })
    }
  })
  win.on('closed', () => {
    win = null
    app.quit()
  })
  // TFT_COACH_SMOKE=<fichier.png> (dev) : capture la fenêtre une fois chargée, puis quitte.
  const smoke = !app.isPackaged ? process.env.TFT_COACH_SMOKE : undefined
  if (smoke) {
    const capture = () =>
      setTimeout(async () => {
        const img = await win!.webContents.capturePage()
        const { writeFileSync } = await import('fs')
        writeFileSync(smoke, img.toPNG())
        console.log(`capture -> ${smoke}`)
        quitting = true
        app.quit()
      }, Number(process.env.TFT_COACH_SMOKE_DELAY ?? 2500))
    // TFT_COACH_SCRIPT=<fichier.js> (dev) : exécute un scénario dans l'interface, recharge, puis capture.
    const script = process.env.TFT_COACH_SCRIPT
    win.webContents.once('did-finish-load', async () => {
      if (!script) return capture()
      const { readFileSync } = await import('fs')
      try {
        console.log('script:', JSON.stringify(await win!.webContents.executeJavaScript(readFileSync(script, 'utf-8'))))
      } catch (e) {
        console.error('script error:', e)
      }
      win!.webContents.once('did-finish-load', capture)
      win!.webContents.reload()
    })
  }
  guard(win)
  load(win)
}

function showMain(route?: unknown): void {
  if (!win) createWindow()
  if (win!.isMinimized()) win!.restore()
  win!.show()
  win!.focus()
  if (route) send('app:navigate', route)
}

// ----------------------------------------------------------------------------- mini coach

const MINI = { width: 340, height: 520 }

function miniPosition(): { x: number; y: number } {
  const saved = store.getSettings().miniBounds
  if (saved) {
    const d = screen.getDisplayMatching({ ...saved, ...MINI }).workArea
    const inside = saved.x >= d.x && saved.y >= d.y && saved.x + MINI.width <= d.x + d.width && saved.y + MINI.height <= d.y + d.height
    if (inside) return saved
  }
  const wa = screen.getPrimaryDisplay().workArea
  return { x: wa.x + wa.width - MINI.width - 16, y: wa.y + wa.height - MINI.height - 16 }
}

function createMini(): BrowserWindow {
  const w = new BrowserWindow({
    ...MINI,
    ...miniPosition(),
    show: false,
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: '#0a0d14',
    title: 'TFT Coach',
    webPreferences: { preload: preload(), contextIsolation: true, nodeIntegration: false, sandbox: true }
  })
  let moveTimer: NodeJS.Timeout | null = null
  w.on('moved', () => {
    if (moveTimer) clearTimeout(moveTimer)
    moveTimer = setTimeout(() => {
      const [x, y] = w.getPosition()
      store.saveSettings({ miniBounds: { x, y } })
    }, 400)
  })
  w.on('close', (e) => {
    if (quitting) return
    e.preventDefault()
    w.hide()
  })
  w.on('closed', () => {
    mini = null
  })
  guard(w)
  load(w, 'mini')
  return w
}

/** Montre le mini coach ; sans `focus`, il s'affiche sans voler le focus (au client LoL ou au jeu). */
function showMini(focus: boolean): void {
  const s = store.getSettings()
  if (!s.onboarded) return
  if (!mini) mini = createMini()
  const w = mini
  const reveal = () => {
    w.webContents.send('data:changed')
    if (focus) w.show()
    else w.showInactive()
  }
  if (w.webContents.isLoading()) w.webContents.once('did-finish-load', reveal)
  else reveal()
}

const hideMini = () => mini?.hide()

// ----------------------------------------------------------------------------- zone de notification et notifications

async function createTray(): Promise<void> {
  // L'exe porte l'icône de l'app ; en développement, on prend le fichier source.
  const icon = app.isPackaged
    ? await app.getFileIcon(process.execPath, { size: 'small' })
    : nativeImage.createFromPath(join(__dirname, '../../resources/icon.png')).resize({ width: 16, height: 16 })
  tray = new Tray(icon)
  tray.setToolTip('TFT Coach')
  tray.on('click', () => showMain())
  buildTrayMenu()
}

function buildTrayMenu(): void {
  tray?.setContextMenu(
    Menu.buildFromTemplate([
      { label: tr('open'), click: () => showMain() },
      { label: tr('mini'), click: () => showMini(true) },
      { label: tr('import'), click: () => autoImport(true) },
      { type: 'separator' },
      {
        label: tr('quit'),
        click: () => {
          quitting = true
          app.quit()
        }
      }
    ])
  )
}

function notify(title: string, body: string, onClick?: () => void): void {
  if (!Notification.isSupported()) return
  const n = new Notification({ title, body, silent: false })
  if (onClick) n.on('click', onClick)
  n.show()
}

const send = (channel: string, payload?: unknown) => win?.webContents.send(channel, payload)
const broadcast = (channel: string, payload?: unknown) => {
  send(channel, payload)
  mini?.webContents.send(channel, payload)
}

/** Fait savoir qu'il y a de nouvelles parties : notification Windows si l'app n'est pas sous les yeux, sinon un toast. */
function announce(result: ImportResult): void {
  const lang = store.getSettings().lang
  const visible = !!win && win.isVisible() && win.isFocused()
  broadcast('games:changed', { result, toast: visible })
  if (visible || inGame || !result.added.length) return
  const latest = result.added
    .map((id) => store.getGame(id))
    .filter((g) => !!g)
    .sort((a, b) => b!.date - a!.date)[0]
  if (!latest) return
  const lines = (latest.focusResults ?? []).map(
    (r) => `${r.pass === true ? '✓' : r.pass === false ? '✗' : '–'} ${r.title}${r.value ? ` (${r.value})` : ''}`
  )
  const title =
    result.added.length > 1 ? tr('importedMany', { n: result.added.length }) : tr('imported', { p: `${ordinal(latest.placement, lang)} · ${latest.comp}` })
  notify(title, lines.join('\n') || tr('importedBody'), () => showMain({ page: 'game', id: latest.matchId }))
  for (const t of result.validated) notify(tr('validated', { t }), tr('validatedBody'), () => showMain({ page: 'progress' }))
}

// ----------------------------------------------------------------------------- jobs (streaming vers l'interface)

let jobSeq = 0
const running = new Map<string, AbortController>()
type JobOutput = number | { cost: number | null; result: unknown } | void
function startJob(fn: (emit: (e: CoachEventBody) => void, signal: AbortSignal) => Promise<JobOutput>): string {
  const jobId = `job${++jobSeq}`
  const ctrl = new AbortController()
  running.set(jobId, ctrl)
  const emit = (e: CoachEventBody) => send('coach:event', { ...e, jobId })
  fn(emit, ctrl.signal)
    .then((out) => {
      emit(typeof out === 'object' && out ? { type: 'done', ...out } : { type: 'done', cost: typeof out === 'number' ? out : null })
      mini?.webContents.send('data:changed')
    })
    .catch((err) => emit({ type: 'error', ...coach.errorCode(err, ctrl.signal) }))
    .finally(() => running.delete(jobId))
  return jobId
}

// ----------------------------------------------------------------------------- import des parties

const checkCancel = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new Error('CANCELLED')
}

async function importGames(emit: (e: CoachEventBody) => void, signal?: AbortSignal): Promise<ImportResult> {
  const s = store.getSettings()
  if (!s.account) throw new Error('NO_ACCOUNT')
  emit({ type: 'status', message: 'IMPORT_PROFILE' })
  await refreshProfile(s.account)
  checkCancel(signal)
  const profile = await fetchProfile(s.account)
  const matches: any[] = (profile?.matches ?? []).filter((m: any) => SUPPORTED_QUEUES[m.queue_id])
  const set = matches[0]?.tft_set ?? profile?.matches?.[0]?.tft_set
  const rank = set ? rankFromProfile(profile, set) : null
  if (set) store.addRankSnapshots([...rankHistoryFromProfile(profile, set), ...(rank ? [rank] : [])])

  const todo = matches.filter((m) => !store.hasGame(m.riot_match_id)).reverse()
  const result: ImportResult = { added: [], skipped: matches.length - todo.length, rank, errors: [], validated: [] }
  try {
    for (const [i, m] of todo.entries()) {
      checkCancel(signal)
      emit({ type: 'status', message: `IMPORT_GAME:${i + 1}/${todo.length}` })
      try {
        store.saveGame(await buildGameRecord(m.riot_match_id, s.account, s.lang, { profile }))
        result.added.push(m.riot_match_id)
      } catch (e) {
        result.errors.push(`${m.riot_match_id}: ${(e as Error).message}`)
      }
    }
  } finally {
    // les parties déjà importées comptent pour les axes, même si l'import a été annulé en route
    if (result.added.length) result.validated = syncFocus(s.lang).validated.map((f) => f.title)
  }
  return result
}

/** Un seul import à la fois : un import lancé pendant un autre attend la fin du premier. */
let importChain: Promise<unknown> = Promise.resolve()
function runImport(emit: (e: CoachEventBody) => void, signal?: AbortSignal): Promise<ImportResult> {
  const p = importChain.then(() => importGames(emit, signal))
  importChain = p.catch(() => undefined)
  return p
}

/**
 * Import sans l'interface : au lancement et après une partie (si l'import auto est actif),
 * ou à la demande depuis la zone de notification (`manual`). Renvoie true si des parties sont arrivées.
 */
async function autoImport(manual = false): Promise<boolean> {
  const s = store.getSettings()
  if (!s.onboarded || !s.account || (!manual && !s.autoImport)) return false
  try {
    const r = await runImport(() => undefined)
    if (r.added.length) announce(r)
    else if (manual) notify('TFT Coach', tr('nothingNew'))
    return r.added.length > 0
  } catch {
    return false
  }
}

/** Après une partie, MetaTFT met un peu de temps à l'avoir : on réessaie quelques fois. */
const AFTER_GAME_DELAYS = [45, 120, 240, 420, 720].map((s) => s * 1000)
let afterGameTimer: NodeJS.Timeout | null = null
function importAfterGame(attempt = 0): void {
  if (afterGameTimer) clearTimeout(afterGameTimer)
  afterGameTimer = null
  if (attempt >= AFTER_GAME_DELAYS.length) return
  afterGameTimer = setTimeout(async () => {
    if (!(await autoImport())) importAfterGame(attempt + 1)
  }, AFTER_GAME_DELAYS[attempt])
}

let stopLeagueWatch: (() => void) | null = null

/** Surveille le client LoL seulement si l'import auto ou le mini coach sont activés. */
function syncLeagueWatch(s: Settings): void {
  const wanted = s.autoImport || s.miniCoach
  if (wanted && !stopLeagueWatch) stopLeagueWatch = startLeagueWatch()
  if (!wanted && stopLeagueWatch) {
    stopLeagueWatch()
    stopLeagueWatch = null
    inGame = false
    if (afterGameTimer) clearTimeout(afterGameTimer)
  }
}

function startLeagueWatch(): () => void {
  return watchLeague((now, before) => {
    inGame = now.game
    const s = store.getSettings()
    if (now.game && !before.game) {
      // la partie commence : on range le mini coach
      if (afterGameTimer) clearTimeout(afterGameTimer)
      hideMini()
    } else if (!now.game && before.game) {
      // la partie est finie : import, et le mini coach revient avec le résultat
      if (s.autoImport) importAfterGame()
      if (s.miniCoach) showMini(false)
    } else if (now.client && !before.client && !now.game) {
      if (s.miniCoach) showMini(false)
    } else if (!now.client && before.client && !now.game) {
      hideMini()
    }
  })
}

// ----------------------------------------------------------------------------- IPC

function applyLoginItem(s: Settings): void {
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: s.openAtLogin, args: ['--hidden'] })
}

function registerIpc(): void {
  ipcMain.handle('settings:get', () => store.getSettings())
  ipcMain.handle('settings:set', (_e, patch: Partial<Settings>) => {
    const { hasApiKey: _drop, ...clean } = patch
    const before = store.getSettings()
    const after = store.saveSettings(clean)
    if (after.lang !== before.lang) buildTrayMenu()
    if (after.openAtLogin !== before.openAtLogin) applyLoginItem(after)
    if (after.beta !== before.beta && app.isPackaged) {
      autoUpdater.allowPrerelease = after.beta
      checkUpdates()
    }
    if (!after.miniCoach) hideMini()
    syncLeagueWatch(after)
    mini?.webContents.send('settings:changed', after)
    return after
  })

  ipcMain.handle('key:set', async (_e, key: string) => {
    const k = (key ?? '').trim()
    if (!k.startsWith('sk-ant-')) return { ok: false, message: 'BAD_FORMAT' }
    const check = await coach.validateKey(k)
    if (check.ok) await store.setApiKey(k)
    return check
  })
  ipcMain.handle('key:clear', () => store.setApiKey(null))

  ipcMain.handle('account:check', async (_e, acc: RiotAccount): Promise<AccountCheck> => {
    try {
      // d'abord la recherche (un compte inconnu répond 404 tout de suite), puis le rafraîchissement pour le rang
      let profile = await fetchProfile(acc)
      if (await refreshProfile(acc, 8000)) profile = await fetchProfile(acc).catch(() => profile)
      const set = profile?.matches?.[0]?.tft_set
      return {
        ok: true,
        rank: set ? rankFromProfile(profile, set)?.text ?? null : null,
        games: (profile?.matches ?? []).filter((m: any) => SUPPORTED_QUEUES[m.queue_id]).length
      }
    } catch (e) {
      return { ok: false, message: e instanceof MetaTFTError && e.message.startsWith('404') ? 'NOT_FOUND' : 'NETWORK' }
    }
  })

  ipcMain.handle('games:list', () => store.listGames())
  ipcMain.handle('games:get', (_e, id: string) => store.getGame(id))
  ipcMain.handle('games:delete', (_e, id: string) => {
    store.deleteGame(id)
    store.deleteReview(id)
  })
  ipcMain.handle('games:import', () => startJob(async (emit, signal) => ({ cost: null, result: await runImport(emit, signal) })))
  ipcMain.handle('games:addByLink', (_e, link: string) =>
    startJob(async (emit) => {
      const s = store.getSettings()
      const parsed = parseMatchLink(link)
      if (!parsed) throw new Error('BAD_LINK')
      if (!s.account) throw new Error('NO_ACCOUNT')
      emit({ type: 'status', message: 'IMPORT_GAME:1/1' })
      store.saveGame(await buildGameRecord(parsed.matchId, s.account, s.lang))
      const validated = syncFocus(s.lang).validated.map((f) => f.title)
      return { cost: null, result: { added: [parsed.matchId], skipped: 0, rank: null, errors: [], validated } }
    })
  )

  ipcMain.handle('coach:get', () => store.getCoach())
  ipcMain.handle('coach:focusPreview', (_e, id: string) => {
    const g = store.getGame(id)
    return g ? coach.focusResultsFor(g, store.getCoach(), store.getSettings().lang) : []
  })
  ipcMain.handle('coach:debrief', (_e, id: string) => startJob((emit, signal) => coach.debrief(id, emit, signal)))
  ipcMain.handle('coach:assess', () => startJob((emit, signal) => coach.assessment(emit, signal)))
  ipcMain.handle('coach:bilan', () => startJob((emit, signal) => coach.bilan(emit, signal)))

  ipcMain.handle('lessons:list', () => store.getLessons())
  ipcMain.handle('lessons:generate', (_e, id: string) => startJob((emit, signal) => coach.lesson(id, emit, signal)))
  ipcMain.handle('lessons:quizDone', (_e, id: string, score: number) => {
    const l = store.getLessons()[id]
    if (l) store.saveLesson({ ...l, score: Math.max(score, l.score ?? 0), status: score >= 0.6 ? 'done' : l.status })
    return store.getLessons()
  })

  ipcMain.handle('review:get', (_e, id: string) => {
    const r = store.getReview(id)
    if (!r) return null
    const { messages: _m, ...pub } = r
    return pub
  })
  ipcMain.handle('review:send', (_e, id: string, text: string | null) => startJob((emit, signal) => coach.review(id, text, emit, signal)))
  ipcMain.handle('review:reset', (_e, id: string) => store.deleteReview(id))

  ipcMain.handle('job:cancel', (_e, id: string) => running.get(id)?.abort())

  ipcMain.handle('rank:history', () => store.getRankHistory())

  ipcMain.handle('mini:open', () => showMini(true))
  ipcMain.handle('mini:close', () => hideMini())
  ipcMain.handle('mini:openMain', (_e, route: unknown) => showMain(route))

  ipcMain.handle('app:info', () => ({ version: app.getVersion(), dataDir: store.dataDir() }))
  ipcMain.handle('app:openExternal', (_e, url: string) => {
    if (typeof url === 'string' && url.startsWith('https://')) shell.openExternal(url)
  })
  ipcMain.handle('app:openDataDir', () => shell.openPath(store.dataDir()))
  ipcMain.handle('app:wipe', () => {
    hideMini()
    store.wipeAll()
    return store.getSettings()
  })
  ipcMain.handle('update:check', () => checkUpdates())
  ipcMain.handle('update:install', () => {
    quitting = true
    autoUpdater.quitAndInstall()
  })
}

// ----------------------------------------------------------------------------- mises à jour automatiques

let updateState: UpdateState = { status: 'idle' }
const setUpdate = (s: UpdateState) => {
  updateState = s
  send('update:state', s)
}

function checkUpdates(): UpdateState {
  if (!app.isPackaged) return { status: 'none', message: 'DEV' }
  autoUpdater.checkForUpdates().catch((e) => setUpdate({ status: 'error', message: String(e?.message ?? e) }))
  return updateState
}

function setupUpdater(): void {
  if (!app.isPackaged) return
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  // Les versions bêta sont publiées en « pre-release » sur GitHub : seuls ceux qui l'ont choisi les reçoivent.
  autoUpdater.allowPrerelease = store.getSettings().beta
  autoUpdater.on('checking-for-update', () => setUpdate({ status: 'checking' }))
  autoUpdater.on('update-available', (i) => setUpdate({ status: 'downloading', version: i.version, percent: 0 }))
  autoUpdater.on('update-not-available', () => setUpdate({ status: 'none' }))
  autoUpdater.on('download-progress', (p) => setUpdate({ ...updateState, status: 'downloading', percent: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', (i) => setUpdate({ status: 'ready', version: i.version }))
  autoUpdater.on('error', (e) => setUpdate({ status: 'error', message: String(e?.message ?? e) }))
  setTimeout(() => checkUpdates(), 5000)
  setInterval(() => checkUpdates(), 4 * 3600 * 1000)
}

// ----------------------------------------------------------------------------- outils de développement

// TFT_COACH_DATA_DIR : utiliser un autre dossier de données (tests sans toucher aux vraies données).
if (!app.isPackaged && process.env.TFT_COACH_DATA_DIR) app.setPath('userData', process.env.TFT_COACH_DATA_DIR)

/**
 * TFT_COACH_DUMP=<fichier.json> TFT_COACH_ACCOUNT="Pseudo#TAG@euw1" : exporte les parties récentes
 * (vrai code d'import) pour prévisualiser l'interface avec `npm run ui`, puis quitte.
 */
async function dumpFixtures(out: string, account: string): Promise<void> {
  const m = account.match(/^(.+)#([^@]+)@(.+)$/)
  if (!m) throw new Error('TFT_COACH_ACCOUNT attendu sous la forme Pseudo#TAG@region')
  const acc = { name: m[1], tag: m[2], region: m[3] }
  const profile = await fetchProfile(acc)
  const ids = (profile?.matches ?? []).filter((x: any) => SUPPORTED_QUEUES[x.queue_id]).map((x: any) => x.riot_match_id)
  const games = []
  for (const id of ids) {
    games.push(await buildGameRecord(id, acc, 'fr', { profile }))
    console.log(`ok ${id}`)
  }
  const { writeFileSync, mkdirSync } = await import('fs')
  const { dirname } = await import('path')
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, JSON.stringify(games))
  console.log(`${games.length} parties -> ${out}`)
}

// ----------------------------------------------------------------------------- démarrage

if (!app.isPackaged && process.env.TFT_COACH_DUMP) {
  app.whenReady().then(() =>
    dumpFixtures(process.env.TFT_COACH_DUMP!, process.env.TFT_COACH_ACCOUNT ?? '')
      .catch((e) => console.error(e))
      .finally(() => app.quit())
  )
} else if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => showMain())
  app.on('before-quit', () => {
    quitting = true
  })
  app.whenReady().then(async () => {
    app.setAppUserModelId('com.sawmodz.tftcoach')
    registerIpc()
    createWindow()
    setupUpdater()
    const smoke = !app.isPackaged && !!process.env.TFT_COACH_SMOKE
    if (smoke) return
    await createTray().catch((e) => console.error('tray:', e))
    applyLoginItem(store.getSettings())
    syncLeagueWatch(store.getSettings())
    setTimeout(() => {
      // rattrape l'historique des axes (parties importées avant cette version), puis cherche les nouvelles parties
      try {
        syncFocus(store.getSettings().lang)
        mini?.webContents.send('data:changed')
      } catch (e) {
        console.error('syncFocus:', e)
      }
      autoImport()
    }, 8000)
  })
}
