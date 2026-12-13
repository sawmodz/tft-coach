/**
 * Détecte le client LoL et les parties en cours, en regardant simplement les processus Windows
 * (aucune connexion au client, aucun identifiant lu).
 */
import { execFile } from 'child_process'

export interface LeagueState {
  /** le client LoL (lobby, file d'attente) est ouvert */
  client: boolean
  /** une partie est en cours (le jeu lui-même tourne) */
  game: boolean
}

const CLIENT = 'leagueclientux.exe'
const GAME = 'league of legends.exe'

/** Noms des processus en cours, en minuscules (vide hors de Windows ou en cas d'erreur). */
function processNames(): Promise<Set<string>> {
  if (process.platform !== 'win32') return Promise.resolve(new Set())
  return new Promise((resolve) => {
    execFile('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
      if (err) return resolve(new Set())
      const names = new Set<string>()
      for (const line of stdout.split(/\r?\n/)) {
        const m = line.match(/^"([^"]+)"/)
        if (m) names.add(m[1].toLowerCase())
      }
      resolve(names)
    })
  })
}

export async function leagueState(): Promise<LeagueState> {
  const names = await processNames()
  return { client: names.has(CLIENT), game: names.has(GAME) }
}

/** Appelle `onChange` à chaque changement d'état (vérifié toutes les `everyMs`). Renvoie la fonction d'arrêt. */
export function watchLeague(onChange: (now: LeagueState, before: LeagueState) => void, everyMs = 10_000): () => void {
  let before: LeagueState = { client: false, game: false }
  let stopped = false
  let timer: NodeJS.Timeout | null = null
  const tick = async () => {
    const now = await leagueState()
    if (stopped) return
    if (now.client !== before.client || now.game !== before.game) {
      const prev = before
      before = now
      onChange(now, prev)
    }
    timer = setTimeout(tick, everyMs)
  }
  tick()
  return () => {
    stopped = true
    if (timer) clearTimeout(timer)
  }
}
