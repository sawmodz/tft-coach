/**
 * Remplace le module `electron` dans les tests : un dossier de données temporaire, rien d'autre.
 * Usage : vi.mock('electron', () => import('../test/electron'))
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'tft-coach-test-'))

export const app = { getPath: () => dir }
export const safeStorage = {}
export default { app, safeStorage }
