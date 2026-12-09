import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthGate } from './auth/AuthGate'
import { AuthProvider } from './auth/AuthProvider'
import App from './App'
import { registerShareTarget } from './lib/sharedInbox'
import { followVisualViewport } from './lib/viewport'
import { applyTheme, readChoice } from './lib/theme'
import './index.css'

registerShareTarget()
followVisualViewport()
applyTheme(readChoice())

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <AuthGate>
          <App />
        </AuthGate>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
)
