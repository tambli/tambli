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

  // 2. Busca dos dados da sessão quando sessionId muda
  useEffect(() => {
    if (!sessionId) return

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

  // Estado: Sem sessão informada (Launcher / Hub do Play)
  if (!sessionId) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between p-4 sm:p-8">
        <div className="max-w-xl mx-auto w-full my-auto space-y-8 text-center animate-fade-in">
          <div className="flex items-center justify-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center text-white font-extrabold text-lg shadow-sm">
              T
            </div>
            <div className="text-left">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-slate-900 tracking-tight text-xl">tambli</span>
                <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Play
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">Checkout Universal da Tambli</p>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6 text-left">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Infraestrutura Operacional</h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                O Tambli Play aguarda uma sessão ativa via <code className="font-mono bg-slate-100 px-1 py-0.5 rounded text-slate-800">?session=&lt;UUID&gt;</code>.
                Você pode simular abaixo a contratação de módulos da plataforma para testar o fluxo end-to-end de <strong>Platform Billing</strong>:
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => handleCreateTestBilling('link')}
                disabled={!!launchingModule}
                className="w-full flex items-center justify-between p-4 rounded-2xl border border-slate-200 hover:border-emerald-500/50 hover:bg-emerald-50/20 active:scale-[0.99] transition-all group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700 font-bold text-sm">
                    🔗
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                      Contratar Tambli Link
                    </p>
                    <p className="text-xs text-slate-500">Gestão de Pagamentos Rápidos • R$ 49,00/mês</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all" />
              </button>

              <button
                type="button"
                onClick={() => handleCreateTestBilling('agenda')}
                disabled={!!launchingModule}
                className="w-full flex items-center justify-between p-4 rounded-2xl border border-slate-200 hover:border-emerald-500/50 hover:bg-emerald-50/20 active:scale-[0.99] transition-all group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-sm">
                    📅
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                      Contratar Tambli Agenda
                    </p>
                    <p className="text-xs text-slate-500">Agendamentos Inteligentes • R$ 89,00/mês</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
              </button>

              <button
                type="button"
                onClick={() => handleCreateTestBilling('loja')}
                disabled={!!launchingModule}
                className="w-full flex items-center justify-between p-4 rounded-2xl border border-slate-200 hover:border-emerald-500/50 hover:bg-emerald-50/20 active:scale-[0.99] transition-all group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-purple-100 flex items-center justify-center text-purple-700 font-bold text-sm">
                    🛍️
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-bold text-slate-900 group-hover:text-purple-700 transition-colors">
                      Contratar Tambli Loja
                    </p>
                    <p className="text-xs text-slate-500">E-commerce Completo • R$ 129,00/mês</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-purple-600 group-hover:translate-x-0.5 transition-all" />
              </button>
            </div>
          </div>

          <SecurityBadge />
        </div>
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
