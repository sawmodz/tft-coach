// Aperçu de l'interface dans un navigateur, avec une fausse API (aucune clé ni Electron nécessaires).
// Usage : npm run ui   puis ouvrir http://localhost:5199
// Ajoute #onboarding ou #fresh à l'URL pour voir le premier lancement.
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createServer } from 'vite'

const root = resolve(fileURLToPath(import.meta.url), '../..')
const server = await createServer({
  configFile: false,
  root: resolve(root, 'src/renderer'),
  publicDir: resolve(root, 'dev-fixtures-public'),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@renderer': resolve(root, 'src/renderer/src'),
      '@shared': resolve(root, 'src/shared')
    }
  },
  server: { port: 5199, strictPort: true, host: '127.0.0.1' }
})
await server.listen()
server.printUrls()
