'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'

type PeriodKey = 'today' | '7d' | '30d' | 'month' | 'all'
type EnvFilter = 'all' | 'homologacao' | 'producao'

interface FiscalOverviewConfig {
  configured: boolean
  environment: 'homologacao' | 'producao'
  serie: number
  nextNumber: number
  certValidTo?: string | null
  certDaysRemaining?: number | null
}

interface StoredFiscalNote {
  id: string
  numero: number
  serie: number
  accessKey: string
  protocolNumber?: string | null
  orderId?: string | null
  status: string
  sourceSystem: string
  canal: string
  cliente: string
  valor: number
  impostos: number
  taxBreakdown?: {
    icms: number
    pisCofins: number
    difalFcp: number
    ipiSt: number
  }
  sefazStatus: string
  channelStatus: string
  environment: 'homologacao' | 'producao'
  xml: string
  danfeUrl?: string | null
  createdAt: string
}

interface SefazStatusResult {
  ok?: boolean
  cStat?: string
  xMotivo?: string
  latencyMs?: number
  message?: string
  error?: string
}

const CHANNELS_META = [
  { id: 'site', name: 'Site Tambli', logo: '/tambli-favicon.png' },
  { id: 'mercadolivre', name: 'Mercado Livre', logo: '/logos/mercado-livre.svg' },
  { id: 'shopee', name: 'Shopee', logo: '/logos/shopee.svg' },
  { id: 'magalu', name: 'Magalu', logo: '/logos/magalu.svg' },
  { id: 'shein', name: 'Shein', logo: '/logos/shein.svg' },
]

const DAYS_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

const fmtBRL = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

