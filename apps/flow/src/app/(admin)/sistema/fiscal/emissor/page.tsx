'use client'

import React, { useEffect, useState } from 'react'

interface EmitterData {
  razaoSocial: string
  cnpj: string
  ie: string
  regimeTributario?: string
  cnae?: string
  naturezaOperacao?: string
  serie: number
  nextNumber: number
  logradouro?: string
  numero?: string
  complemento?: string
  bairro?: string
  municipio?: string
  cMun?: string
  cep?: string
}

export default function FlowFiscalEmissorPage() {
  const [data, setData] = useState<EmitterData>({
    razaoSocial: 'Tambli Comercio LTDA',
    cnpj: '38.068.360/0001-06',
    ie: '162444428114',
    regimeTributario: 'Regime normal (CRT 3)',
    cnae: '4753900',
    naturezaOperacao: 'Venda de mercadoria a não contribuinte',
    serie: 1,
    nextNumber: 9,
  })

  useEffect(() => {
    fetch('/api/fiscal/sefaz/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => { if (res) setData((prev) => ({ ...prev, ...res })) })
      .catch(() => {})
  }, [])

  const rows: Array<{ label: string; value: string }> = [
    { label: 'Razão social', value: data.razaoSocial },
    { label: 'CNPJ', value: data.cnpj },
    { label: 'Inscrição estadual (IE)', value: data.ie || '—' },
    { label: 'Regime tributário', value: data.regimeTributario || 'Regime normal (CRT 3)' },
    { label: 'CNAE principal', value: data.cnae || '4753900' },
    { label: 'Natureza de operação padrão', value: data.naturezaOperacao || 'Venda de mercadoria a não contribuinte' },
    { label: 'Endereço fiscal', value: [data.logradouro, data.numero, data.complemento, data.bairro].filter(Boolean).join(', ') || '—' },
    { label: 'Município / UF / IBGE', value: `${data.municipio || '—'} / SP · IBGE ${data.cMun || '—'} · CEP ${data.cep || '—'}` },
    { label: 'Série e próxima numeração', value: `Série ${data.serie} · Próximo Nº ${data.nextNumber}` },
  ]

  return (
    <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '24px 26px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 20 }}>
        <div>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: '#0f172a', margin: 0 }}>Dados do emissor</h2>
          <p style={{ fontSize: 12.5, color: '#64748b', margin: '4px 0 0' }}>
            Visualização protegida (somente leitura). Alterações cadastrais exigem auditoria administrativa.
          </p>
        </div>
        <span style={{ fontSize: 12, color: '#64748b' }}>Somente leitura</span>
      </div>

      <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px 24px', margin: 0 }}>
        {rows.map((row) => (
          <div key={row.label} style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: 12 }}>
            <dt style={{ fontSize: 12, color: '#64748b', fontWeight: 400, marginBottom: 4 }}>{row.label}</dt>
            <dd style={{ fontSize: 13.5, color: '#0f172a', fontWeight: 500, margin: 0 }}>{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
