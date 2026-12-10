import { Component, type ReactNode, type ErrorInfo } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    error: null,
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary capturou erro no SITE Tambli:', error, errorInfo)
  }

  handleHardReset = () => {
    try {
      sessionStorage.clear()
    } catch {
      // Ignora erro de storage
    }
    window.location.href = '/'
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          onClick={this.handleHardReset}
          title="Clique para voltar para o início"
          style={{
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100vh',
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#ffffff',
            margin: 0,
            padding: 0,
            overflow: 'hidden',
            zIndex: 999999,
            cursor: 'pointer'
          }}
        >
          <img
            src="/erro-404-tambli.gif"
            alt="Tambli"
            style={{
              width: '100%',
              height: '100%',
              maxWidth: '100vw',
              maxHeight: '100vh',
              objectFit: 'contain',
              display: 'block'
            }}
          />
        </div>
      )
    }

    return this.props.children
  }
}
