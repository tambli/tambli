import React from 'react'
import { ShoppingBag, Sparkles, CheckCircle2 } from 'lucide-react'
import { PlayCheckoutSession } from '../types/play'

interface OrderSummaryProps {
  session: PlayCheckoutSession
}

export const OrderSummary: React.FC<OrderSummaryProps> = ({ session }) => {
  const isPlatformBilling = session.billing_context === 'platform_billing'
  const planName = session.metadata?.plan_type === 'annual' ? 'Plano Anual' : 'Plano Mensal'

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
      <div className="flex items-center justify-between pb-4 border-b border-slate-100">
        <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
          <ShoppingBag className="w-4 h-4 text-emerald-600" />
          Resumo do Pedido
        </h2>
        <span className="text-xs text-slate-500 font-mono">
          Ref: {session.id.slice(0, 8)}
        </span>
      </div>

      {/* Lista de Itens */}
      <div className="space-y-4">
        {session.items && session.items.length > 0 ? (
          session.items.map((item, idx) => (
            <div key={idx} className="flex items-start justify-between gap-3 text-sm">
              <div className="flex-1">
                <p className="font-semibold text-slate-900 leading-snug">{item.name}</p>
                {isPlatformBilling && (
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
                      <Sparkles className="w-3 h-3" />
                      {planName}
                    </span>
                    <span className="text-xs text-slate-400">• Ativação Imediata</span>
                  </div>
                )}
                {item.quantity > 1 && (
                  <span className="text-xs text-slate-500 mt-0.5 block">Qtd: {item.quantity}</span>
                )}
              </div>
              <span className="font-semibold text-slate-900 whitespace-nowrap">
                R$ {(item.price * (item.quantity || 1)).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          ))
        ) : (
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-700">Total da Cobrança</span>
            <span className="font-semibold text-slate-900">
              R$ {session.total_amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        )}
      </div>

      {/* Detalhamento financeiro */}
      <div className="pt-4 border-t border-slate-100 space-y-2 text-sm">
        <div className="flex justify-between text-slate-500 text-xs">
          <span>Subtotal</span>
          <span>R$ {session.subtotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
        </div>

        {session.discount_amount > 0 && (
          <div className="flex justify-between text-emerald-600 text-xs font-medium">
            <span>Desconto Aplicado</span>
            <span>- R$ {session.discount_amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
        )}

        {session.shipping_amount > 0 && (
          <div className="flex justify-between text-slate-500 text-xs">
            <span>Frete de Entrega</span>
            <span>R$ {session.shipping_amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
        )}

        <div className="flex justify-between items-baseline pt-3 border-t border-slate-200">
          <div>
            <span className="text-base font-bold text-slate-900">Total</span>
            {isPlatformBilling && (
              <span className="text-[11px] text-slate-400 block font-normal">Renovação recorrente</span>
            )}
          </div>
          <div className="text-right">
            <span className="text-2xl font-extrabold text-slate-900 tracking-tight">
              R$ {session.total_amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-[10px] text-slate-400 uppercase font-semibold ml-1">BRL</span>
          </div>
        </div>
      </div>

      {/* Garantia Tambli */}
      <div className="rounded-xl bg-slate-50 p-3 flex items-start gap-2.5 border border-slate-200/60 text-xs text-slate-600">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
        <div>
          <p className="font-medium text-slate-800">Pagamento 100% Protegido</p>
          <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5">
            Seus dados são criptografados de ponta a ponta com certificação bancária de 256 bits.
          </p>
        </div>
      </div>
    </div>
  )
}
