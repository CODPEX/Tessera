import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import App from './App'
import { listenForInsetChanges, syncNativeInsets } from './lib/hardwareBack'

syncNativeInsets()
listenForInsetChanges()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
