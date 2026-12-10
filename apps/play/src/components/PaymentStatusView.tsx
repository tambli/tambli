import React, { useEffect, useState } from 'react'
import { CheckCircle, AlertTriangle, XCircle, ArrowRight, Sparkles, Store, ShieldCheck } from 'lucide-react'
import { PlayCheckoutSession } from '../types/play'
import { playEcosystemBus } from '../lib/ecosystem'

interface PaymentStatusViewProps {
  status: 'paid' | 'expired' | 'failed'
  session: PlayCheckoutSession
  onRetry?: () => void
}

export const PaymentStatusView: React.FC<PaymentStatusViewProps> = ({
  status,
  session,
  onRetry
}) => {
  const isPlatformBilling = session.billing_context === 'platform_billing'
  const [countdown, setCountdown] = useState(5)

  // Determinar URL de redirecionamento segura
  const getDestinationUrl = () => {
    if (session.success_url) return session.success_url
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    return isLocal ? 'http://localhost:5173/' : '/'
  }

  // Redirecionamento automático pós-aprovação + notificação em tempo real ao ecossistema
  useEffect(() => {
    if (status !== 'paid') return

    void playEcosystemBus.emit('PAYMENT_CONFIRMED', {
      sessionId: session.id,
      referenceId: session.reference_id,
      amount: (session as any).amount ?? (session as any).total_amount ?? 0,
      origin: (session as any).origin_type ?? session.billing_context ?? 'play',
    })

    const timer = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          clearInterval(timer)
          window.location.href = getDestinationUrl()
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(timer)
  }, [status])

  if (status === 'paid') {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-md p-8 text-center max-w-lg mx-auto space-y-6 animate-fade-in">
        <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 mx-auto shadow-inner animate-pulse-glow">
          <CheckCircle className="w-9 h-9" />
        </div>

        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
            Pagamento Confirmado
          </span>
          <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            {isPlatformBilling ? 'Módulo Contratado com Sucesso!' : 'Obrigado pela sua compra!'}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed max-w-sm mx-auto">
            {isPlatformBilling
              ? `O módulo "${session.metadata?.module_title || session.reference_id?.toUpperCase()}" foi ativado no seu negócio e já está pronto para uso.`
              : `Seu pagamento foi liquidado com sucesso. O comprovante foi gerado para seu pedido.`}
          </p>
        </div>

        {/* Detalhes da liquidação */}
        <div className="bg-slate-50 rounded-2xl p-4 text-left border border-slate-200/60 space-y-2.5 text-xs text-slate-600">
          <div className="flex justify-between">
            <span className="text-slate-400">ID da Transação</span>
            <span className="font-mono font-medium text-slate-800">{session.id}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Valor Pago</span>
            <span className="font-bold text-slate-900">
              R$ {session.total_amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Status</span>
            <span className="font-semibold text-emerald-600 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Liquidado
            </span>
          </div>
        </div>

        {/* Ação de redirecionamento */}
        <div className="space-y-3 pt-2">
          <a
            href={getDestinationUrl()}
            className="w-full flex items-center justify-center gap-2 py-3 px-6 rounded-xl font-bold text-sm bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.99] transition-all shadow-sm"
          >
            <span>{isPlatformBilling ? 'Acessar Meu Novo Módulo' : 'Concluir e Voltar'}</span>
            <ArrowRight className="w-4 h-4" />
          </a>
          <p className="text-[11px] text-slate-400">
            Redirecionando automaticamente em {countdown} segundos...
          </p>
        </div>
      </div>
    )
  }

  if (status === 'expired') {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-md p-8 text-center max-w-lg mx-auto space-y-6 animate-fade-in">
        <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center text-amber-600 mx-auto">
          <AlertTriangle className="w-9 h-9" />
        </div>

        <div className="space-y-2">
          <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Sessão Expirada
          </h2>
          <p className="text-sm text-slate-600 max-w-sm mx-auto">
            O tempo limite para a realização deste pagamento expirou por segurança. Nenhuma cobrança foi efetuada.
          </p>
        </div>

        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="w-full py-3 px-6 rounded-xl font-bold text-sm bg-slate-900 text-white hover:bg-slate-800 transition-all shadow-sm"
          >
            Tentar Novamente
          </button>
        )}
      </div>
    )
  }

  // Falha / Erro
  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-md p-8 text-center max-w-lg mx-auto space-y-6 animate-fade-in">
      <div className="w-16 h-16 rounded-full bg-rose-100 flex items-center justify-center text-rose-600 mx-auto">
        <XCircle className="w-9 h-9" />
      </div>

      <div className="space-y-2">
        <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
          Pagamento Não Aprovado
        </h2>
        <p className="text-sm text-slate-600 max-w-sm mx-auto">
          Houve uma recusa ou falha na operadora. Você pode tentar utilizar outro método de pagamento.
        </p>
      </div>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="w-full py-3 px-6 rounded-xl font-bold text-sm bg-slate-900 text-white hover:bg-slate-800 transition-all shadow-sm"
        >
          Voltar às Opções de Pagamento
        </button>
      )}
    </div>
  )
}
