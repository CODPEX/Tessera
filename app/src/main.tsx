import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import App from './App'
import { LanguageProvider } from './lib/i18n'
import { listenForInsetChanges, syncNativeInsets } from './lib/hardwareBack'

syncNativeInsets()
listenForInsetChanges()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider><App /></LanguageProvider>
  </StrictMode>,
)
