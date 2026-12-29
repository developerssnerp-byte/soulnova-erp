import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import UnifiedAuthGate from './auth/UnifiedAuthGate'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <UnifiedAuthGate>
      <App />
    </UnifiedAuthGate>
  </React.StrictMode>,
)
