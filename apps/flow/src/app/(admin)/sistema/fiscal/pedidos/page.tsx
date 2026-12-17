'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'

const CHANNEL_LOGOS: Record<string, { label: string; logo: string }> = {
  site: { label: 'Site Tambli', logo: '/tambli-favicon.png' },
  mercadolivre: { label: 'Mercado Livre', logo: '/logos/mercado-livre.svg' },
  shopee: { label: 'Shopee', logo: '/logos/shopee.svg' },
  magalu: { label: 'Magalu', logo: '/logos/magalu.svg' },
  shein: { label: 'Shein', logo: '/logos/shein.svg' },
  amazon: { label: 'Amazon', logo: '/tambli-favicon.png' },
  presencial: { label: 'Presencial', logo: '/tambli-favicon.png' },
}

const MANUAL_EMISSION_CHANNELS = new Set(['site', 'mercadolivre', 'shopee', 'magalu', 'shein', 'presencial'])

interface QueueOrderItem {
  id: string
  orderId: string
  channel: string
  channelLabel: string
  customerName: string
  customerDoc: string
  customerUf: string
  total: number
  fiscalStatus: 'pending' | 'authorized' | 'processing' | 'rejected' | 'blocked'
  invoiceId: string | null
  invoiceNumber: number | null
  environment: string | null
  distributionStatus: string
  danfeUrl: string | null
  createdAt: string
}

const fmtBRL = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

const distributionLabels: Record<string, string> = {
  not_applicable: 'Sem envio automático',
  pending: 'Aguardando envio',
  sent: 'Enviado',
  delivered: 'Entregue',
  failed: 'Falha no envio',
}

