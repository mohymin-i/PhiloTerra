import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './explore/startRandom'
import App from './App.tsx'
import { CrashScreen } from './components/CrashScreen'
import { ErrorBoundary } from './components/ErrorBoundary'
import { startMagnets } from './lib/magnet'
import { startThemeSync } from './theme/applyTheme'

// Before the first render, so the page never flashes the other theme.
startThemeSync()
startMagnets()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary fallback={() => <CrashScreen />}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
