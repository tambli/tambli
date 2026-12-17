'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition, useMemo, useEffect } from 'react'
import { ArrowLeft, Package, Clock, Loader2, CheckCircle2, Send, Printer, User, Calendar, ShoppingCart, RefreshCw, Box, Truck, MessageSquare, Share2, FileText } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import type { OrderDetail } from '@/lib/detail-types'
import { MarketplaceLogo } from '@/components/MarketplaceLogos'
import { moveOrderToPaid, moveOrderStatus } from '@/app/(admin)/pedidos/actions'
import ShareContextModal from '@/components/internal-chat/ShareContextModal'

function formatBRL(value: number) {
  return `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function summarizeTitle(title?: string, maxLength = 36) {
  if (!title) return ''
  const clean = title.trim()
  if (clean.length <= maxLength) return clean
  return clean.slice(0, maxLength).trim() + '...'
}

const SC: Record<string, { l: string; c: string }> = {
  NOVO: { l: 'Novo', c: 'bg-[#f5f5f5] text-[#1f2328]' },
  PAGO: { l: 'Pago', c: 'bg-[#ecfdf5] text-[#16a34a]' },
  PAID: { l: 'Pago', c: 'bg-[#ecfdf5] text-[#16a34a]' },
  AGUARDANDO_SEPARACAO: { l: 'Aguardando Separação', c: 'bg-[#fffaf0] text-[#e67e22]' },
  EM_SEPARACAO: { l: 'Em Separação', c: 'bg-[#fffaf0] text-[#e67e22]' },
  SEPARADO: { l: 'Separado', c: 'bg-[#f0f0ff] text-[#6c5ce7]' },
  ETIQUETA_IMPRESSA: { l: 'Etiqueta Impressa', c: 'bg-[#ecfdf5] text-[#16a34a]' },
  EMBALADO: { l: 'Embalado', c: 'bg-[#f5f5f5] text-[#1f2328]' },
  ENVIADO: { l: 'Enviado', c: 'bg-[#f5f5f5] text-[#1f2328]' },
  ENTREGUE: { l: 'Entregue', c: 'bg-[#f0fff4] text-[#38a169]' },
  CONCLUIDO: { l: 'Concluído', c: 'bg-[#ecfdf5] text-[#16a34a]' },
  CANCELADO: { l: 'Cancelado', c: 'bg-[#fff5f5] text-[#e74c3c]' },
  DEVOLVIDO: { l: 'Devolvido', c: 'bg-[#fff5f5] text-[#e74c3c]' },
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-[14px] font-semibold text-[#111111] mb-3">{children}</h3>
}

function InfoRow({ label, value, mono, bold }: { label: string; value: string; mono?: boolean; bold?: boolean }) {
  return (
    <div className="flex justify-between py-1.5 border-b border-[#f5f5f5] last:border-0 text-[12.5px]">
      <span className="text-[#777777]">{label}</span>
      <span className={`${mono ? 'font-mono' : ''} ${bold ? 'font-semibold text-[#111111]' : 'text-[#444444]'}`}>{value}</span>
    </div>
  )
}

function StatBox({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-white border border-[#e6e6e6] rounded-xl p-3.5 shadow-none">
      <div className="text-[11px] font-medium text-[#888888] uppercase tracking-wide mb-1">{label}</div>
      <div className="text-[16px] font-semibold text-[#111111]">{value}</div>
      {sub && <div className="text-[11px] text-[#999999] mt-0.5">{sub}</div>}
    </div>
  )
}

function VisaoGeralTab({ order }: { order: OrderDetail }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div className="lg:col-span-2 space-y-8">
        <div className="bg-white border border-[#e6e6e6] rounded-xl p-8 shadow-none">
          <SectionTitle>Itens do pedido</SectionTitle>
          <div className="table-container overflow-x-auto">
            <table className="w-full min-w-[640px] text-left">
              <thead>
                <tr className="border-b border-[#f0f0f0] bg-[#fafafa]">
                  <th className="text-left py-2.5 px-3 font-semibold text-[#666666] text-[11px] uppercase tracking-wider">SKU</th>
                  <th className="text-left py-2.5 px-3 font-semibold text-[#666666] text-[11px] uppercase tracking-wider">Produto</th>
                  <th className="text-right py-2.5 px-3 font-semibold text-[#666666] text-[11px] uppercase tracking-wider">Qtd</th>
                  <th className="text-right py-2.5 px-3 font-semibold text-[#666666] text-[11px] uppercase tracking-wider">Preço</th>
                  <th className="text-right py-2.5 px-3 font-semibold text-[#666666] text-[11px] uppercase tracking-wider">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f5f5f5]">
                {order.items.map((item, i) => (
                  <tr key={i} className="hover:bg-[#fafafa] transition-colors">
                    <td className="py-4 px-3 font-mono text-[11px] text-[#777777]">{item.sku}</td>
                    <td className="py-4 px-3 text-[#111111]">
                      {item.product_id ? (
                        <Link
                          href={`/produtos/${item.product_id}`}
                          className="flex items-center gap-3 group hover:text-[#0071e3] transition-colors cursor-pointer min-w-0"
                          title={item.name}
                        >
                          <div className="w-10 h-10 rounded-lg bg-[#f5f5f5] border border-[#e6e6e6] group-hover:border-[#0071e3]/40 overflow-hidden flex items-center justify-center shrink-0 transition-all shadow-none">
                            {item.image ? (
                              <img src={item.image} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <Package className="w-4 h-4 text-[#ccc]" />
                            )}
                          </div>
                          <span className="font-medium text-[13px] text-[#111111] group-hover:underline underline-offset-2 truncate max-w-[280px] sm:max-w-[420px]" title={item.name}>
                            {summarizeTitle(item.name)}
                          </span>
                        </Link>
                      ) : (
                        <div className="flex items-center gap-3 min-w-0" title={item.name}>
                          <div className="w-10 h-10 rounded-lg bg-[#f5f5f5] border border-[#e6e6e6] overflow-hidden flex items-center justify-center shrink-0">
                            {item.image ? (
                              <img src={item.image} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <Package className="w-4 h-4 text-[#ccc]" />
                            )}
                          </div>
                          <span className="font-medium text-[13px] text-[#111111] truncate max-w-[280px] sm:max-w-[420px]" title={item.name}>
                            {summarizeTitle(item.name)}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-4 px-3 text-right text-[#555555] font-medium text-[12.5px]">{item.quantity}</td>
                    <td className="py-4 px-3 text-right text-[#777777] text-[12.5px]">{formatBRL(item.price)}</td>
                    <td className="py-4 px-3 text-right font-semibold text-[#111111] text-[13px]">{formatBRL(item.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-[#e6e6e6] rounded-xl p-8 shadow-none">
          <SectionTitle>Pagamento</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
            <InfoRow label="Método" value={order.payment.method} bold />
            <InfoRow label="Parcelas" value={`${order.payment.installments}x`} />
            <InfoRow label="Total" value={formatBRL(order.payment.total)} bold />
            <InfoRow label="Taxa" value={formatBRL(order.payment.fee)} />
            <InfoRow label="Líquido" value={formatBRL(order.payment.net)} bold />
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {/* Card Cliente */}
        <div className="bg-white border border-[#e6e6e6] rounded-xl p-8 shadow-none">
          <SectionTitle>Dados do Cliente</SectionTitle>
          <div className="p-3 bg-[#fafafa] rounded-lg border border-[#eef2f6] mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#f0f0f0] border border-[#e5e7eb] flex items-center justify-center text-[#333333] font-semibold text-xs shrink-0">
                {order.customer.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold text-[#111111] truncate">{order.customer.name}</p>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#666666]">
                  <MarketplaceLogo name={order.marketplace} className="w-3 h-3" />
                  Comprador {order.marketplace}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <InfoRow label="Telefone / Contato" value={order.customer.phone || '—'} />
            <InfoRow label="E-mail" value={order.customer.email || '—'} />
            <InfoRow label="Total Pago pelo Cliente" value={formatBRL(order.payment.total || order.items.reduce((a, b) => a + b.total, 0))} bold />
            <InfoRow label="Forma de Pagamento" value={order.payment.method || 'PIX'} />
          </div>

          <Link
            href={`/clientes/${encodeURIComponent(order.customer.name.trim().toLowerCase().replace(/\s+/g, '-'))}`}
            className="mt-3.5 w-full py-2 px-3 bg-[#fafafa] hover:bg-[#f0f0f0] border border-[#e5e7eb] rounded-lg text-[12px] font-medium text-[#333333] flex items-center justify-center gap-1.5 transition-colors"
          >
            Ver Perfil e Histórico do Cliente ➔
          </Link>
        </div>

        {/* Card Frete & Envio */}
        <div className="bg-white border border-[#e6e6e6] rounded-xl p-8 shadow-none">
          <SectionTitle>Frete & Entrega</SectionTitle>
          <div className="space-y-1">
            <InfoRow label="Canal de Envio" value={order.marketplace} bold />
            <InfoRow label="Método" value={order.shipping.method || 'Mercado Envios'} />
            <InfoRow label="Destino" value={`${order.shipping.city} / ${order.shipping.state}`} />
            <InfoRow label="CEP" value={order.shipping.zip} mono />
            <InfoRow label="Endereço" value={order.shipping.address} />
            <InfoRow label="Valor do Frete" value={order.shipping.cost > 0 ? formatBRL(order.shipping.cost) : 'Frete Grátis'} />
            {order.shipping.tracking && <InfoRow label="Rastreamento" value={order.shipping.tracking} mono bold />}
          </div>
        </div>

        {/* Card Nota Fiscal (NF-e) */}
        <OrderFiscalCard order={order} />

        {/* Card Resumo Financeiro */}
        <div className="bg-white border border-[#e6e6e6] rounded-xl p-4 shadow-none">
          <SectionTitle>Resumo da Cobrança</SectionTitle>
          <div className="space-y-1">
            <InfoRow label="Subtotal dos Itens" value={formatBRL(order.items.reduce((a, b) => a + b.total, 0))} />
            <InfoRow label="Frete cobrado" value={order.shipping.cost > 0 ? formatBRL(order.shipping.cost) : 'Grátis'} />
            <InfoRow label="Taxas do Marketplace" value={formatBRL(order.payment.fee)} />
            <div className="pt-2 mt-2 border-t border-[#e2e8f0] flex justify-between items-center text-[12.5px]">
              <span className="font-medium text-[#111111]">Total Cobrado do Cliente:</span>
              <span className="text-[13.5px] font-semibold text-[#16a34a]">{formatBRL(order.payment.total || order.items.reduce((a, b) => a + b.total, 0))}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function OrderFiscalCard({ order }: { order: OrderDetail }) {
  const [fiscal, setFiscal] = useState<{
    fiscalStatus?: string
    invoiceNumber?: number | null
    distributionStatus?: string
    danfeUrl?: string | null
  } | null>(null)
  const [loading, setLoading] = useState(true)

  const cleanOrderId = String(order.order_number || order.id).replace(/^MLB-/i, '')
  const isCancelled = ['CANCELADO', 'CANCELLED'].includes(String(order.status || '').toUpperCase())

  useEffect(() => {
    fetch('/api/fiscal/orders-queue', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const list = Array.isArray(data?.orders) ? data.orders : []
        const found = list.find((item: { orderId?: string }) => String(item.orderId || '').replace(/^MLB-/i, '') === cleanOrderId)
        setFiscal(found || null)
      })
      .catch(() => setFiscal(null))
      .finally(() => setLoading(false))
  }, [cleanOrderId])

  const isAuthorized = fiscal?.fiscalStatus === 'authorized'

  return (
    <div className="bg-white border border-[#e6e6e6] rounded-xl p-5 shadow-none">
      <div className="flex items-center justify-between mb-3">
        <SectionTitle>Nota Fiscal (NF-e)</SectionTitle>
        <span
          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
            isCancelled
              ? 'bg-[#fef2f2] text-[#dc2626]'
              : isAuthorized
                ? 'bg-[#ecfdf5] text-[#16a34a]'
                : 'bg-[#fffbeb] text-[#b45309]'
          }`}
        >
          {loading
            ? 'Verificando...'
            : isCancelled
              ? 'Pedido Cancelado'
              : isAuthorized
                ? `NF-e Nº ${fiscal?.invoiceNumber || ''}`
                : 'Pendente'}
        </span>
      </div>

      <div className="space-y-1 text-[12.5px]">
        <InfoRow
          label="Status da NF-e"
          value={
            loading
              ? 'Consultando...'
              : isCancelled
                ? 'Cancelada / Não faturar'
                : isAuthorized
                  ? 'Autorizada na SEFAZ-SP'
                  : 'Aguardando emissão'
          }
          bold
        />
        <InfoRow
          label="Envio ao cliente / canal"
          value={
            isAuthorized
              ? fiscal?.distributionStatus === 'sent' || fiscal?.distributionStatus === 'delivered'
                ? 'Enviada automaticamente'
                : fiscal?.distributionStatus || 'Disponível'
              : 'Ainda não enviada'
          }
        />
      </div>

      <div className="mt-3.5 flex flex-col gap-2">
        {isAuthorized && fiscal?.danfeUrl ? (
          <a
            href={fiscal.danfeUrl}
            target="_blank"
            rel="noreferrer"
            className="w-full py-2 px-3 bg-[#1d5eff] hover:bg-[#174bd6] text-white rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            Baixar DANFE (PDF)
          </a>
        ) : !isCancelled ? (
          <Link
            href="/sistema/fiscal/pedidos"
            className="w-full py-2 px-3 bg-[#1d5eff] hover:bg-[#174bd6] text-white rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            Emitir / Revisar NF-e
          </Link>
        ) : null}

        {order.shipping.tracking && !isCancelled && (
          <a
            href={`/api/mercadolivre/label/${encodeURIComponent(order.shipping.tracking)}`}
            target="_blank"
            rel="noreferrer"
            className="w-full py-2 px-3 bg-[#f8fafc] hover:bg-[#f1f5f9] text-[#0f172a] border border-[#cbd5e1] rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimir Etiqueta de Envio (PDF)
          </a>
        )}
      </div>
    </div>
  )
}

