import React, { useState } from 'react'
import { CreditCard, Lock, Loader2, CheckCircle2, ShieldCheck } from 'lucide-react'
import { PlayCheckoutSession } from '../types/play'
import { getPaymentProvider } from '../providers'

interface CreditCardPaymentProps {
  session: PlayCheckoutSession
  onPaymentConfirmed?: (data: any) => void
  isConfirming?: boolean
}

export const CreditCardPayment: React.FC<CreditCardPaymentProps> = ({
  session,
  onPaymentConfirmed,
  isConfirming = false
}) => {
  const [cardNumber, setCardNumber] = useState('')
  const [cardHolder, setCardHolder] = useState('')
  const [expiry, setExpiry] = useState('')
  const [cvv, setCvv] = useState('')
  const [installments, setInstallments] = useState(1)
  const [document, setDocument] = useState(session.customer_snapshot?.document || '')
  const [errorMsg, setErrorMsg] = useState('')

  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 16)
    const formatted = raw.replace(/(\d{4})(?=\d)/g, '$1 ')
    setCardNumber(formatted)
  }

  const handleExpiryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value.replace(/\D/g, '').slice(0, 4)
    if (raw.length >= 3) {
      raw = `${raw.slice(0, 2)}/${raw.slice(2)}`
    }
    setExpiry(raw)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')

    if (cardNumber.replace(/\s/g, '').length < 15) {
      setErrorMsg('Por favor, informe um número de cartão válido.')
      return
    }

    if (!cardHolder.trim()) {
      setErrorMsg('Informe o nome impresso no cartão.')
      return
    }

    if (expiry.length < 5) {
      setErrorMsg('Informe o vencimento no formato MM/AA.')
      return
    }

    if (cvv.length < 3) {
      setErrorMsg('Informe o código de segurança (CVV).')
      return
    }

    const provider = getPaymentProvider()
    const [month, year] = expiry.split('/')

    const res = await provider.processCreditCard(session, {
      cardNumber: cardNumber.replace(/\s/g, ''),
      cardHolder,
      expiryMonth: month,
      expiryYear: `20${year}`,
      cvv,
      installments,
      payer: {
        name: cardHolder,
        email: session.customer_snapshot?.email || 'cliente@tambli.com.br',
        document: document || '000.000.000-00'
      }
    })

    if (res.success) {
      onPaymentConfirmed?.(res)
    } else {
      setErrorMsg(res.error || 'Não foi possível autorizar o cartão. Verifique os dados.')
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
      <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-emerald-600" />
            Cartão de Crédito
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">Pagamento seguro processado de forma instantânea</p>
        </div>
        <div className="flex items-center gap-1 text-[11px] text-slate-400 font-medium">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          <span>PCI-DSS</span>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Número do Cartão */}
        <div>
          <label className="text-xs font-semibold text-slate-700 block mb-1">
            Número do Cartão
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="0000 0000 0000 0000"
              value={cardNumber}
              onChange={handleCardNumberChange}
              className="w-full text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              required
            />
            <CreditCard className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
          </div>
        </div>

        {/* Nome do Titular */}
        <div>
          <label className="text-xs font-semibold text-slate-700 block mb-1">
            Nome Impresso no Cartão
          </label>
          <input
            type="text"
            placeholder="NOME COMO NO CARTAO"
            value={cardHolder}
            onChange={e => setCardHolder(e.target.value.toUpperCase())}
            className="w-full text-sm uppercase bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            required
          />
        </div>

        {/* Validade e CVV */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Vencimento (MM/AA)
            </label>
            <input
              type="text"
              placeholder="MM/AA"
              value={expiry}
              onChange={handleExpiryChange}
              className="w-full text-sm font-mono text-center bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              required
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              CVV
            </label>
            <input
              type="password"
              placeholder="123"
              maxLength={4}
              value={cvv}
              onChange={e => setCvv(e.target.value.replace(/\D/g, ''))}
              className="w-full text-sm font-mono text-center bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              required
            />
          </div>
        </div>

        {/* Parcelamento */}
        <div>
          <label className="text-xs font-semibold text-slate-700 block mb-1">
            Opções de Parcelamento
          </label>
          <select
            value={installments}
            onChange={e => setInstallments(Number(e.target.value))}
            className="w-full text-sm bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          >
            <option value={1}>
              1x de R$ {session.total_amount.toFixed(2)} sem juros
            </option>
            {session.total_amount >= 100 && (
              <option value={2}>
                2x de R$ {(session.total_amount / 2).toFixed(2)} sem juros
              </option>
            )}
            {session.total_amount >= 150 && (
              <option value={3}>
                3x de R$ {(session.total_amount / 3).toFixed(2)} sem juros
              </option>
            )}
          </select>
        </div>

        {/* Botão de Envio */}
        <button
          type="submit"
          disabled={isConfirming}
          className="w-full mt-2 flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-sm bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.99] transition-all disabled:opacity-60 shadow-sm"
        >
          {isConfirming ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Processando transação...</span>
            </>
          ) : (
            <>
              <Lock className="w-4 h-4" />
              <span>
                Pagar R$ {session.total_amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </>
          )}
        </button>
      </form>
    </div>
  )
}