export default function FlowFiscalPedidosPage() {
  const [operationType, setOperationType] = useState<'saidas' | 'entradas'>('saidas')
  const [channel, setChannel] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'authorized'>('all')
  const [search, setSearch] = useState('')
  const [orders, setOrders] = useState<QueueOrderItem[]>([])
  const [configuredChannels, setConfiguredChannels] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [pageSize, setPageSize] = useState<10 | 25 | 50>(10)
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedOrder, setSelectedOrder] = useState<QueueOrderItem | null>(null)

  const loadQueue = useCallback(async () => {
    setLoading(true)
    try {
      const [qRes, cfgRes] = await Promise.all([
        fetch('/api/fiscal/orders-queue', { cache: 'no-store' }),
        fetch('/api/fiscal/sefaz/config', { cache: 'no-store' }),
      ])
      if (qRes.ok) {
        const data = await qRes.json()
        setOrders(Array.isArray(data.orders) ? data.orders : [])
      }
      if (cfgRes.ok) {
        const cfg = await cfgRes.json()
        if (Array.isArray(cfg.channelSettings)) {
          setConfiguredChannels(cfg.channelSettings.map((c: { channel: string }) => c.channel))
        }
      }
    } finally {
      setLoading(false)
    }
  }, [])

  const dynamicChannels = useMemo(() => {
    const ids = new Set<string>(['site', 'mercadolivre', 'shopee', 'magalu', 'shein', ...configuredChannels])
    for (const o of orders) {
      if (o.channel) ids.add(o.channel)
    }
    return [
      { id: 'all', label: 'Todos', logo: null as string | null },
      ...Array.from(ids).map((id) => ({
        id,
        label: CHANNEL_LOGOS[id]?.label || id,
        logo: CHANNEL_LOGOS[id]?.logo || '/tambli-favicon.png',
      })),
    ]
  }, [configuredChannels, orders])

  useEffect(() => {
    loadQueue()
  }, [loadQueue])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return orders.filter((o) => {
      if (operationType === 'entradas') {
        const isEntry = o.fiscalStatus === 'rejected' || o.fiscalStatus === 'blocked'
        if (!isEntry) return false
      }
      if (channel !== 'all' && o.channel !== channel) return false
      if (statusFilter === 'pending' && o.fiscalStatus !== 'pending') return false
      if (statusFilter === 'authorized' && o.fiscalStatus !== 'authorized') return false
      if (q) {
        const hay = `${o.orderId} ${o.customerName} ${o.channelLabel} ${o.invoiceNumber || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [orders, operationType, channel, statusFilter, search])

  const totalOrders = filtered.length
  const totalPages = Math.max(1, Math.ceil(totalOrders / pageSize))
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  return (
    <div style={{ display: 'grid', gap: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          {dynamicChannels.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => { setChannel(c.id); setCurrentPage(1) }}
              style={{
                padding: '8px 0',
                border: 0,
                borderBottom: channel === c.id ? '2px solid #1d5eff' : '2px solid transparent',
                background: 'transparent',
                color: channel === c.id ? '#111827' : '#374151',
                fontSize: 13,
                fontWeight: channel === c.id ? 600 : 400,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                whiteSpace: 'nowrap',
              }}
            >
              {c.logo && <img src={c.logo} alt={c.label} width={16} height={16} style={{ objectFit: 'contain' }} />}
              {c.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: 3, borderRadius: 10, gap: 4 }}>
          <button
            type="button"
            onClick={() => { setOperationType('saidas'); setCurrentPage(1) }}
            style={{
              height: 30,
              padding: '0 12px',
              borderRadius: 8,
              border: 0,
              background: operationType === 'saidas' ? '#fff' : 'transparent',
              color: operationType === 'saidas' ? '#111827' : '#4b5563',
              fontSize: 12.5,
              fontWeight: operationType === 'saidas' ? 600 : 500,
              cursor: 'pointer',
            }}
          >
            Saídas (Vendas)
          </button>
          <button
            type="button"
            onClick={() => { setOperationType('entradas'); setCurrentPage(1) }}
            style={{
              height: 30,
              padding: '0 12px',
              borderRadius: 8,
              border: 0,
              background: operationType === 'entradas' ? '#fff' : 'transparent',
              color: operationType === 'entradas' ? '#111827' : '#4b5563',
              fontSize: 12.5,
              fontWeight: operationType === 'entradas' ? 600 : 500,
              cursor: 'pointer',
            }}
          >
            Entradas / Devoluções
          </button>
        </div>
      </div>

      <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '28px 30px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 650, color: '#111827', margin: 0 }}>Pedidos e notas vinculadas</h2>
            <p style={{ fontSize: 13, color: '#4b5563', margin: '7px 0 0' }}>Homologação e notas importadas do Bling. Confira os dados antes de emitir.</p>
          </div>
          <div className="fk-inline-toolbar" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'nowrap' }}>
            <input
              type="search"
              className="raw-input"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setCurrentPage(1) }}
              placeholder="Buscar..."
              style={{ height: 32, width: 180, padding: '0 10px', borderRadius: 8, border: '1px solid #d0d7de', background: '#fff', fontSize: 12.5 }}
            />
            <select
              aria-label="Filtrar situação fiscal"
              className="raw-select fk-inline-select"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value as 'all' | 'pending' | 'authorized'); setCurrentPage(1) }}
              style={{ height: 32, width: 'auto', padding: '0 10px', borderRadius: 8, border: '1px solid #d0d7de', background: '#fff', fontSize: 12.5 }}
            >
              <option value="all">Todos</option>
              <option value="pending">Pendentes</option>
              <option value="authorized">Faturados</option>
            </select>
            <button
              type="button"
              onClick={loadQueue}
              style={{ height: 32, padding: '0 12px', borderRadius: 8, border: '1px solid #d0d7de', background: '#fff', fontSize: 12.5, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0 }}
            >
              {loading ? '...' : 'Atualizar'}
            </button>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #d8dee7', textAlign: 'left', color: '#374151', background: '#f8fafc' }}>
                <th style={{ padding: '15px 12px', fontWeight: 600 }}>Pedido</th>
                <th style={{ padding: '15px 12px', fontWeight: 600 }}>Canal</th>
                <th style={{ padding: '15px 12px', fontWeight: 600 }}>Cliente</th>
                <th style={{ padding: '15px 12px', fontWeight: 600 }}>Valor</th>
                <th style={{ padding: '15px 12px', fontWeight: 600 }}>Situação fiscal</th>
                <th style={{ padding: '15px 12px', fontWeight: 600 }}>Envio / Ação</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '36px 12px', textAlign: 'center', color: '#94a3b8' }}>
                    {loading ? 'Consultando pedidos no banco...' : 'Nenhum pedido encontrado para o filtro selecionado.'}
                  </td>
                </tr>
              ) : (
                visible.map((o) => (
                  <tr key={`${o.channel}-${o.orderId}`} style={{ borderBottom: '1px solid #e5e7eb', color: '#111827' }}>
                    <td style={{ padding: '19px 12px', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{o.orderId}</td>
                    <td style={{ padding: '19px 12px' }}>
                      <img
                        src={CHANNEL_LOGOS[o.channel]?.logo || '/tambli-favicon.png'}
                        alt={o.channelLabel}
                        title={o.channelLabel}
                        width={20}
                        height={20}
                        style={{ objectFit: 'contain', display: 'block' }}
                      />
                    </td>
                    <td style={{ padding: '19px 12px', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={o.customerName}>{o.customerName}</td>
                    <td style={{ padding: '19px 12px', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{fmtBRL(o.total)}</td>
                    <td style={{ padding: '19px 12px' }}>
                      <span style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: o.fiscalStatus === 'authorized' ? '#166534' : '#92400e',
                      }}>
                        {o.fiscalStatus === 'authorized'
                          ? `NF-e Nº ${o.invoiceNumber} (${o.environment === 'producao' ? 'Produção' : 'Homologação'})`
                          : o.fiscalStatus === 'processing' ? 'Em processamento'
                            : o.fiscalStatus === 'rejected' ? 'Rejeitada'
                              : o.fiscalStatus === 'blocked' ? 'Bloqueada'
                                : 'Pendente faturamento'}
                      </span>
                    </td>
                    <td style={{ padding: '19px 12px' }}>
                      {o.fiscalStatus === 'pending' && MANUAL_EMISSION_CHANNELS.has(o.channel) ? (
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(o)}
                          style={{ minHeight: 28, padding: '0 12px', borderRadius: 6, border: 0, background: '#1d5eff', color: '#fff', fontSize: 12, fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
                        >
                          Revisar dados
                        </button>
                      ) : o.fiscalStatus === 'pending' ? (
                        <span style={{ fontSize: 12, color: '#64748b' }}>Canal sem emissão manual</span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#64748b' }}>
                          <span>{distributionLabels[o.distributionStatus] || o.distributionStatus}</span>
                          {o.danfeUrl && (
                            <a href={o.danfeUrl} target="_blank" rel="noreferrer" style={{ color: '#1d5eff', fontWeight: 500, textDecoration: 'none' }}>
                              DANFE →
                            </a>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 14, paddingTop: 14, borderTop: '1px solid #f1f5f9', fontSize: 12.5, color: '#64748b' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
            <span>Exibir</span>
            <select
              aria-label="Pedidos por página"
              className="raw-select fk-inline-select"
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value) as 10 | 25 | 50); setCurrentPage(1) }}
              style={{ height: 30, width: 'auto', padding: '0 8px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#fff', color: '#0f172a', fontSize: 12.5 }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
            <span>por página · {totalOrders} pedidos</span>
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              style={{ height: 30, padding: '0 10px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#fff', color: currentPage <= 1 ? '#cbd5e1' : '#0f172a', fontSize: 12.5, cursor: currentPage <= 1 ? 'not-allowed' : 'pointer' }}
            >
              ← Anterior
            </button>
            <span style={{ fontVariantNumeric: 'tabular-nums', color: '#0f172a', fontWeight: 500 }}>
              Página {currentPage} de {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              style={{ height: 30, padding: '0 10px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#fff', color: currentPage >= totalPages ? '#cbd5e1' : '#0f172a', fontSize: 12.5, cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer' }}
            >
              Próxima →
            </button>
          </div>
        </div>
      </section>

      {selectedOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Revisar dados fiscais do pedido"
          onClick={() => setSelectedOrder(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.35)',
            zIndex: 60,
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 440,
              height: '100%',
              background: '#fff',
              borderLeft: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: '24px 26px',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'grid', gap: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, borderBottom: '1px solid #f1f5f9', paddingBottom: 16 }}>
                <div>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: '#1d5eff', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Revisão Fiscal · Saída
                  </span>
                  <h3 style={{ fontSize: 18, fontWeight: 650, color: '#111827', margin: '4px 0 0' }}>
                    Pedido #{selectedOrder.orderId}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  aria-label="Fechar painel"
                  style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#475569', fontSize: 16, cursor: 'pointer' }}
                >
                  ×
                </button>
              </div>

              <div style={{ display: 'grid', gap: 12, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: '#64748b' }}>Canal</span>
                  <span style={{ fontWeight: 600, color: '#0f172a', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <img src={CHANNEL_LOGOS[selectedOrder.channel]?.logo || '/tambli-favicon.png'} alt="" width={16} height={16} style={{ objectFit: 'contain' }} />
                    {selectedOrder.channelLabel}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: '#64748b' }}>Valor do pedido</span>
                  <span style={{ fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{fmtBRL(selectedOrder.total)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: '#64748b' }}>Situação fiscal</span>
                  <span style={{ fontWeight: 600, color: '#92400e' }}>Pendente faturamento</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: '#64748b' }}>Envio automático</span>
                  <span style={{ color: '#0f172a' }}>{distributionLabels[selectedOrder.distributionStatus] || selectedOrder.distributionStatus}</span>
                </div>
              </div>

              <div style={{ display: 'grid', gap: 10 }}>
                <h4 style={{ fontSize: 13, fontWeight: 650, color: '#0f172a', margin: 0 }}>Dados do destinatário</h4>
                <div style={{ display: 'grid', gap: 8, border: '1px solid #e2e8f0', borderRadius: 12, padding: 14, fontSize: 13 }}>
                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: 11.5 }}>Nome / Razão Social</span>
                    <strong style={{ color: '#0f172a' }}>{selectedOrder.customerName || 'Não informado'}</strong>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px', gap: 10 }}>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: 11.5 }}>CPF / CNPJ</span>
                      <strong style={{ color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{selectedOrder.customerDoc || 'Pendente'}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: 11.5 }}>UF</span>
                      <strong style={{ color: '#0f172a' }}>{selectedOrder.customerUf || '—'}</strong>
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ fontSize: 12.5, color: '#475569', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: 12 }}>
                Se os dados do cliente e valor estiverem corretos, clique em <strong>Continuar para emitir NF-e</strong> para confirmar NCM/CFOP e transmitir à SEFAZ-SP.
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, paddingTop: 18, borderTop: '1px solid #f1f5f9', marginTop: 20 }}>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                style={{ flex: 1, height: 38, borderRadius: 8, border: '1px solid #d0d7de', background: '#fff', color: '#0f172a', fontSize: 13, fontWeight: 500, cursor: 'pointer' }}
              >
                Fechar
              </button>
              <Link
                href={{ pathname: '/sistema/fiscal/emitir', query: { orderId: selectedOrder.orderId, channel: selectedOrder.channel } }}
                style={{ flex: 2, height: 38, borderRadius: 8, background: '#1d5eff', color: '#fff', fontSize: 13, fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
              >
                Continuar para emitir NF-e →
              </Link>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
