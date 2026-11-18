import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fredoka'
import { initAnalytics } from './analytics'
import { initUpdates } from './pwa'
import App from './App'
import { StoreProvider } from './state/store'
import './index.css'

initAnalytics()
initUpdates()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <App />
    </StoreProvider>
  </StrictMode>,
)
