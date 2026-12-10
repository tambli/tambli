import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles/global.css'
import { setupMobileViewportGuard } from './utils/mobileViewport'
import { initHubEcosystem } from './lib/ecosystem'

// Inicializa a proteção global contra zoom residual de formulários no mobile
setupMobileViewportGuard()
// Conecta o Hub ao barramento em tempo real do ecossistema Tambli (Flow ↔ Hub ↔ Site ↔ Play)
initHubEcosystem()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
