import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Lock, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import './Login.css'

export default function DefinirSenha() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()

  const queryEmail = searchParams.get('email') || ''
  const [email, setEmail] = useState(queryEmail)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (queryEmail) {
      setEmail(queryEmail)
    }
  }, [queryEmail])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorMsg(null)

    if (!password || password.length < 8) {
      setErrorMsg('A senha precisa ter no mínimo 8 caracteres.')
      return
    }

    if (password !== confirmPassword) {
      setErrorMsg('As senhas digitadas não conferem.')
      return
    }

    setLoading(true)
    try {
      // 1. Se já houver sessão ativa do usuário (ex: via link do Supabase com token), atualiza a senha
      if (user) {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
      } else {
        // 2. Se for primeiro acesso do cliente com e-mail conhecido:
        // Tenta cadastrar ou atualizar o usuário com a senha escolhida
        const { error: signUpError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            data: {
              first_access_completed: true
            }
          }
        })

        if (signUpError) {
          // Se já existe no auth (ex: conta Google ou cadastro anterior), tenta login ou envia link de definição de senha
          const { error: signInError } = await supabase.auth.signInWithPassword({
            email: email.trim().toLowerCase(),
            password
          })
          if (signInError) {
            const cleanEmail = email.trim().toLowerCase()
            const { error: resetErr } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
              redirectTo: `${window.location.origin}/redefinir-senha`
            })
            if (resetErr) {
              throw new Error('Esta conta já existe. Utilize "Esqueceu a senha?" ou "Continuar com o Google" no login.')
            }
            setErrorMsg(`Esta conta já existe! Enviamos um link de confirmação para ${cleanEmail}. Abra o e-mail para definir sua nova senha.`)
            setLoading(false)
            return
          }
        }
      }

      setSuccess(true)
      setTimeout(() => {
        navigate('/pedidos', { replace: true })
      }, 1800)
    } catch (err: any) {
      console.warn('[DefinirSenha] Erro ao cadastrar senha:', err)
      setErrorMsg(err?.message || 'Não foi possível salvar a senha. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="identification-page">
      <header className="identification-topbar">
        <Link to="/" className="identification-brand" aria-label="Ir para a página inicial Tambli">
          <img src="/tambli-logo.svg" alt="Tambli" />
        </Link>
      </header>

      <div className="identification-content">
        <button
          type="button"
          className="identification-back"
          onClick={() => navigate('/login')}
        >
          <ArrowLeft size={16} aria-hidden="true" /> Voltar para o login
        </button>

        <h1>Primeiro Acesso</h1>

        <section className="identification-card" aria-labelledby="definir-senha-title">
          {success ? (
            <div style={{ textAlign: 'center', padding: '24px 0' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 64, height: 64, borderRadius: '50%', background: '#F0FDE4', color: '#15803d', marginBottom: 18 }}>
                <CheckCircle2 size={36} />
              </div>
              <h2 style={{ fontSize: 24, fontWeight: 700, color: '#111827', margin: '0 0 8px 0' }}>
                Senha cadastrada com sucesso!
              </h2>
              <p style={{ fontSize: 15, color: '#4b5563', margin: '0 0 24px 0' }}>
                Redirecionando você para a página de pedidos...
              </p>
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <span className="checkout-entry-transition__loader" aria-hidden="true" />
              </div>
            </div>
          ) : (
            <>
              <h2 id="definir-senha-title">Cadastre sua senha</h2>
              <p>
                {email ? (
                  <>Defina sua senha de acesso para a conta <strong>{email}</strong>.</>
                ) : (
                  <>Crie sua senha segura para acompanhar seus pedidos e envios.</>
                )}
              </p>

              {errorMsg && (
                <div className="identification-message" role="alert">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleSubmit}>
                {!queryEmail && (
                  <>
                    <label htmlFor="user-email">E-mail da sua compra</label>
                    <input
                      id="user-email"
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="seu-email@exemplo.com"
                      required
                    />
                  </>
                )}

                <label htmlFor="new-password">Nova Senha</label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="new-password"
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Mínimo de 8 caracteres"
                    autoComplete="new-password"
                    required
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                </div>
                <small>Recomendamos combinar letras, números e caracteres especiais.</small>

                <label htmlFor="confirm-password" style={{ marginTop: 12 }}>Confirme a Nova Senha</label>
                <input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Repita a senha digitada"
                  autoComplete="new-password"
                  required
                />

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, padding: '10px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', color: '#475569', fontSize: 13 }}>
                  <ShieldCheck size={18} color="#0071e3" style={{ flexShrink: 0 }} />
                  <span>Sua senha protege seu histórico de compras e dados cadastrais.</span>
                </div>

                <button
                  className="identification-continue"
                  type="submit"
                  disabled={loading || password.length < 8 || password !== confirmPassword}
                >
                  {loading ? 'Salvando senha...' : 'Cadastrar senha e ir para pedidos'}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  )
}
