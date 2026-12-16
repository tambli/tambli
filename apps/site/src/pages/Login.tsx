import { Editable } from '../components/page-widgets/PageWidgets'
import React, { useState, useEffect } from 'react'
import { CheckCircle2, Eye, EyeOff, Mail, Sparkles } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { sendAccountPasswordSetupEmail } from '../services/checkoutEmail'
import './Login.css'

export default function Login({ customTitle }: { onGuestContinue?: () => void; customTitle?: string }) {
  const { signIn, signInWithGoogle, user } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const redirectTarget = searchParams.get('redirect') || '/conta'

  const [step, setStep] = useState<'identify' | 'password' | 'first_access'>('identify')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [resendStatus, setResendStatus] = useState<string | null>(null)
  const [customerName, setCustomerName] = useState('')

  // Se já estiver logado, redireciona para o destino
  useEffect(() => {
    if (user) {
      navigate(redirectTarget, { replace: true })
    }
  }, [user, navigate, redirectTarget])

  // Trata erro de retorno do provedor OAuth se houver na URL ou em sessionStorage
  useEffect(() => {
    const sessionError = sessionStorage.getItem('auth_error')
    if (sessionError) {
      setErrorMsg(sessionError)
      sessionStorage.removeItem('auth_error')
      return
    }

    const errorDescription = searchParams.get('error_description') || searchParams.get('error')
    if (errorDescription) {
      if (errorDescription.includes('Unable to exchange external code')) {
        setErrorMsg('Falha na validação das chaves do Google com o Supabase. Verifique o Client ID e Secret.')
      } else {
        setErrorMsg('Não foi possível autenticar com o Google. Tente novamente.')
      }
    }
  }, [searchParams])

  const email = identifier.trim().toLowerCase()
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  const digits = identifier.replace(/\D/g, '')
  const isDocument = digits.length === 11 || digits.length === 14

  async function handleIdentify(event: React.FormEvent) {
    event.preventDefault()
    setErrorMsg(null)
    if (isDocument) {
      return navigate(`/cadastro?document=${encodeURIComponent(digits)}&redirect=${encodeURIComponent(redirectTarget)}`)
    }
    if (!isEmail) {
      return setErrorMsg('Informe um e-mail válido, CPF ou CNPJ.')
    }

    setLoading(true)
    try {
      // 1. Busca dados do cliente nas compras/pedidos
      const [{ data: custData }, { data: orderData }] = await Promise.all([
        supabase.from('customers').select('id, name, email').eq('email', email).maybeSingle(),
        supabase.from('store_orders').select('id, customer_name, customer_email').eq('customer_email', email).limit(1)
      ])

      const foundName = custData?.name || orderData?.[0]?.customer_name || ''
      setCustomerName(foundName)

      // 2. Se o cliente comprou e ainda não tem senha ativa (ou é primeiro acesso)
      // Dispara o e-mail de primeiro acesso e mostra a tela de boas-vindas
      const isStoreCustomer = Boolean(custData || (orderData && orderData.length > 0))

      if (isStoreCustomer) {
        // Envia e-mail de primeiro acesso para definir senha
        void sendAccountPasswordSetupEmail({
          customerEmail: email,
          customerName: foundName,
          setupUrl: `${window.location.origin}/definir-senha?email=${encodeURIComponent(email)}`
        })
        setStep('first_access')
      } else {
        // Cliente padrão com senha cadastrada previamente
        setStep('password')
      }
    } catch (err) {
      console.warn('[Login] Verificação de e-mail:', err)
      setStep('password')
    } finally {
      setLoading(false)
    }
  }

  async function handleResendSetupEmail() {
    setResendStatus('Enviando...')
    try {
      await sendAccountPasswordSetupEmail({
        customerEmail: email,
        customerName,
        setupUrl: `${window.location.origin}/definir-senha?email=${encodeURIComponent(email)}`
      })
      setResendStatus('E-mail reenviado com sucesso!')
      setTimeout(() => setResendStatus(null), 4000)
    } catch {
      setResendStatus('Não foi possível reenviar. Tente novamente em instantes.')
    }
  }

  async function handleSignIn(event: React.FormEvent) {
    event.preventDefault()
    if (!password) return setErrorMsg('Informe sua senha para continuar.')
    setErrorMsg(null)
    setLoading(true)
    try {
      const result = await signIn(email, password)
      if (result.error) {
        const errLower = result.error.toLowerCase()
        if (errLower.includes('email not confirmed')) {
          setErrorMsg('Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada ou clique em "Esqueceu a senha?".')
        } else {
          setErrorMsg('Senha incorreta ou conta criada com Google. Tente "Continuar com o Google" abaixo ou clique em "Esqueceu a senha?".')
        }
        setLoading(false)
        return
      }
      navigate(redirectTarget, { replace: true })
    } catch {
      setErrorMsg('Não foi possível entrar. Confira seus dados e tente novamente.')
      setLoading(false)
    }
  }

  async function handleGoogleSignIn() {
    setErrorMsg(null)
    setGoogleLoading(true)
    try {
      const result = await signInWithGoogle(redirectTarget)
      if (result.error) {
        setErrorMsg('O login com Google não está disponível no momento. Tente com e-mail e senha.')
        setGoogleLoading(false)
      }
    } catch {
      setErrorMsg('O login com Google não está disponível no momento.')
      setGoogleLoading(false)
    }
  }

  return (
    <main className="identification-page">
      {(loading || googleLoading) && (
        <div className="tkn-login-loading-overlay" role="status" aria-live="polite" aria-label="Carregando">
          <div className="tkn-login-loading-ring" aria-hidden="true" />
        </div>
      )}
      <header className="identification-topbar">
        <button type="button" className="identification-brand" onClick={() => navigate('/')} aria-label="Ir para a página inicial">
          <Editable as="img" widgetId="login-1" src="/tambli-logo-azul.svg" alt="Tambli" />
        </button>
      </header>
      <div className="identification-content">
        <button type="button" className="identification-mobile-brand" onClick={() => navigate('/')} aria-label="Ir para a página inicial">
          <img src="/tambli-logo-azul.svg" alt="Tambli" />
        </button>
        <Editable content={{}} as="section" widgetId="login-3" className="identification-card" aria-labelledby="identification-form-title" style={{ marginTop: 36 }}>
          {step === 'identify' && (
            <>
              <Editable content={{}} as="h2" widgetId="login-4" id="identification-form-title" style={{ marginBottom: 24 }}>Entre ou cadastre-se</Editable>
              {errorMsg && <div className="identification-message" role="alert">{errorMsg}</div>}
              <form onSubmit={handleIdentify}>
                <label htmlFor="identifier">CPF, CNPJ ou e-mail</label>
                <input
                  id="identifier"
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  placeholder="CPF, CNPJ ou e-mail"
                  autoComplete="username"
                  autoFocus
                />
                <button className="identification-continue" type="submit" disabled={!identifier.trim() || loading}>
                  {loading ? 'Verificando…' : 'Continuar'}
                </button>
              </form>
              <div className="identification-divider"><span>ou</span></div>
              <button type="button" className="identification-google" onClick={handleGoogleSignIn} disabled={googleLoading || loading}>
                <svg className="identification-google-logo" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5a4.7 4.7 0 0 1-2 3.1v2.5h3.3c1.9-1.8 3-4.3 3-7.4Z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.5c-.9.6-2.1 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1H3v2.6A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3A10 10 0 0 0 3 16.6L6.4 14Z"/><path fill="#EA4335" d="M12 5.9c1.5 0 2.9.5 4 1.6l3-3A10 10 0 0 0 3 7.4L6.4 10C7.2 7.6 9.4 5.9 12 5.9Z"/></svg>
                {googleLoading ? 'Conectando com o Google…' : 'Continuar com o Google'}
              </button>
              <div style={{ marginTop: 24, textAlign: 'center', fontSize: 14, color: '#626a76' }}>
                Ainda não tem conta?{' '}
                <button
                  type="button"
                  onClick={() => {
                    const emailParam = identifier.includes('@') ? `email=${encodeURIComponent(identifier.trim())}&` : ''
                    navigate(`/cadastro?${emailParam}redirect=${encodeURIComponent(redirectTarget)}`)
                  }}
                  style={{ border: 0, background: 'none', padding: 0, color: '#2454e8', fontWeight: 600, fontSize: 14, cursor: 'pointer', textDecoration: 'none' }}
                >
                  Criar conta
                </button>
              </div>
            </>
          )}

          {step === 'first_access' && (
            <div style={{ display: 'grid', gap: 16, textAlign: 'center' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 60, height: 60, borderRadius: '50%', background: '#F0FDE4', color: '#15803d', margin: '0 auto 6px' }}>
                <Sparkles size={30} />
              </div>
              <h2 style={{ fontSize: 24, fontWeight: 700, color: '#111827', margin: 0 }}>
                Primeiro Acesso Identificado!
              </h2>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '16px 18px', textAlign: 'left', color: '#334155', fontSize: 14, lineHeight: 1.6 }}>
                <p style={{ margin: '0 0 10px 0' }}>
                  Olá{customerName ? ` ${customerName.split(' ')[0]}` : ''}! Você vai receber um e-mail para cadastrar a sua senha em <strong>{email}</strong>.
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#0f766e', fontWeight: 600 }}>
                  <Mail size={18} />
                  <span>Enviamos o link de ativação da sua conta.</span>
                </div>
              </div>

              {resendStatus && (
                <div style={{ fontSize: 13, color: '#15803d', fontWeight: 600 }}>
                  {resendStatus}
                </div>
              )}

              <button
                className="identification-continue"
                type="button"
                onClick={() => navigate(`/definir-senha?email=${encodeURIComponent(email)}`)}
                style={{ marginTop: 8 }}
              >
                Cadastrar Minha Senha Agora →
              </button>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12 }}>
                <button
                  type="button"
                  className="identification-text-link"
                  onClick={handleResendSetupEmail}
                  style={{ margin: 0 }}
                >
                  Reenviar e-mail
                </button>
                <button
                  type="button"
                  className="identification-text-link"
                  onClick={() => setStep('password')}
                  style={{ margin: 0 }}
                >
                  Já tenho uma senha
                </button>
              </div>
            </div>
          )}

          {step === 'password' && (
            <form onSubmit={handleSignIn}>
              <Editable content={{}} as="h2" widgetId="login-4" id="identification-form-title">Digite sua senha</Editable>
              <Editable content={{}} as="p" widgetId="login-5" style={{ color: '#151922' }}>Entre com a senha da conta <strong style={{ color: '#6b7280', fontWeight: 500 }}>{email}</strong>.</Editable>
              {errorMsg && <div className="identification-message" role="alert">{errorMsg}</div>}
              <label htmlFor="password">Senha</label>
              <div className="identification-password-wrap">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  autoFocus
                />
                <button className="identification-password-toggle" type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}>
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <button className="identification-continue" type="submit" disabled={!password || loading}>
                {loading ? 'Entrando...' : 'Entrar'}
              </button>
              <div className="identification-login-actions" style={{ display: 'flex', justifyContent: 'space-between', width: '100%', marginTop: 14 }}>
                <button type="button" className="identification-text-link" onClick={() => navigate(`/password${email ? `?email=${encodeURIComponent(email)}` : ''}`)}>
                  Esqueceu a senha?
                </button>
                <button
                  type="button"
                  className="identification-text-link"
                  style={{ fontSize: 13 }}
                  onClick={() => navigate(`/definir-senha?email=${encodeURIComponent(email)}`)}
                >
                  Primeiro acesso? <span style={{ color: '#1D5EFF', fontWeight: 700 }}>Cadastre sua senha</span>
                </button>
              </div>
              <div className="identification-divider"><span>ou</span></div>
              <button type="button" className="identification-google" onClick={handleGoogleSignIn} disabled={googleLoading || loading}>
                <svg className="identification-google-logo" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5a4.7 4.7 0 0 1-2 3.1v2.5h3.3c1.9-1.8 3-4.3 3-7.4Z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.5c-.9.6-2.1 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1H3v2.6A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3A10 10 0 0 0 3 16.6L6.4 14Z"/><path fill="#EA4335" d="M12 5.9c1.5 0 2.9.5 4 1.6l3-3A10 10 0 0 0 3 7.4L6.4 10C7.2 7.6 9.4 5.9 12 5.9Z"/></svg>
                {googleLoading ? 'Conectando com o Google…' : 'Continuar com o Google'}
              </button>
            </form>
          )}
        </Editable>
      </div>
    </main>
  )
}
