import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

interface ProtectedRouteProps {
  children: React.ReactNode
}

/**
 * Componente de guarda para páginas protegidas e nativas TEKNIX.
 * Se o visitante não tiver conta / não estiver autenticado, bloqueia o acesso
 * imediatamente e redireciona para a página oficial de Login (/login?redirect=...).
 */
export default function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div
        style={{
          minHeight: '70vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#f5f5f7',
          padding: '40px 20px',
          boxSizing: 'border-box'
        }}
      >
        <div
          style={{
            width: 32,
            height: 32,
            border: '2.5px solid #d2d2d7',
            borderTopColor: '#000000',
            borderRadius: '50%',
            animation: 'tknSpin 0.7s linear infinite'
          }}
        />
        <p
          style={{
            marginTop: 16,
            fontSize: 13,
            color: '#86868b',
            fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif'
          }}
        >
          Verificando sua conta...
        </p>
        <style>{`@keyframes tknSpin { to { transform: rotate(360deg); } }`}</style>
      </div>
    )
  }

  if (!user) {
    const returnUrl = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?redirect=${returnUrl}`} replace />
  }

  return <>{children}</>
}
