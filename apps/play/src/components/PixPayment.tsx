import React, { useState, useEffect } from 'react'
import { QrCode, Copy, Check, Clock, ShieldAlert, Sparkles, Loader2 } from 'lucide-react'
import { PlayCheckoutSession } from '../types/play'
import { getPaymentProvider } from '../providers'

interface PixPaymentProps {
  session: PlayCheckoutSession
  onPaymentConfirmed: (data: any) => void
  onSimulateWebhook: () => void
  isConfirming: boolean
}

export const PixPayment: React.FC<PixPaymentProps> = ({
  session,
  onPaymentConfirmed,
  onSimulateWebhook,
  isConfirming
}) => {
  const [copied, setCopied] = useState(false)
  const [copiaECola, setCopiaECola] = useState('')
  const [loadingPix, setLoadingPix] = useState(true)
  const [timeLeft, setTimeLeft] = useState(15 * 60) // 15 minutos

  useEffect(() => {
    let isMounted = true
    const provider = getPaymentProvider()

    async function initPix() {
      setLoadingPix(true)
      const res = await provider.generatePix(session, {
        name: session.customer_snapshot?.name || 'Cliente Tambli',
        email: session.customer_snapshot?.email || 'cliente@tambli.com.br',
        document: session.customer_snapshot?.document || '000.000.000-00'
      })

      if (isMounted && res.success) {
        setCopiaECola(res.qrCodeCopyPaste)
        setLoadingPix(false)
      }
    }

    initPix()

    return () => {
      isMounted = false
    }
  }, [session])

  // Contador de expiração
  useEffect(() => {
    if (timeLeft <= 0) return
    const timer = setInterval(() => {
      setTimeLeft(prev => prev - 1)
    }, 1000)
    return () => clearInterval(timer)
  }, [timeLeft])

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  const handleCopy = () => {
    if (!copiaECola) return
    navigator.clipboard.writeText(copiaECola)
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            Pague via Pix Instantâneo
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">Aprovação imediata 24 horas por dia</p>
        </div>
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200/60 text-amber-800 text-xs font-mono font-medium">
          <Clock className="w-3.5 h-3.5 text-amber-600" />
          <span>{formatTimer(timeLeft)}</span>
        </div>
      </div>

      {loadingPix ? (
        <div className="flex flex-col items-center justify-center py-12 space-y-3">
          <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
          <p className="text-xs text-slate-500">Gerando cobrança Pix segura...</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* QR Code Container */}
          <div className="flex flex-col sm:flex-row items-center gap-6 justify-center bg-slate-50 rounded-xl p-5 border border-slate-200/80">
            {/* Imagem Simbolizada do QR Code Dinâmico */}
            <div className="w-48 h-48 bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex flex-col items-center justify-center relative group">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(copiaECola)}`}
                alt="QR Code Pix"
                className="w-full h-full object-contain"
              />
              <div className="absolute inset-0 bg-white/0 group-hover:bg-white/10 transition-colors pointer-events-none rounded-xl" />
            </div>

            <div className="flex-1 text-center sm:text-left space-y-2 max-w-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded">
                Passo a passo
              </span>
              <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside text-left">
                <li>Abra o aplicativo do seu banco</li>
                <li>Escolha a opção <strong>Pix</strong> e aponte a câmera para o QR Code</li>
                <li>Ou use o <strong>Pix Copia e Cola</strong> abaixo</li>
                <li>Confirme os dados e conclua o pagamento</li>
              </ol>
            </div>
          </div>

          {/* Campo Cópia e Cola */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700 block">
              Código Pix Copia e Cola
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={copiaECola}
                className="flex-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-700 select-all focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              <button
                type="button"
                onClick={handleCopy}
                className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-medium text-xs transition-all shrink-0 ${
                  copied
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-900 text-white hover:bg-slate-800 active:scale-95'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Copiado!
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copiar Código
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Listener em Tempo Real */}
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/60">
            <div className="flex items-center gap-2.5 text-xs text-emerald-900 font-medium">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span>Aguardando identificação do pagamento...</span>
            </div>

            {/* Simulação segura de Webhook (Disponível em desenvolvimento/teste) */}
            <button
              type="button"
              onClick={onSimulateWebhook}
              disabled={isConfirming}
              className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 underline decoration-emerald-400 underline-offset-2 disabled:opacity-50"
            >
              {isConfirming ? 'Confirmando no banco...' : 'Confirmar Pagamento'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
