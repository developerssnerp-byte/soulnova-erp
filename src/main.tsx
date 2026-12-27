import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import AuthenticatedRoleGate from './auth/AuthenticatedRoleGate'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthenticatedRoleGate>
      <App />
    </AuthenticatedRoleGate>
  </React.StrictMode>,
)
