import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { MiniApp } from './pages/Mini'
import './styles.css'

async function boot() {
  // Hors d'Electron (aperçu de l'interface dans un navigateur), on branche une fausse API.
  if (!window.api && import.meta.env.DEV) {
    const { installMockApi } = await import('./dev/mockApi')
    await installMockApi()
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {location.hash === '#mini' ? <MiniApp /> : <App />}
    </StrictMode>
  )
}

boot()
