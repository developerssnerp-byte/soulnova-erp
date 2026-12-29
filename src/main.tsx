import React from 'react'
import ReactDOM from 'react-dom/client'
import RoleGate from './auth/RoleGate'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RoleGate />
  </React.StrictMode>,
)
