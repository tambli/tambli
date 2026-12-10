import React from 'react'
import { ShieldCheck, Sparkles, Store, Lock } from 'lucide-react'
import { BillingContext, PlayBusinessInfo } from '../types/play'

interface PlayHeaderProps {
  billingContext: BillingContext
  business: PlayBusinessInfo
}

export const PlayHeader: React.FC<PlayHeaderProps> = ({ billingContext, business }) => {
  const isPlatformBilling = billingContext === 'platform_billing'

  return (
    <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur-md sticky top-0 z-30">
      <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
        {/* Marca / Identidade */}
        <div className="flex items-center gap-3">
          {isPlatformBilling ? (
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-slate-900 flex items-center justify-center text-white shadow-sm font-bold text-sm tracking-tight">
                T
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-900 tracking-tight text-base">tambli</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Play
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 font-medium">Contratação Oficial de Módulo SaaS</p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-sm">
                <Store className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-900 text-sm tracking-tight block">
                  {business.trade_name || 'Loja Tambli'}
                </span>
                <span className="text-[11px] text-slate-500 flex items-center gap-1">
                  via <span className="font-semibold text-slate-700">Tambli Play</span>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Badge de Segurança */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100/90 text-slate-700 text-xs font-medium border border-slate-200/60">
          <Lock className="w-3 h-3 text-emerald-600" />
          <span className="hidden sm:inline">Ambiente Seguro</span>
          <span className="sm:hidden">Seguro</span>
        </div>
      </div>
    </header>
  )
}