function TimelineTab({ order }: { order: OrderDetail }) {
  const isDelivered = order.status === 'DELIVERED' || order.status === 'ENTREGUE'
  const isShipped = isDelivered || order.status === 'ENVIADO'
  const isPacked = isShipped || order.status === 'EMBALADO' || order.status === 'SEPARADO'
  const isLabelGenerated = isPacked || order.shipping.tracking !== '' || ['PAGO', 'NOVO'].includes(order.status)

  const steps = [
    { title: 'Venda Realizada', desc: `${order.marketplace} (${formatBRL(order.payment.total)})`, done: true, icon: ShoppingCart },
    { title: 'Pedido Sincronizado', desc: 'Webhook em Tempo Real', done: true, icon: RefreshCw },
    { title: 'Estoque Baixado', desc: 'Saldo Central Deduzido', done: true, icon: Package },
    { title: 'Etiqueta Disponível', desc: order.shipping.tracking || 'Mercado Envios', done: isLabelGenerated, icon: Printer },
    { title: 'Etiqueta Impressa', desc: isPacked ? 'Pronto na Estação' : 'Aguardando Impressão', done: isPacked, icon: CheckCircle2 },
    { title: 'Pedido Conferido & Embalado', desc: isPacked ? 'Conferência Bipagem OK' : 'Aguardando Bipagem', done: isPacked, icon: Box },
    { title: 'Enviado & Rastreamento', desc: isShipped ? (isDelivered ? 'Entregue ao Comprador' : 'Em Trânsito p/ Destino') : 'Aguardando Coleta', done: isShipped, icon: Truck },
  ]

  return (
    <div className="space-y-6">
      {/* 7-Stage Visual Progress Stepper */}
      <div className="bg-white border border-[#e6e6e6] rounded-3xl p-6 shadow-sm">
        <div className="flex items-center justify-between pb-4 mb-6 border-b border-[#f1f5f9]">
          <div>
            <h3 className="text-base font-extrabold text-[#111111] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#2563eb]" />
              Linha do Tempo da Operação do Pedido
            </h3>
            <p className="text-xs text-[#666666] mt-0.5">Rastreabilidade completa desde a venda até a entrega final.</p>
          </div>
          <span className="px-3 py-1 rounded-xl text-xs font-bold bg-[#f0fdf4] text-[#16a34a] border border-[#bbf7d0]">
            {order.status}
          </span>
        </div>

        <div className="relative pl-6 space-y-8 before:absolute before:left-8 before:top-3 before:bottom-3 before:w-0.5 before:bg-[#e2e8f0]">
          {steps.map((st, i) => {
            const Icon = st.icon

            return (
              <div key={i} className="relative flex items-start gap-4">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 z-10 shadow-2xs border ${
                  st.done ? 'bg-[#2563eb] text-white border-[#1d4ed8]' : 'bg-[#F7F7F7] text-[#999999] border-[#e2e8f0]'
                }`}>
                  <Icon className="w-4 h-4" />
                </div>

                <div className="flex-1 min-w-0 pt-0.5">
                  <p className={`text-sm font-bold leading-tight ${st.done ? 'text-[#111111]' : 'text-[#999999]'}`}>
                    {st.title}
                  </p>
                  <p className="text-xs text-[#666666] mt-0.5">{st.desc}</p>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Historical logs */}
      {order.timeline && order.timeline.length > 0 && (
        <div className="bg-white border border-[#e6e6e6] rounded-3xl overflow-hidden shadow-xs">
          <div className="px-6 py-4 border-b border-[#f1f5f9] bg-[#fafafa]">
            <SectionTitle>Registro de Eventos do Sistema</SectionTitle>
          </div>
          <div className="divide-y divide-[#f1f5f9] p-2">
            {order.timeline.map((h, i) => (
              <div key={i} className="p-3 flex items-start gap-3">
                <div className="w-2 h-2 rounded-full bg-[#2563eb] mt-1.5 shrink-0" />
                <div className="flex-1">
                  <span className="text-xs font-semibold text-[#111111]">{h.description}</span>
                </div>
                <div className="text-sm text-[#999999] font-mono text-right shrink-0">
                  {h.date} {h.time}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function OrderActions({ order }: { order: OrderDetail }) {
  const [isPending, startTransition] = useTransition()
  const [shareModal, setShareModal] = useState<{
    isOpen: boolean
    type: 'CARD_ORDER' | 'CARD_INVOICE' | 'CARD_SHIPPING'
    title: string
    metadata: any
    note?: string
  }>({
    isOpen: false,
    type: 'CARD_ORDER',
    title: '',
    metadata: {}
  })
  const router = useRouter()

   
  const handleAction = (action: () => Promise<any>) => {
    startTransition(async () => {
      await action()
      router.refresh()
    })
  }

  const handleShareOrder = () => {
    setShareModal({
      isOpen: true,
      type: 'CARD_ORDER',
      title: `Pedido #${order.order_number}`,
      metadata: {
        order_id: order.id,
        order_number: order.order_number,
        customer_name: order.customer.name,
        product_name: order.items[0]?.name || 'Produto',
        product_sku: order.items[0]?.sku || 'SKU',
        product_image: order.items[0]?.image,
        total_amount: order.payment.total,
        marketplace_name: order.marketplace
      },
      note: 'Favor verificar os detalhes operacionais deste pedido.'
    })
  }

  const handleShareInvoice = () => {
    setShareModal({
      isOpen: true,
      type: 'CARD_INVOICE',
      title: `Nota Fiscal — Pedido #${order.order_number}`,
      metadata: {
        order_number: order.order_number,
        invoice_number: 'NF-e 000.412.980',
        customer_name: order.customer.name
      },
      note: 'Cliente solicitou a emissão/envio da Nota Fiscal.'
    })
  }

  return (
    <>
      <ShareContextModal
        isOpen={shareModal.isOpen}
        onClose={() => setShareModal(prev => ({ ...prev, isOpen: false }))}
        title={shareModal.title}
        messageType={shareModal.type}
        metadata={shareModal.metadata}
        defaultNote={shareModal.note}
      />

      <div className="flex items-center gap-2 mb-3 justify-start sm:justify-end">
        {/* Botão Imprimir — sempre visível */}
        <button
          onClick={() => window.print()}
          style={{ minHeight: '32px', height: '32px' }}
          className="inline-flex items-center gap-1.5 bg-white border border-[#e6e6e6] text-[#444444] text-xs font-medium px-3 rounded-lg hover:bg-[#f5f5f5] hover:border-[#d0d0d0] transition-colors print:hidden shadow-xs cursor-pointer"
          title="Imprimir pedido"
        >
          <Printer className="w-3.5 h-3.5 text-[#666666]" />
          Imprimir
        </button>

        {order.status === 'NOVO' && (
          <button
            onClick={() => handleAction(() => moveOrderToPaid(order.id))}
            disabled={isPending}
            style={{ minHeight: '32px', height: '32px' }}
            className="inline-flex items-center gap-1.5 bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold px-3 rounded-lg transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
          >
            {isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            Confirmar Pagamento
          </button>
        )}
        {order.status === 'PAGO' && (
          <button
            onClick={() => handleAction(() => moveOrderStatus(order.id, 'AGUARDANDO_SEPARACAO'))}
            disabled={isPending}
            style={{ minHeight: '32px', height: '32px' }}
            className="inline-flex items-center gap-1.5 bg-[#e67e22] hover:bg-[#d35400] text-white text-xs font-semibold px-3 rounded-lg transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
          >
            {isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Package className="w-3.5 h-3.5" />}
            Enviar para Separação
          </button>
        )}
      </div>
    </>
  )
}

export default function PedidoDetailClient({ order: rawOrder }: { order: OrderDetail }) {
  // Deduplicação defensiva estrita de itens para eliminar qualquer risco de duplicata
  const cleanItems = useMemo(() => {
    const map = new Map<string, OrderDetail['items'][0]>()
    for (const it of rawOrder.items) {
      const key = it.sku || it.product_id || it.name
      if (!map.has(key)) {
        map.set(key, it)
      }
    }
    return Array.from(map.values())
  }, [rawOrder.items])

  const order = useMemo(() => ({
    ...rawOrder,
    items: cleanItems
  }), [rawOrder, cleanItems])

  const sc = SC[order.status] || { l: order.status, c: 'bg-[#f5f5f5] text-[#666]' }

  return (
    <div>
      <div className="mb-4">
        <Link href="/pedidos" className="inline-flex items-center gap-1.5 text-sm text-[#999] hover:text-[#333] transition-colors">
          <ArrowLeft className="w-3.5 h-3.5" />
          Pedidos
        </Link>
      </div>

      <div className="bg-white border border-[#e6e6e6] rounded-xl py-5 px-6 sm:px-8 mb-4 shadow-none">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6">
          <div className="w-14 h-14 rounded-xl bg-[#f5f5f5] border border-[#e6e6e6] flex items-center justify-center shrink-0">
            <MarketplaceLogo name={order.marketplace} className="w-8 h-8 object-contain" />
          </div>
          <div className="flex-1 min-w-0 w-full">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h1 style={{ fontSize: '15px', lineHeight: '1.2' }} className="!text-[15px] font-bold text-[#111111]">
                  #{order.order_number}
                </h1>
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <Link
                    href={`/clientes/${encodeURIComponent(order.customer.name.trim().toLowerCase().replace(/\s+/g, '-'))}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#F7F7F7] hover:bg-[#f0f0f0] text-[#1f2328] border border-[#e5e7eb] font-bold text-xs shadow-2xs transition-all hover:scale-[1.02] cursor-pointer group"
                    title="Clique para abrir o perfil deste cliente"
                  >
                    <User className="w-3.5 h-3.5 text-[#1f2328] group-hover:text-[#0071e3]" />
                    <span className="text-[#666666] font-medium">Cliente:</span>
                    <strong className="text-[#111111] group-hover:text-[#0071e3] font-extrabold text-[13px] group-hover:underline underline-offset-2">
                      {order.customer.name}
                    </strong>
                  </Link>
                  <span className="text-sm font-semibold text-[#666666] bg-[#F7F7F7] px-2.5 py-1 rounded-xl border border-[#e2e8f0]">
                    {order.marketplace}
                  </span>
                  <span className={`inline-flex px-2.5 py-1 rounded-xl text-sm font-bold ${sc.c}`}>{sc.l}</span>
                </div>
              </div>
              <div className="sm:text-right bg-[#F7F7F7] sm:bg-transparent p-4 sm:p-0 rounded-2xl border sm:border-0 border-[#e2e8f0] shrink-0">
                <OrderActions order={order} />
                <p className="text-xs font-bold text-[#888888] uppercase tracking-wider">Total do Pedido</p>
                <div className="text-2xl sm:text-3xl font-black text-[#111111] mt-0.5">{formatBRL(order.payment.total)}</div>
                <div className="text-xs font-medium text-[#777777] mt-1.5 flex sm:justify-end items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#999999]" /> {order.date}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <StatBox label="Itens" value={String(order.items.length)} />
        <StatBox label="Total" value={formatBRL(order.payment.total)} />
        <StatBox label="Frete" value={formatBRL(order.shipping.cost)} />
        <StatBox label="Líquido" value={formatBRL(order.payment.net)} />
      </div>

      <Tabs defaultValue="visao-geral">
        <TabsList>
          <TabsTrigger value="visao-geral"><Package className="w-3.5 h-3.5 mr-1 inline" /> Visão geral</TabsTrigger>
          <TabsTrigger value="timeline"><Clock className="w-3.5 h-3.5 mr-1 inline" /> Histórico</TabsTrigger>
        </TabsList>
        <TabsContent value="visao-geral"><VisaoGeralTab order={order} /></TabsContent>
        <TabsContent value="timeline"><TimelineTab order={order} /></TabsContent>
      </Tabs>
    </div>
  )
}