export default function FlowFiscalOverviewPage() {
  const [period, setPeriod] = useState<PeriodKey>('month')
  const [envFilter, setEnvFilter] = useState<EnvFilter>('all')
  const [search, setSearch] = useState('')
  const [pageSize, setPageSize] = useState<10 | 25 | 50>(10)
  const [currentPage, setCurrentPage] = useState(1)
  const [notes, setNotes] = useState<StoredFiscalNote[]>([])
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0)
  const [emittingTest, setEmittingTest] = useState(false)
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [config, setConfig] = useState<FiscalOverviewConfig | null>(null)
  const [testing, setTesting] = useState(false)
  const [statusRes, setStatusRes] = useState<SefazStatusResult | null>(null)

  const loadData = useCallback(() => {
    fetch('/api/fiscal/sefaz/config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (data) setConfig(data) })
      .catch(() => {})
    fetch('/api/fiscal/sefaz/emit-test', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.notes)) setNotes(data.notes)
      })
      .catch(() => {})
    fetch('/api/fiscal/orders-queue', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (typeof data?.pendingCount === 'number') setPendingOrdersCount(data.pendingCount)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Filtro real por período + ambiente + busca textual
  const filteredNotes = useMemo(() => {
    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
    const q = search.trim().toLowerCase()

    return notes.filter((n) => {
      if (envFilter !== 'all' && n.environment !== envFilter) return false
      const ts = new Date(n.createdAt).getTime()
      if (period === 'today' && ts < startOfToday) return false
      if (period === '7d' && ts < now.getTime() - 7 * 86400000) return false
      if (period === '30d' && ts < now.getTime() - 30 * 86400000) return false
      if (period === 'month' && ts < startOfMonth) return false

      if (q) {
        const hay = `${n.numero} ${n.cliente} ${n.canal} ${n.accessKey} ${n.orderId || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [notes, period, envFilter, search])

  const activeAuthorizedNotes = useMemo(
    () => filteredNotes.filter((n) => n.status === 'authorized'),
    [filteredNotes]
  )
  const rejectedCount = useMemo(
    () => filteredNotes.filter((n) => n.status === 'rejected' || n.status === 'blocked').length,
    [filteredNotes]
  )

  const totalNotes = filteredNotes.length
  const totalPages = Math.max(1, Math.ceil(totalNotes / pageSize))
  const visibleNotes = filteredNotes.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const totalRevenue = activeAuthorizedNotes.reduce((acc, n) => acc + (Number(n.valor) || 0), 0)
  const totalTaxes = activeAuthorizedNotes.reduce((acc, n) => acc + (Number(n.impostos) || 0), 0)

  // Agregação real por canal
  const channelStats = useMemo(() => {
    return CHANNELS_META.map((ch) => {
      const matching = activeAuthorizedNotes.filter((n) => n.canal.toLowerCase() === ch.id)
      return {
        ...ch,
        count: matching.length,
        revenue: matching.reduce((acc, n) => acc + (Number(n.valor) || 0), 0),
      }
    })
  }, [activeAuthorizedNotes])

  // Agregação real por tributo
  const taxSummary = useMemo(() => {
    let icms = 0
    let pisCofins = 0
    let difalFcp = 0
    let ipiSt = 0
    for (const n of activeAuthorizedNotes) {
      if (n.taxBreakdown) {
        icms += n.taxBreakdown.icms || 0
        pisCofins += n.taxBreakdown.pisCofins || 0
        difalFcp += n.taxBreakdown.difalFcp || 0
        ipiSt += n.taxBreakdown.ipiSt || 0
      }
    }
    return [
      { name: 'ICMS destacado (SP e interestadual)', detail: 'Regime normal · CRT 3', amount: icms },
      { name: 'PIS e COFINS', detail: 'Apuração mensal (sujeito a créditos)', amount: pisCofins },
      { name: 'DIFAL e FCP', detail: 'Vendas interestaduais EC 87/2015', amount: difalFcp },
      { name: 'IPI e ICMS-ST', detail: 'Conforme NCM/CEST do produto', amount: ipiSt },
    ]
  }, [activeAuthorizedNotes])

  // Barras reais de emissões por dia da semana
  const dailyChart = useMemo(() => {
    const counts = [0, 0, 0, 0, 0, 0, 0]
    for (const n of activeAuthorizedNotes) {
      const d = new Date(n.createdAt).getDay()
      if (d >= 0 && d <= 6) counts[d] += 1
    }
    const max = Math.max(1, ...counts)
    // Ordem Seg (1) -> Dom (0)
    const order = [1, 2, 3, 4, 5, 6, 0]
    return order.map((dayIdx) => ({
      label: DAYS_LABELS[dayIdx],
      count: counts[dayIdx],
      heightPx: counts[dayIdx] === 0 ? 6 : Math.max(14, Math.round((counts[dayIdx] / max) * 82)),
    }))
  }, [activeAuthorizedNotes])

  const handleEmitTestNote = async () => {
    setEmittingTest(true)
    setStatusRes(null)
    try {
      const res = await fetch('/api/fiscal/sefaz/emit-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'site', valor: 98.0 }),
      })
      const data = await res.json()
      if (res.ok && data.ok && data.note) {
        setStatusRes({
          ok: true,
          cStat: data.sefaz?.cStat || '100',
          xMotivo: `NF-e Nº ${data.note.numero} autorizada na SEFAZ-SP (Prot. ${data.sefaz?.protocolNumber || '-'})`,
          latencyMs: data.sefaz?.latencyMs || 0,
        })
        loadData()
      } else {
        setStatusRes({ ok: false, error: data.error || 'Falha ao gerar NF-e de teste.' })
      }
    } catch {
      setStatusRes({ ok: false, error: 'Erro de rede ao gerar NF-e de teste.' })
    } finally {
      setEmittingTest(false)
    }
  }

  const handleCancelNote = async (note: StoredFiscalNote) => {
    if (note.environment === 'producao') {
      window.alert('Segurança: notas de produção importadas do Bling não podem ser canceladas nesta fase.')
      return
    }
    const just = window.prompt('Informe a justificativa de cancelamento na SEFAZ-SP (mínimo 15 caracteres):', 'Cancelamento de nota emitida em ambiente de homologacao')
    if (!just || just.trim().length < 15) return

    setCancellingId(note.id)
    setStatusRes(null)
    try {
      const res = await fetch('/api/fiscal/sefaz/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventType: 'cancel', invoiceId: note.id, justificativa: just.trim() }),
      })
      const data = await res.json()
      if (res.ok && data.ok) {
        setStatusRes({
          ok: true,
          cStat: data.cancel?.cStat || '135',
          xMotivo: `NF-e Nº ${note.numero} cancelada na SEFAZ-SP (Prot. ${data.cancel?.protocolNumber || '-'})`,
          latencyMs: data.cancel?.latencyMs || 0,
        })
        loadData()
      } else {
        setStatusRes({ ok: false, error: data?.cancel?.xMotivo || data?.error || 'Falha ao cancelar NF-e.' })
      }
    } finally {
      setCancellingId(null)
    }
  }

  const downloadXml = (note: StoredFiscalNote) => {
    if (!note.xml) return
    const blob = new Blob([note.xml], { type: 'application/xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `NFe-${note.accessKey || note.numero}-${note.environment}.xml`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleTestSefaz = async () => {
    setTesting(true)
    setStatusRes(null)
    try {
      const env = config?.environment || 'homologacao'
      const res = await fetch(`/api/fiscal/sefaz/status?env=${env}`)
      setStatusRes(await res.json())
    } catch {
      setStatusRes({ ok: false, error: 'Falha ao consultar SEFAZ-SP.' })
    } finally {
      setTesting(false)
    }
  }

  const btnOutline: React.CSSProperties = {
    height: 36,
    padding: '0 13px',
    borderRadius: 8,
    border: '1px solid #e2e8f0',
    background: '#fff',
    color: '#0f172a',
    fontWeight: 500,
    fontSize: 12.5,
    cursor: 'pointer',
    textDecoration: 'none',
    display: 'inline-flex',
    alignItems: 'center',
  }

  return (
    <div style={{ display: 'grid', gap: 22 }}>
      {/* Barra superior: filtros de período reais + ações */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
          {([
            ['today', 'Hoje'],
            ['7d', '7 dias'],
            ['30d', '30 dias'],
            ['month', 'Este mês'],
            ['all', 'Todo histórico'],
          ] as Array<[PeriodKey, string]>).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => { setPeriod(k); setCurrentPage(1) }}
              style={{
                padding: '4px 0',
                border: 0,
                borderBottom: period === k ? '2px solid #0f172a' : '2px solid transparent',
                background: 'transparent',
                color: period === k ? '#0f172a' : '#64748b',
                fontSize: 13.5,
                fontWeight: period === k ? 600 : 400,
                cursor: 'pointer',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <a href={`/api/fiscal/export-accounting?format=csv&env=${envFilter}`} style={btnOutline}>
            Exportar CSV Contábil
          </a>
          <a href={`/api/fiscal/export-accounting?format=bundle&env=${envFilter}`} style={btnOutline}>
            Pacote XMLs Contábil
          </a>
          <button type="button" onClick={handleEmitTestNote} disabled={emittingTest} style={btnOutline}>
            {emittingTest ? 'Autorizando...' : 'Gerar NF-e de teste'}
          </button>
          <button type="button" onClick={handleTestSefaz} disabled={testing} style={btnOutline}>
            {testing ? 'Consultando...' : 'Testar SEFAZ-SP'}
          </button>
          <Link
            href="/sistema/fiscal/emitir"
            style={{ ...btnOutline, background: '#1d5eff', borderColor: '#1d5eff', color: '#fff', padding: '0 15px' }}
          >
            Emitir NF-e manual
          </Link>
        </div>
      </div>

      {statusRes && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 8,
            border: `1px solid ${statusRes.ok ? '#bbf7d0' : '#fde68a'}`,
            background: statusRes.ok ? '#f0fdf4' : '#fffbeb',
            color: statusRes.ok ? '#166534' : '#92400e',
            fontSize: 13,
          }}
        >
          {statusRes.ok
            ? `SEFAZ-SP (cStat ${statusRes.cStat} — ${statusRes.xMotivo}) · ${statusRes.latencyMs}ms`
            : statusRes.message || statusRes.error || `Retorno SEFAZ: ${statusRes.cStat || ''} ${statusRes.xMotivo || ''}`}
        </div>
      )}

      {/* Faixa única de métricas 100% calculadas do banco */}
      <section
        style={{
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
          padding: '22px 24px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: 20,
        }}
      >
        {[
          { label: 'Faturamento fiscal', value: fmtBRL(totalRevenue), sub: `${activeAuthorizedNotes.length} NF-e autorizadas no filtro` },
          { label: 'Tributos destacados', value: fmtBRL(totalTaxes), sub: 'Sujeito à apuração contábil' },
          { label: 'Documentos no filtro', value: String(totalNotes), sub: `Série ${config?.serie ?? 1} · Próxima Nº ${config?.nextNumber ?? 9} (retida)` },
          { label: 'Pendentes na fila', value: String(pendingOrdersCount), sub: 'Todos os períodos e canais · inclui testes' },
          { label: 'Rejeitadas / Bloqueadas', value: String(rejectedCount), sub: 'Proteção FiscalGate + SEFAZ' },
        ].map((item, idx) => (
          <div
            key={item.label}
            style={{
              borderLeft: idx === 0 ? 'none' : '1px solid #f1f5f9',
              paddingLeft: idx === 0 ? 0 : 20,
            }}
          >
            <div style={{ fontSize: 12.5, color: '#64748b' }}>{item.label}</div>
            <div style={{ fontSize: 22, fontWeight: 600, color: '#0f172a', margin: '8px 0 4px', fontVariantNumeric: 'tabular-nums' }}>
              {item.value}
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8' }}>{item.sub}</div>
          </div>
        ))}
      </section>

      {/* Duas colunas dinâmicas: Emissões/Canais e Tributos */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 20 }}>
        <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '24px 26px', display: 'grid', gap: 20 }}>
          <div>
            <h2 style={{ fontSize: 15, fontWeight: 600, color: '#0f172a', margin: 0 }}>Emissões por dia da semana</h2>
            <p style={{ fontSize: 12.5, color: '#64748b', margin: '4px 0 0' }}>Volume real autorizado no filtro selecionado</p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 12, alignItems: 'end', height: 112, borderBottom: '1px solid #f1f5f9', paddingBottom: 10 }}>
            {dailyChart.map((d) => (
              <div key={d.label} style={{ display: 'grid', justifyItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 11, color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>{d.count || ''}</span>
                <div
                  style={{
                    width: '100%',
                    maxWidth: 28,
                    height: d.heightPx,
                    borderRadius: 4,
                    background: d.count > 0 ? '#1d5eff' : '#e2e8f0',
                    transition: 'height 200ms ease',
                  }}
                />
                <span style={{ fontSize: 12, color: '#64748b' }}>{d.label}</span>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gap: 2 }}>
            <div style={{ fontSize: 12.5, fontWeight: 500, color: '#64748b', marginBottom: 6 }}>Faturamento por canal (autorizadas)</div>
            {channelStats.map((ch) => (
              <div
                key={ch.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '9px 0',
                  borderBottom: '1px solid #f8fafc',
                  fontSize: 13,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: '#0f172a', fontWeight: 500 }}>
                  <img src={ch.logo} alt={ch.name} width={18} height={18} style={{ objectFit: 'contain' }} />
                  {ch.name}
                </span>
                <span style={{ color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>
                  {ch.count} notas · <strong style={{ color: '#0f172a', fontWeight: 600 }}>{fmtBRL(ch.revenue)}</strong>
                </span>
              </div>
            ))}
          </div>
        </section>

        <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '24px 26px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 20 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16 }}>
              <div>
                <h2 style={{ fontSize: 15, fontWeight: 600, color: '#0f172a', margin: 0 }}>Tributos destacados nas NF-e</h2>
                <p style={{ fontSize: 12.5, color: '#64748b', margin: '4px 0 0' }}>Tambli Comercio LTDA · Regime normal (CRT 3)</p>
              </div>
              <span style={{ fontSize: 16, fontWeight: 600, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{fmtBRL(totalTaxes)}</span>
            </div>

            <div>
              {taxSummary.map((tax) => (
                <div
                  key={tax.name}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '13px 0',
                    borderBottom: '1px solid #f1f5f9',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 500, color: '#0f172a' }}>{tax.name}</div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{tax.detail}</div>
                  </div>
                  <span style={{ fontSize: 13.5, fontWeight: 600, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                    {fmtBRL(tax.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: 12.5, color: '#64748b' }}>
            <span>
              Certificado A1:{' '}
              <strong style={{ color: '#0f172a', fontWeight: 600 }}>
                {config?.configured ? 'Ativo' : 'Pendente'}
                {typeof config?.certDaysRemaining === 'number' ? ` (${config.certDaysRemaining}d)` : ''}
              </strong>
            </span>
            <span>Bling travado: Nº 5–8 · Faltam XMLs Nº 1–8</span>
          </div>
        </section>
      </div>

      {/* Tabela de documentos fiscais com busca, filtro de ambiente, DANFE, XML e Cancelamento */}
      <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '24px 26px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
          <h2 style={{ fontSize: 14, fontWeight: 600, color: '#1f2328', margin: 0 }}>Documentos fiscais</h2>
          <div className="fk-inline-toolbar" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'nowrap' }}>
            <input
              type="search"
              className="raw-input"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setCurrentPage(1) }}
              placeholder="Buscar..."
              style={{ height: 32, width: 170, padding: '0 10px', borderRadius: 8, border: '1px solid #d0d7de', background: '#fff', fontSize: 12.5 }}
            />
            <select
              aria-label="Filtrar por ambiente"
              className="raw-select fk-inline-select"
              value={envFilter}
              onChange={(e) => { setEnvFilter(e.target.value as EnvFilter); setCurrentPage(1) }}
              style={{ height: 32, width: 'auto', padding: '0 10px', borderRadius: 8, border: '1px solid #d0d7de', background: '#fff', fontSize: 12.5 }}
            >
              <option value="all">Todos</option>
              <option value="homologacao">Homologação</option>
              <option value="producao">Produção / Bling</option>
            </select>
            <Link href="/sistema/fiscal/pedidos" style={{ fontSize: 12.5, fontWeight: 500, color: '#1d5eff', textDecoration: 'none', whiteSpace: 'nowrap' }}>
              Ver fila →
            </Link>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                <th style={{ padding: '10px 8px', fontWeight: 500 }}>Número / Série</th>
                <th style={{ padding: '10px 8px', fontWeight: 500 }}>Ambiente</th>
                <th style={{ padding: '10px 8px', fontWeight: 500 }}>Canal</th>
                <th style={{ padding: '10px 8px', fontWeight: 500 }}>Cliente</th>
                <th style={{ padding: '10px 8px', fontWeight: 500 }}>Valor</th>
                <th style={{ padding: '10px 8px', fontWeight: 500 }}>Tributos</th>
                <th style={{ padding: '10px 8px', fontWeight: 500 }}>SEFAZ</th>
                <th style={{ padding: '10px 8px', fontWeight: 500 }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {visibleNotes.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: '32px 12px', textAlign: 'center', color: '#94a3b8' }}>
                    Nenhuma nota encontrada para o filtro selecionado.
                  </td>
                </tr>
              ) : (
                visibleNotes.map((n) => (
                  <tr key={n.id} style={{ borderBottom: '1px solid #f1f5f9', color: '#0f172a' }}>
                    <td style={{ padding: '12px 8px', fontVariantNumeric: 'tabular-nums', fontWeight: 500, whiteSpace: 'nowrap' }}>
                      Nº {n.numero} / S{n.serie}
                    </td>
                    <td style={{ padding: '12px 8px', whiteSpace: 'nowrap' }}>
                      <span style={{
                        fontSize: 11.5,
                        fontWeight: 600,
                        padding: '3px 8px',
                        borderRadius: 999,
                        background: n.environment === 'producao' ? '#eff6ff' : '#f8fafc',
                        color: n.environment === 'producao' ? '#1d5eff' : '#475569',
                      }}>
                        {n.sourceSystem === 'bling_import' ? 'Bling (Prod)' : n.environment === 'producao' ? 'Produção' : 'Homologação'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 8px' }}>
                      <img
                        src={CHANNELS_META.find((c) => c.id === n.canal)?.logo || '/tambli-favicon.png'}
                        alt={n.canal}
                        title={CHANNELS_META.find((c) => c.id === n.canal)?.name || n.canal}
                        width={20}
                        height={20}
                        style={{ objectFit: 'contain', display: 'block' }}
                      />
                    </td>
                    <td style={{ padding: '12px 8px', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.cliente}</td>
                    <td style={{ padding: '12px 8px', fontVariantNumeric: 'tabular-nums', fontWeight: 500, whiteSpace: 'nowrap' }}>{fmtBRL(n.valor)}</td>
                    <td style={{ padding: '12px 8px', fontVariantNumeric: 'tabular-nums', color: '#64748b', whiteSpace: 'nowrap' }}>{fmtBRL(n.impostos)}</td>
                    <td style={{ padding: '12px 8px', color: n.status === 'cancelled' ? '#dc2626' : '#166534', fontWeight: 500 }}>{n.sefazStatus}</td>
                    <td style={{ padding: '12px 8px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        {n.danfeUrl && (
                          <a
                            href={n.danfeUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{ height: 28, padding: '0 9px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#fff', color: '#0f172a', fontSize: 12, fontWeight: 500, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
                          >
                            DANFE
                          </a>
                        )}
                        {n.xml && (
                          <button
                            type="button"
                            onClick={() => downloadXml(n)}
                            style={{ height: 28, padding: '0 9px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#fff', color: '#1d5eff', fontSize: 12, fontWeight: 500, cursor: 'pointer' }}
                          >
                            XML
                          </button>
                        )}
                        {n.status === 'authorized' && n.environment === 'homologacao' && n.protocolNumber && (
                          <button
                            type="button"
                            disabled={cancellingId === n.id}
                            onClick={() => handleCancelNote(n)}
                            style={{ height: 28, padding: '0 9px', borderRadius: 6, border: '1px solid #fecaca', background: '#fff', color: '#dc2626', fontSize: 12, fontWeight: 500, cursor: 'pointer' }}
                          >
                            {cancellingId === n.id ? '...' : 'Cancelar'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginação */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 14, paddingTop: 14, borderTop: '1px solid #f1f5f9', fontSize: 12.5, color: '#64748b' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
            <span>Exibir</span>
            <select
              aria-label="Notas por página"
              className="raw-select fk-inline-select"
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value) as 10 | 25 | 50); setCurrentPage(1) }}
              style={{ height: 30, width: 'auto', padding: '0 8px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#fff', color: '#0f172a', fontSize: 12.5 }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
            <span>por página · {totalNotes} notas</span>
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
    </div>
  )
}
