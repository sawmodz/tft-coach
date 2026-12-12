import { app, BrowserWindow, ipcMain, shell } from 'electron'
import electronUpdater from 'electron-updater'
import { join } from 'path'
import type { AccountCheck, CoachEventBody, ImportResult, RiotAccount, Settings, UpdateState } from '@shared/types'
import * as coach from './coach'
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
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  win.on('ready-to-show', () => win?.show())
  // TFT_COACH_SMOKE=<fichier.png> (dev) : capture la fenêtre une fois chargée, puis quitte.
  const smoke = !app.isPackaged ? process.env.TFT_COACH_SMOKE : undefined
  if (smoke) {
    const capture = () =>
      setTimeout(async () => {
        const img = await win!.webContents.capturePage()
        const { writeFileSync } = await import('fs')
        writeFileSync(smoke, img.toPNG())
        console.log(`capture -> ${smoke}`)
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
  // Les liens externes s'ouvrent dans le navigateur, jamais dans l'app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('http://localhost') && !url.startsWith('file://')) e.preventDefault()
  })
  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

const send = (channel: string, payload: unknown) => win?.webContents.send(channel, payload)

// ----------------------------------------------------------------------------- jobs (streaming vers l'interface)

let jobSeq = 0
type JobOutput = number | { cost: number | null; result: unknown } | void
function startJob(fn: (emit: (e: CoachEventBody) => void) => Promise<JobOutput>): string {
  const jobId = `job${++jobSeq}`
  const emit = (e: CoachEventBody) => send('coach:event', { ...e, jobId })
  fn(emit)
    .then((out) =>
      emit(typeof out === 'object' && out ? { type: 'done', ...out } : { type: 'done', cost: typeof out === 'number' ? out : null })
    )
    .catch((err) => emit({ type: 'error', ...coach.errorCode(err) }))
  return jobId
}

// ----------------------------------------------------------------------------- import des parties

async function importGames(emit: (e: CoachEventBody) => void): Promise<ImportResult> {
  const s = store.getSettings()
  if (!s.account) throw new Error('NO_ACCOUNT')
  emit({ type: 'status', message: 'IMPORT_PROFILE' })
  await refreshProfile(s.account)
  const profile = await fetchProfile(s.account)
  const matches: any[] = (profile?.matches ?? []).filter((m: any) => SUPPORTED_QUEUES[m.queue_id])
  const set = matches[0]?.tft_set ?? profile?.matches?.[0]?.tft_set
  const rank = set ? rankFromProfile(profile, set) : null
  if (set) store.addRankSnapshots([...rankHistoryFromProfile(profile, set), ...(rank ? [rank] : [])])

  const todo = matches.filter((m) => !store.hasGame(m.riot_match_id)).reverse()
  const result: ImportResult = { added: [], skipped: matches.length - todo.length, rank, errors: [] }
  for (const [i, m] of todo.entries()) {
    emit({ type: 'status', message: `IMPORT_GAME:${i + 1}/${todo.length}` })
    try {
      store.saveGame(await buildGameRecord(m.riot_match_id, s.account, s.lang, { profile }))
      result.added.push(m.riot_match_id)
    } catch (e) {
      result.errors.push(`${m.riot_match_id}: ${(e as Error).message}`)
    }
  }
  return result
}

// ----------------------------------------------------------------------------- IPC

function registerIpc(): void {
  ipcMain.handle('settings:get', () => store.getSettings())
  ipcMain.handle('settings:set', (_e, patch: Partial<Settings>) => {
    const { hasApiKey: _drop, ...clean } = patch
    return store.saveSettings(clean)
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
  ipcMain.handle('games:import', () => startJob(async (emit) => ({ cost: null, result: await importGames(emit) })))
  ipcMain.handle('games:addByLink', (_e, link: string) =>
    startJob(async (emit) => {
      const s = store.getSettings()
      const parsed = parseMatchLink(link)
      if (!parsed) throw new Error('BAD_LINK')
      if (!s.account) throw new Error('NO_ACCOUNT')
      emit({ type: 'status', message: 'IMPORT_GAME:1/1' })
      store.saveGame(await buildGameRecord(parsed.matchId, s.account, s.lang))
      return { cost: null, result: { added: [parsed.matchId], skipped: 0, rank: null, errors: [] } }
    })
  )

  ipcMain.handle('coach:get', () => store.getCoach())
  ipcMain.handle('coach:focusPreview', (_e, id: string) => {
    const g = store.getGame(id)
    return g ? coach.focusResultsFor(g, store.getCoach(), store.getSettings().lang) : []
  })
  ipcMain.handle('coach:debrief', (_e, id: string) => startJob((emit) => coach.debrief(id, emit)))
  ipcMain.handle('coach:assess', () => startJob((emit) => coach.assessment(emit)))
  ipcMain.handle('coach:bilan', () => startJob((emit) => coach.bilan(emit)))

  ipcMain.handle('lessons:list', () => store.getLessons())
  ipcMain.handle('lessons:generate', (_e, id: string) => startJob((emit) => coach.lesson(id, emit)))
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
  ipcMain.handle('review:send', (_e, id: string, text: string | null) => startJob((emit) => coach.review(id, text, emit)))
  ipcMain.handle('review:reset', (_e, id: string) => store.deleteReview(id))

  ipcMain.handle('rank:history', () => store.getRankHistory())

  ipcMain.handle('app:info', () => ({ version: app.getVersion(), dataDir: store.dataDir(), model: coach.MODEL }))
  ipcMain.handle('app:openExternal', (_e, url: string) => {
    if (typeof url === 'string' && url.startsWith('https://')) shell.openExternal(url)
  })
  ipcMain.handle('app:openDataDir', () => shell.openPath(store.dataDir()))
  ipcMain.handle('app:wipe', () => {
    store.wipeAll()
    return store.getSettings()
  })
  ipcMain.handle('update:check', () => checkUpdates())
  ipcMain.handle('update:install', () => autoUpdater.quitAndInstall())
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
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
  app.whenReady().then(() => {
    app.setAppUserModelId('com.sawmodz.tftcoach')
    registerIpc()
    createWindow()
    setupUpdater()
  })
  app.on('window-all-closed', () => app.quit())
}
