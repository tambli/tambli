import { useState, type FormEvent } from 'react'
import { X, RotateCcw, CheckCircle2 } from 'lucide-react'
import { renderTambliMasterEmail } from '../../../../packages/core/src/notifications/masterTemplate'

interface OrderReturnModalProps {
  orderNumber: string
  customerEmail?: string
  customerName?: string
  onClose: () => void
}

const REASONS = [
  'Me arrependi da compra (até 7 dias)',
  'Produto com defeito ou avaria',
  'Produto diferente do anunciado',
  'Tamanho, cor ou voltagem incorreta',
  'Outro motivo',
]

export default function OrderReturnModal({ orderNumber, customerEmail, customerName, onClose }: OrderReturnModalProps) {
  const [kind, setKind] = useState<'return' | 'exchange'>('return')
  const [reason, setReason] = useState(REASONS[0])
  const [details, setDetails] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    try {
      const protocol = `DEV-${Math.floor(100000 + Math.random() * 900000)}`
      const key = `tambli_return_${orderNumber}`
      try {
        localStorage.setItem(key, JSON.stringify({ protocol, kind, reason, details, createdAt: new Date().toISOString() }))
      } catch {}

      if (customerEmail) {
        const isExchange = kind === 'exchange'
        const subject = isExchange
          ? `Solicitação de troca (${orderNumber}) • Tambli`
          : `Solicitação de devolução (${orderNumber}) • Tambli`
        const htmlContent = renderTambliMasterEmail({
          documentTitle: subject,
          previewText: `Protocolo ${protocol} aberto para o pedido ${orderNumber}`,
          statusBadge: isExchange ? 'TROCA SOLICITADA' : 'DEVOLUÇÃO SOLICITADA',
          categoryLabel: isExchange ? 'TROCA' : 'DEVOLUÇÃO E REEMBOLSO',
          titlePrefix: isExchange ? 'Solicitação de ' : 'Devolução ',
          titleHighlight: isExchange ? 'troca recebida.' : 'iniciada.',
          subtitle: `Olá, ${customerName || 'Cliente Tambli'}. Recebemos sua solicitação para o pedido ${orderNumber}. Em até 24h úteis enviaremos o código de postagem reversa gratuita.`,
          infoMain: protocol,
          infoSub: `Motivo: ${reason}`,
          infoLines: [{ label: 'Pedido', value: orderNumber }],
          ctaLabel: 'Acompanhar solicitação',
          ctaUrl: 'https://tambli.com.br/pedidos',
        })

        await fetch('/api/notifications/send-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            toEmail: customerEmail,
            toName: customerName || 'Cliente Tambli',
            subject,
            htmlContent,
          }),
        }).catch(() => {})
      }

      setDone(true)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'rgba(0,0,0,0.45)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div style={{ width: '100%', maxWidth: 480, background: '#fff', borderRadius: 10, padding: 24, boxShadow: '0 16px 40px rgba(0,0,0,0.2)', position: 'relative' }}>
        <button type="button" onClick={onClose} aria-label="Fechar" style={{ position: 'absolute', top: 14, right: 14, border: 0, background: '#f3f4f6', borderRadius: '50%', width: 32, height: 32, display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
          <X size={16} />
        </button>

        {done ? (
          <div style={{ textAlign: 'center', padding: '16px 8px' }}>
            <CheckCircle2 size={44} color="#00a650" style={{ margin: '0 auto 12px' }} />
            <h3 style={{ margin: '0 0 8px', fontSize: 20, fontWeight: 600 }}>Solicitação registrada!</h3>
            <p style={{ margin: '0 0 20px', fontSize: 14, color: '#555', lineHeight: 1.5 }}>
              Enviamos a confirmação para o seu e-mail. Você receberá o código de postagem gratuita em até 24h úteis.
            </p>
            <button type="button" onClick={onClose} style={{ width: '100%', height: 44, border: 0, borderRadius: 6, background: '#3483fa', color: '#fff', fontWeight: 600, cursor: 'pointer' }}>
              Entendi
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <RotateCcw size={18} color="#3483fa" />
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Devolver ou trocar ({orderNumber})</h3>
            </div>
            <p style={{ margin: '0 0 18px', fontSize: 13, color: '#666' }}>
              Devolução grátis em até 7 dias após o recebimento, no padrão Compra Garantida Tambli.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
              <button type="button" onClick={() => setKind('return')} style={{ height: 42, borderRadius: 6, border: kind === 'return' ? '2px solid #3483fa' : '1px solid #d1d5db', background: kind === 'return' ? '#f5f9ff' : '#fff', color: '#111', fontWeight: 600, cursor: 'pointer' }}>
                Devolução e reembolso
              </button>
              <button type="button" onClick={() => setKind('exchange')} style={{ height: 42, borderRadius: 6, border: kind === 'exchange' ? '2px solid #3483fa' : '1px solid #d1d5db', background: kind === 'exchange' ? '#f5f9ff' : '#fff', color: '#111', fontWeight: 600, cursor: 'pointer' }}>
                Trocar produto
              </button>
            </div>

            <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6 }}>Motivo</label>
            <select value={reason} onChange={(e) => setReason(e.target.value)} style={{ width: '100%', height: 42, padding: '0 10px', borderRadius: 6, border: '1px solid #d1d5db', marginBottom: 14, fontSize: 14 }}>
              {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>

            <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6 }}>Detalhes adicionais (opcional)</label>
            <textarea rows={3} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Conte brevemente o que aconteceu..." style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid #d1d5db', marginBottom: 18, fontSize: 14, boxSizing: 'border-box', fontFamily: 'inherit' }} />

            <button type="submit" disabled={submitting} style={{ width: '100%', height: 46, border: 0, borderRadius: 6, background: '#3483fa', color: '#fff', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>
              {submitting ? 'Enviando solicitação...' : 'Confirmar solicitação'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
