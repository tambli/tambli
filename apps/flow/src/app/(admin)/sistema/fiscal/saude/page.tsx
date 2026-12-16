'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { validateAndSimulateTax } from '@/lib/fiscal/taxValidator'

const fmtBRL = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

interface AccountantReview {
  id: string
  topic: string
  current_value: string
  status: 'pending' | 'approved' | 'rejected'
  notes?: string
  reviewed_by?: string
  reviewed_at?: string
}

interface CatalogAuditItem {
  sku: string
  name: string
  source: string
  hasProfile: boolean
  ncm: string | null
  suggestedNcm: string | null
  confidencePct: number
  approvalStatus: string
  issues: string[]
}

export default function FlowFiscalSaudePage() {
  const [channel, setChannel] = useState('site')
  const [uf, setUf] = useState('SP')
  const [ncm, setNcm] = useState('85181090')
  const [hasSt, setHasSt] = useState(false)
  const [cest, setCest] = useState('')
  const [price, setPrice] = useState(98)
  const [qty, setQty] = useState(1)

  const [loadingReal, setLoadingReal] = useState(true)
  const [knowledgeStats, setKnowledgeStats] = useState<{
    version: string
    updatedAt: string
    totalNcms: number
    totalCests: number
    approvedRules: number
    pendingRules: number
  } | null>(null)
  const [reviews, setReviews] = useState<AccountantReview[]>([])
  const [catalogAudit, setCatalogAudit] = useState<CatalogAuditItem[]>([])
  const [invoiceSummary, setInvoiceSummary] = useState<{
    total: number
    authorized: number
    cancelled: number
    rejected: number
    blingImported: number
  } | null>(null)
  const [xmlImportText, setXmlImportText] = useState('')
  const [xmlMode, setXmlMode] = useState<'bling' | 'inbound'>('bling')
  const [actionMsg, setActionMsg] = useState<string | null>(null)

  const loadHealthData = useCallback(async () => {
    setLoadingReal(true)
    try {
      const res = await fetch('/api/fiscal/accountant', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        setKnowledgeStats(data.knowledgeStats || null)
        setReviews(data.accountantReviews || [])
        setCatalogAudit(data.catalogAudit || [])
        setInvoiceSummary(data.invoiceSummary || null)
      }
    } finally {
      setLoadingReal(false)
    }
  }, [])

  useEffect(() => {
    loadHealthData()
  }, [loadHealthData])

  const handleSaveSuggestedSku = async (item: CatalogAuditItem) => {
    if (!item.suggestedNcm) return
    setActionMsg(null)
    const res = await fetch('/api/fiscal/accountant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'upsert_sku_profile',
        sku: item.sku,
        productName: item.name,
        ncm: item.suggestedNcm,
        approve: false,
      }),
    })
    if (res.ok) {
      setActionMsg(`Ficha fiscal do SKU ${item.sku} salva com NCM ${item.suggestedNcm} (aguardando visto contábil).`)
      await loadHealthData()
    }
  }

  const handleXmlImport = async () => {
    if (!xmlImportText.trim()) return
    setActionMsg(null)
    const endpoint = xmlMode === 'bling' ? '/api/fiscal/bling/import' : '/api/fiscal/inbound'
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ xml: xmlImportText }),
    })
    const data = await res.json()
    if (res.ok && data.ok) {
      setActionMsg(
        xmlMode === 'bling'
          ? `XML do Bling importado e reconciliado com sucesso (${data.count} nota).`
          : `NF-e de Entrada importada com sucesso. ${data.creditNotice || ''}`
      )
      setXmlImportText('')
      await loadHealthData()
    } else {
      setActionMsg(data.error || 'Falha ao importar XML.')
    }
  }

  const sim = useMemo(
    () =>
      validateAndSimulateTax({
        emitterCnpj: '38068360000106',
        emitterIe: '162444428114',
        emitterCrt: '3',
        recipientDoc: '00000000191',
        recipientUf: uf,
        channel,
        ncm,
        cest,
        hasSt,
        unitPrice: price,
        quantity: qty,
      }),
    [channel, uf, ncm, hasSt, cest, price, qty]
  )

  const inputStyle: React.CSSProperties = {
    height: 38,
    padding: '0 12px',
    borderRadius: 8,
    border: '1px solid #e2e8f0',
    background: '#f8fafc',
    fontSize: 13,
    color: '#0f172a',
  }

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {actionMsg && (
        <div style={{ padding: '12px 16px', borderRadius: 10, background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', fontSize: 13 }}>
          {actionMsg}
        </div>
      )}

      {/* 1. Indicadores Reais de Saúde Fiscal */}
      <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '22px 24px', display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 700, color: '#0f172a', margin: 0 }}>Saúde fiscal</h2>
            <p style={{ fontSize: 12.5, color: '#64748b', margin: '5px 0 0' }}>Notas, regras e produtos em um só lugar.</p>
          </div>
          <button
            type="button"
            onClick={loadHealthData}
            style={{ height: 34, padding: '0 14px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', fontSize: 12.5, fontWeight: 500, cursor: 'pointer' }}
          >
            {loadingReal ? 'Atualizando...' : 'Atualizar indicadores'}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: 16 }}>
          {[
            { label: 'NF-e autorizadas', value: `${invoiceSummary?.authorized ?? 0}`, sub: `${invoiceSummary?.cancelled ?? 0} canceladas · ${invoiceSummary?.rejected ?? 0} rejeitadas` },
            { label: 'Regras fiscais', value: `${knowledgeStats?.approvedRules ?? 0} aprovadas`, sub: `${knowledgeStats?.pendingRules ?? 0} aguardam revisão` },
            { label: 'Revisões contábeis', value: `${reviews.filter((r) => r.status !== 'approved').length} pendentes`, sub: 'Produção depende do visto formal' },
            { label: 'Produtos', value: `${catalogAudit.length} auditados`, sub: `${catalogAudit.filter((c) => c.hasProfile).length} com ficha fiscal` },
          ].map((item) => (
            <div key={item.label} style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: 10 }}>
              <div style={{ fontSize: 12, color: '#64748b' }}>{item.label}</div>
              <div style={{ fontSize: 17, fontWeight: 600, color: '#0f172a', margin: '4px 0 2px', fontVariantNumeric: 'tabular-nums' }}>{item.value}</div>
              <div style={{ fontSize: 11.5, color: '#94a3b8' }}>{item.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Central de Pendências Contábeis (Persistida no Banco — Bloqueia Produção até Aprovação) */}
      <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '22px 24px', display: 'grid', gap: 14 }}>
        <div>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: '#0f172a', margin: 0 }}>Revisão contábil</h2>
          <p style={{ fontSize: 12.5, color: '#64748b', margin: '5px 0 0' }}>Produção bloqueada até aprovação formal das pendências.</p>
        </div>
        <details>
          <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#1d5eff', padding: '8px 0' }}>
            Ver {reviews.filter((r) => r.status !== 'approved').length} pendências e {reviews.filter((r) => r.status === 'approved').length} aprovações
          </summary>
        <div style={{ display: 'grid', gap: 10, paddingTop: 10 }}>
          {reviews.map((rev) => (
            <div key={rev.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, padding: '12px 14px', borderRadius: 10, border: '1px solid #e2e8f0' }}>
              <div style={{ maxWidth: 680 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: '#0f172a' }}>{rev.topic}</div>
                <details style={{ marginTop: 5 }}>
                  <summary style={{ cursor: 'pointer', fontSize: 12, color: '#64748b' }}>Ver configuração</summary>
                  <div style={{ fontSize: 12.5, color: '#334155', marginTop: 5 }}>{rev.current_value}</div>
                  {rev.notes && <div style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>{rev.notes}</div>}
                </details>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{
                  fontSize: 12,
                  fontWeight: 600,
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: rev.status === 'approved' ? '#f0fdf4' : '#fffbeb',
                  color: rev.status === 'approved' ? '#166534' : '#92400e',
                }}>
                  {rev.status === 'approved' ? 'Aprovado' : 'Pendente contador'}
                </span>
              </div>
            </div>
          ))}
          {reviews.length === 0 && !loadingReal && (
            <div style={{ fontSize: 12.5, color: '#94a3b8' }}>Aplique a migration da Rodada 6 para carregar os tópicos contábeis iniciais.</div>
          )}
        </div>
        </details>
      </section>

      {/* 3. Auditoria Fiscal dos Produtos do Catálogo Mestre & Anúncios */}
      <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '22px 24px', display: 'grid', gap: 14 }}>
        <div>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: '#0f172a', margin: 0 }}>Produtos para revisar</h2>
          <p style={{ fontSize: 12.5, color: '#64748b', margin: '5px 0 0' }}>Confira NCM e regras antes de emitir.</p>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                <th style={{ padding: '8px 6px' }}>SKU</th>
                <th style={{ padding: '8px 6px' }}>Produto</th>
                <th style={{ padding: '8px 6px' }}>NCM Atual</th>
                <th style={{ padding: '8px 6px' }}>NCM sugerido</th>
                <th style={{ padding: '8px 6px' }}>Situação</th>
                <th style={{ padding: '8px 6px' }}>Ação</th>
              </tr>
            </thead>
            <tbody>
              {catalogAudit.slice(0, 15).map((it) => (
                <tr key={it.sku} style={{ borderBottom: '1px solid #f8fafc' }}>
                  <td style={{ padding: '8px 6px', fontWeight: 500 }}>{it.sku}</td>
                  <td style={{ padding: '8px 6px' }}>{it.name}</td>
                  <td style={{ padding: '8px 6px' }}>{it.ncm || '—'}</td>
                  <td style={{ padding: '8px 6px' }}>
                    {it.suggestedNcm ? `${it.suggestedNcm} (${it.confidencePct}%)` : 'Requer análise manual'}
                  </td>
                  <td style={{ padding: '8px 6px', color: it.approvalStatus === 'approved' ? '#166534' : '#92400e' }}>
                    {it.issues.join(' · ') || 'Validado'}
                  </td>
                  <td style={{ padding: '8px 6px' }}>
                    {!it.hasProfile && it.suggestedNcm && (
                      <button
                        type="button"
                        onClick={() => handleSaveSuggestedSku(it)}
                        style={{ height: 28, padding: '0 10px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', fontSize: 11.5, cursor: 'pointer' }}
                      >
                        Salvar ficha
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {catalogAudit.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ padding: '18px 8px', textAlign: 'center', color: '#94a3b8' }}>
                    Nenhum produto pendente ou aguardando leitura do catálogo.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Importação de XML (Reconciliação Bling & Notas Fiscais de Entrada) */}
      <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '22px 24px', display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ fontSize: 15, fontWeight: 600, color: '#0f172a', margin: 0 }}>Importar XML</h2>
            <p style={{ fontSize: 12.5, color: '#64748b', margin: '5px 0 0' }}>Histórico Bling ou nota de entrada.</p>
          </div>
        </div>
        <details>
          <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#1d5eff', padding: '8px 0' }}>Abrir importação</summary>
        <div style={{ display: 'grid', gap: 12, paddingTop: 12 }}>
          <select value={xmlMode} onChange={(e) => setXmlMode(e.target.value as 'bling' | 'inbound')} style={inputStyle}>
            <option value="bling">Reconciliar NF-e emitida no Bling</option>
            <option value="inbound">Importar NF-e de Entrada (Fornecedor)</option>
          </select>
        <textarea
          rows={4}
          value={xmlImportText}
          onChange={(e) => setXmlImportText(e.target.value)}
          placeholder="Cole aqui o conteúdo do arquivo XML autorizado (<nfeProc>...</nfeProc>)"
          style={{ width: '100%', padding: 12, borderRadius: 8, border: '1px solid #e2e8f0', background: '#f8fafc', fontSize: 12.5, fontFamily: 'monospace' }}
        />
        <div>
          <button
            type="button"
            onClick={handleXmlImport}
            style={{ height: 36, padding: '0 16px', borderRadius: 8, border: 0, background: '#1d5eff', color: '#fff', fontSize: 13, fontWeight: 500, cursor: 'pointer' }}
          >
            Validar e importar XML
          </button>
        </div>
        </div>
        </details>
      </section>

      {/* 5. Simulador Tributário */}
      <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '22px 24px', display: 'grid', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: '#0f172a', margin: 0 }}>Simulador tributário</h2>
          <p style={{ fontSize: 12.5, color: '#64748b', margin: '5px 0 0' }}>Confira uma operação antes da emissão.</p>
        </div>
        <details>
          <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#1d5eff', padding: '8px 0' }}>Abrir simulador</summary>
        <div style={{ display: 'grid', gap: 16, paddingTop: 12 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
          <label style={{ display: 'grid', gap: 5, fontSize: 12, color: '#64748b' }}>
            Canal
            <select value={channel} onChange={(e) => setChannel(e.target.value)} style={inputStyle}>
              <option value="site">Site Tambli</option>
              <option value="mercadolivre">Mercado Livre</option>
              <option value="shopee">Shopee</option>
              <option value="magalu">Magalu</option>
              <option value="shein">Shein</option>
            </select>
          </label>
          <label style={{ display: 'grid', gap: 5, fontSize: 12, color: '#64748b' }}>
            UF destino
            <input maxLength={2} value={uf} onChange={(e) => setUf(e.target.value.toUpperCase())} style={inputStyle} />
          </label>
          <label style={{ display: 'grid', gap: 5, fontSize: 12, color: '#64748b' }}>
            NCM (8 dígitos)
            <input value={ncm} onChange={(e) => setNcm(e.target.value)} style={inputStyle} />
          </label>
          <label style={{ display: 'grid', gap: 5, fontSize: 12, color: '#64748b' }}>
            Preço unitário (R$)
            <input type="number" step="0.01" min="0" value={price} onChange={(e) => setPrice(Number(e.target.value))} style={inputStyle} />
          </label>
          <label style={{ display: 'grid', gap: 5, fontSize: 12, color: '#64748b' }}>
            Quantidade
            <input type="number" min="1" value={qty} onChange={(e) => setQty(Number(e.target.value))} style={inputStyle} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#334155', paddingTop: 18 }}>
            <input type="checkbox" checked={hasSt} onChange={(e) => setHasSt(e.target.checked)} />
            Produto com ST
          </label>
          {hasSt && (
            <label style={{ display: 'grid', gap: 5, fontSize: 12, color: '#64748b' }}>
              CEST (7 dígitos)
              <input value={cest} onChange={(e) => setCest(e.target.value)} placeholder="2105300" style={inputStyle} />
            </label>
          )}
        </div>

        <div style={{ background: '#f8fafc', borderRadius: 10, padding: '14px 16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12, fontSize: 12.5 }}>
          <div><span style={{ color: '#64748b' }}>CFOP / CST:</span> <strong>{sim.cfop} / {sim.cstOrCsosn}</strong></div>
          <div><span style={{ color: '#64748b' }}>ICMS ({sim.icmsRatePct}%):</span> <strong>{fmtBRL(sim.icmsAmount)}</strong></div>
          <div><span style={{ color: '#64748b' }}>DIFAL + FCP:</span> <strong>{fmtBRL(sim.difalAmount + sim.fcpAmount)}</strong></div>
          <div><span style={{ color: '#64748b' }}>PIS + COFINS:</span> <strong>{fmtBRL(sim.pisAmount + sim.cofinsAmount)}</strong></div>
          <div><span style={{ color: '#64748b' }}>Total estimado:</span> <strong>{fmtBRL(sim.totalEstimatedTax)}</strong></div>
          <div>
            <span style={{ color: '#64748b' }}>FiscalGate:</span>{' '}
            <strong style={{ color: sim.blocked ? '#dc2626' : '#166534' }}>
              {sim.blocked ? 'Bloqueado' : 'Aprovado'}
            </strong>
          </div>
        </div>
        </div>
        </details>
      </section>
    </div>
  )
}
