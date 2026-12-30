import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { startAppNotifications } from './services/appNotifications'

// Opened from the Home Screen or as the Android app, where a stray pinch must not zoom the page (see index.css).
if ((navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) {
  document.documentElement.classList.add('ab-installed')
}

startAppNotifications()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Gives the site a proper offline screen, which the Android app also needs.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
