import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { initPlayEcosystem } from './lib/ecosystem'

// Conecta o Play ao barramento em tempo real do ecossistema Tambli (Flow ↔ Hub ↔ Site ↔ Play)
initPlayEcosystem()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
