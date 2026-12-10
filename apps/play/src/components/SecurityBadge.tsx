import React from 'react'
import { ShieldCheck, Lock, Award, Shield } from 'lucide-react'

export const SecurityBadge: React.FC = () => {
  return (
    <footer className="mt-12 pt-8 border-t border-slate-200/80 text-center space-y-4">
      <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500 font-medium">
        <div className="flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-emerald-600" />
          <span>SSL 256-bit Encriptado</span>
        </div>
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          <span>Padrão Banco Central Pix</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Award className="w-3.5 h-3.5 text-emerald-600" />
          <span>Proteção Antifraude Tambli Shield</span>
        </div>
      </div>

      <p className="text-[11px] text-slate-400">
        Tambli Play © {new Date().getFullYear()} — Plataforma de Checkout Universal e Pagamentos Seguros.
      </p>
    </footer>
  )
}
