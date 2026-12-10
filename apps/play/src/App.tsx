import React, { useState, useEffect } from 'react'
import { PlayHeader } from './components/PlayHeader'
import { OrderSummary } from './components/OrderSummary'
import { PixPayment } from './components/PixPayment'
import { CreditCardPayment } from './components/CreditCardPayment'
import { PaymentStatusView } from './components/PaymentStatusView'
import { SecurityBadge } from './components/SecurityBadge'
import { PlayCheckoutSession, PaymentStatus } from './types/play'
import { playSessionService, supabase } from './services/playSessionService'
import { QrCode, CreditCard, Loader2, AlertCircle, Sparkles, ArrowRight, ShieldCheck } from 'lucide-react'

export const App: React.FC = () => {
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [session, setSession] = useState<PlayCheckoutSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedMethod, setSelectedMethod] = useState<'pix' | 'credit_card'>('pix')
  const [isConfirming, setIsConfirming] = useState(false)
  const [launchingModule, setLaunchingModule] = useState<string | null>(null)

  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/'
  const search = typeof window !== 'undefined' ? window.location.search : ''
  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  const siteBaseUrl = isLocalHost ? 'http://localhost:5173' : 'https://tambli.com.br'

  // Redireciona raiz pura do Play (/) para a Home do Site; remove /checkout se vier na URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (!params.get('session') && (window.location.pathname === '/' || window.location.pathname === '')) {
      window.location.replace(`${siteBaseUrl}/`)
      return
    }
    if (window.location.pathname.startsWith('/checkout')) {
      const stripped = window.location.pathname.replace(/^\/checkout\/?/, '/')
      window.location.replace(`${stripped || '/'}${window.location.search}`)
    }
  }, [siteBaseUrl])

  // Qualquer rota no domínio Play (ex: /TK-SERRA-CIRC, /907428295, etc.) renderiza o Checkout oficial 1:1 sem "/checkout" na URL
  if (pathname !== '/' && pathname !== '' && !pathname.startsWith('/checkout')) {
    return (
      <iframe
        src={`${siteBaseUrl}/checkout${pathname}${search}`}
        title="Tambli Play — Checkout"
        style={{ width: '100vw', height: '100vh', border: 'none', display: 'block' }}
      />
    )
  }

  // 1. Resolução do sessionId via Query String
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const sId = params.get('session')
    if (sId) {
      setSessionId(sId)
    } else {
      setLoading(false)
    }
  }, [])

  // 2. Busca dos dados da sessão quando sessionId muda (ignora sessões diretas /checkout/:sku)
  useEffect(() => {
    if (!sessionId || sessionId.startsWith('direct-')) return

    let isMounted = true

    async function loadSession() {
      if (!sessionId) return
      setLoading(true)
      setError(null)
      const res = await playSessionService.getSessionDetails(sessionId)
      if (!isMounted) return

      if (res.error || !res.session) {
        setError(res.error || 'Sessão de pagamento não encontrada')
      } else {
        setSession(res.session)
      }
      setLoading(false)
    }

    loadSession()

    // 3. Ouvinte em tempo real para liquidação atômica (Supabase Realtime)
    const channel = supabase
      .channel(`checkout_session_${sessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'checkout_sessions',
          filter: `id=eq.${sessionId}`
        },
        payload => {
          const updated = payload.new as any
          if (updated && updated.payment_status) {
            setSession(prev => (prev ? { ...prev, payment_status: updated.payment_status } : null))
          }
        }
      )
      .subscribe()

    return () => {
      isMounted = false
      supabase.removeChannel(channel)
    }
  }, [sessionId])

  // Confirmação de pagamento segura (aciona RPC no banco)
  const handleConfirmPayment = async () => {
    if (!session) return
    setIsConfirming(true)
    const res = await playSessionService.confirmPayment(session.id, 'mercadopago')
    setIsConfirming(false)

    if (res.success) {
      setSession(prev => (prev ? { ...prev, payment_status: 'paid' } : null))
    } else {
      alert(`Falha ao confirmar pagamento: ${res.error}`)
    }
  }

  // Criar sessão de teste (para validação do fluxo SaaS)
  const handleCreateTestBilling = async (moduleKey: string) => {
    setLaunchingModule(moduleKey)
    // Busca a primeira empresa existente no banco para teste
    const { data: businesses } = await supabase.from('businesses').select('id').limit(1)
    const bizId = businesses && businesses[0] ? businesses[0].id : '00000000-0000-0000-0000-000000000001'

    const res = await playSessionService.createPlatformBillingSession({
      businessId: bizId,
      moduleKey,
      planType: 'monthly',
      customerSnapshot: {
        name: 'Comerciante Exemplo',
        email: 'comerciante@tambli.com.br'
      }
    })

    setLaunchingModule(null)
    if (res.success && res.sessionId) {
      window.location.search = `?session=${res.sessionId}`
    } else {
      alert(`Erro ao iniciar sessão: ${res.error}`)
    }
  }

  // Estado: Sem sessão/produto informado — Checkout Oficial Tambli Play (aguardando pedido da loja)
  if (!sessionId) {
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    const siteHome = isLocal ? 'http://localhost:5173/' : 'https://tambli.com.br/'
    const siteCart = isLocal ? 'http://localhost:5173/sacola' : 'https://tambli.com.br/sacola'

    return (
      <div className="min-h-screen bg-[#f5f5f7] flex flex-col justify-between">
        <header className="bg-white border-b border-slate-200/80 px-6 py-4">
          <div className="max-w-5xl mx-auto flex items-center justify-between">
            <a href={siteHome} className="flex items-center gap-2 text-slate-900 no-underline">
              <span className="font-extrabold tracking-tight text-xl">Tambli</span>
              <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D5EFF] border border-[#BFDBFE]">
                Play
              </span>
            </a>
            <span className="text-xs text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#1D5EFF]" />
              Checkout Seguro
            </span>
          </div>
        </header>

        <main className="max-w-md mx-auto w-full px-4 py-16 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-[#EFF6FF] text-[#1D5EFF] flex items-center justify-center mx-auto">
            <QrCode className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Sua sacola está vazia</h1>
            <p className="text-sm text-slate-500 leading-relaxed">
              Adicione um produto na loja Tambli para finalizar seu pagamento aqui no <strong>Tambli Play</strong>.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <a
              href={siteHome}
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#1D5EFF] hover:bg-[#1547D4] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2"
            >
              <span>Explorar produtos</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href={siteCart}
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-sm font-semibold transition-colors"
            >
              Ver minha sacola
            </a>
          </div>
        </main>

        <SecurityBadge />
      </div>
    )
  }

  // Estado: Carregamento
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-4">
        <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
        <p className="text-xs text-slate-500 mt-3 font-medium">Carregando sessão segura...</p>
      </div>
    )
  }

  // Estado: Erro / Não encontrado
  if (error || !session) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between p-4 sm:p-8">
        <div className="max-w-md mx-auto my-auto text-center space-y-4 animate-fade-in">
          <div className="w-14 h-14 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Sessão Não Disponível</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            {error === 'SESSION_EXPIRED'
              ? 'Esta sessão de pagamento atingiu o limite de expiração.'
              : 'Não foi possível localizar as informações para esta cobrança.'}
          </p>
          <a
            href="/"
            className="inline-block px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold hover:bg-slate-800 transition-colors"
          >
            Voltar ao Início
          </a>
        </div>
        <SecurityBadge />
      </div>
    )
  }

  // Estado: Já pago ou expirado
  if (session.payment_status === 'paid' || session.payment_status === 'expired' || session.payment_status === 'failed') {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between">
        <PlayHeader billingContext={session.billing_context} business={session.business} />
        <main className="max-w-4xl mx-auto px-4 py-10 w-full">
          <PaymentStatusView
            status={session.payment_status as 'paid' | 'expired' | 'failed'}
            session={session}
            onRetry={() => setSession(prev => (prev ? { ...prev, payment_status: 'pending' } : null))}
          />
        </main>
        <SecurityBadge />
      </div>
    )
  }

  // Estado Padrão: Checkout Ativo (Seleção de Método + Resumo)
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between">
      <PlayHeader billingContext={session.billing_context} business={session.business} />

      <main className="max-w-4xl mx-auto px-4 py-8 w-full">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Coluna Principal: Métodos de Pagamento */}
          <div className="md:col-span-7 space-y-6">
            {/* Seletor de Método de Pagamento */}
            <div className="bg-white rounded-2xl border border-slate-200 p-2 grid grid-cols-2 gap-2 shadow-sm">
              <button
                type="button"
                onClick={() => setSelectedMethod('pix')}
                className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs font-bold transition-all ${
                  selectedMethod === 'pix'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <QrCode className="w-4 h-4 text-emerald-400" />
                <span>Pix Instantâneo</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedMethod('credit_card')}
                className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs font-bold transition-all ${
                  selectedMethod === 'credit_card'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <CreditCard className="w-4 h-4 text-emerald-400" />
                <span>Cartão de Crédito</span>
              </button>
            </div>

            {/* Conteúdo do Método Selecionado */}
            {selectedMethod === 'pix' ? (
              <PixPayment
                session={session}
                onPaymentConfirmed={handleConfirmPayment}
                onSimulateWebhook={handleConfirmPayment}
                isConfirming={isConfirming}
              />
            ) : (
              <CreditCardPayment
                session={session}
                onPaymentConfirmed={handleConfirmPayment}
                isConfirming={isConfirming}
              />
            )}
          </div>

          {/* Coluna Lateral: Resumo do Pedido */}
          <div className="md:col-span-5 sticky top-20">
            <OrderSummary session={session} />
          </div>
        </div>
      </main>

      <SecurityBadge />
    </div>
  )
}
export default App
