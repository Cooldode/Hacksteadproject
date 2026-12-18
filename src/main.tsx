import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.tsx'

// Service worker: caches the app shell so the app opens with no connection.
// Browsers only allow service workers on HTTPS or localhost; on a LAN test URL
// the app still works, just without offline caching.
if (window.isSecureContext && 'serviceWorker' in navigator) registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
