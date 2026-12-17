'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'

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
  sefazStatus: string
  environment: 'homologacao' | 'producao'
  xml: string
  danfeUrl?: string | null
  createdAt: string
}

type EmitStep = 'operacao' | 'cliente' | 'itens' | 'revisao' | 'emitida'
type CanalId = 'presencial' | 'site' | 'mercadolivre' | 'shopee' | 'magalu' | 'shein'

interface ManualItem {
  id: string
  codigo: string
  descricao: string
  unidade: string
  quantidade: number
  valorUnitario: number
  ncm: string
}

const CANAIS: Array<{ id: CanalId; label: string; desc: string; logo: string; defaultPres: '1' | '2' | '9' }> = [
  { id: 'presencial', label: 'Venda presencial', desc: 'Balcão ou cliente direto', logo: '/tambli-favicon.png', defaultPres: '1' },
  { id: 'site', label: 'Site Tambli', desc: 'Loja própria online', logo: '/tambli-favicon.png', defaultPres: '2' },
  { id: 'mercadolivre', label: 'Mercado Livre', desc: 'Pedido do marketplace', logo: '/logos/mercado-livre.svg', defaultPres: '9' },
  { id: 'shopee', label: 'Shopee', desc: 'Pedido do marketplace', logo: '/logos/shopee.svg', defaultPres: '9' },
  { id: 'magalu', label: 'Magalu', desc: 'Pedido do marketplace', logo: '/logos/magalu.svg', defaultPres: '9' },
  { id: 'shein', label: 'Shein', desc: 'Pedido do marketplace', logo: '/logos/shein.svg', defaultPres: '9' },
]

const STEP_PROGRESS: Record<EmitStep, number> = {
  operacao: 25,
  cliente: 50,
  itens: 75,
  revisao: 92,
  emitida: 100,
}

const fmtBRL = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

export default function FlowFiscalEmitirManualPage() {
  const [showWizard, setShowWizard] = useState(false)
  const [linkedOrderId, setLinkedOrderId] = useState('')
  const [notes, setNotes] = useState<StoredFiscalNote[]>([])
  const [loadingNotes, setLoadingNotes] = useState(true)
  const [searchNotes, setSearchNotes] = useState('')
  const [envFilter, setEnvFilter] = useState<'all' | 'homologacao' | 'producao'>('all')
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [listFeedback, setListFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const loadNotes = useCallback(async () => {
    setLoadingNotes(true)
    try {
      const res = await fetch('/api/fiscal/sefaz/emit-test', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data?.notes)) setNotes(data.notes)
      }
    } finally {
      setLoadingNotes(false)
    }
  }, [])

  useEffect(() => {
    loadNotes()
  }, [loadNotes])

  const filteredNotes = useMemo(() => {
    const q = searchNotes.trim().toLowerCase()
    return notes.filter((n) => {
      if (envFilter !== 'all' && n.environment !== envFilter) return false
      if (q) {
        const hay = `${n.numero} ${n.cliente} ${n.canal} ${n.accessKey} ${n.orderId || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [notes, searchNotes, envFilter])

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

  const handleCancelNote = async (note: StoredFiscalNote) => {
    if (note.environment === 'producao') return
    const just = window.prompt(
      'Justificativa de cancelamento na SEFAZ-SP (mínimo 15 caracteres):',
      'Cancelamento de nota emitida em ambiente de homologacao'
    )
    if (!just || just.trim().length < 15) return
    setCancellingId(note.id)
    setListFeedback(null)
    try {
      const res = await fetch('/api/fiscal/sefaz/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventType: 'cancel', invoiceId: note.id, justificativa: just.trim() }),
      })
      const data = await res.json()
      if (res.ok && data.ok) {
        setListFeedback({ ok: true, text: `NF-e Nº ${note.numero} cancelada na SEFAZ-SP (cStat ${data.cancel?.cStat || '135'}).` })
        await loadNotes()
      } else {
        setListFeedback({ ok: false, text: data?.cancel?.xMotivo || data?.error || 'Falha ao cancelar NF-e.' })
      }
    } finally {
      setCancellingId(null)
    }
  }

  const [step, setStep] = useState<EmitStep>('operacao')

  const [canal, setCanal] = useState<CanalId>('presencial')
  const [natureza, setNatureza] = useState('Venda de mercadoria a não contribuinte')
  const [finalidade, setFinalidade] = useState<'1' | '4'>('1')
  const [refNFe, setRefNFe] = useState('')
  const [indPres, setIndPres] = useState<'1' | '2' | '9'>('1')

  const [tipoPessoa, setTipoPessoa] = useState<'F' | 'J'>('F')
  const [destNome, setDestNome] = useState('')
  const [destDoc, setDestDoc] = useState('')
  const [destEmail, setDestEmail] = useState('')
  const [destCep, setDestCep] = useState('')
  const [destUf, setDestUf] = useState('SP')
  const [destMunicipio, setDestMunicipio] = useState('')
  const [destCMun, setDestCMun] = useState('')
  const [destBairro, setDestBairro] = useState('')
  const [destLogradouro, setDestLogradouro] = useState('')
  const [destNumero, setDestNumero] = useState('')
  const [destComplemento, setDestComplemento] = useState('')
  const [cepLoading, setCepLoading] = useState(false)

  const [items, setItems] = useState<ManualItem[]>([
    { id: '1', codigo: 'AVULSO-01', descricao: '', unidade: 'UN', quantidade: 1, valorUnitario: 0, ncm: '' },
  ])
  const [frete, setFrete] = useState(0)
  const [desconto, setDesconto] = useState(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [emittedKey, setEmittedKey] = useState<string>('')
  const [emittedProtocol, setEmittedProtocol] = useState<string>('')
  const [emittedNumero, setEmittedNumero] = useState<number | null>(null)
  const [emittedDanfeUrl, setEmittedDanfeUrl] = useState<string>('')
  const [emitting, setEmitting] = useState(false)
  const [ncmHint, setNcmHint] = useState<Record<string, string>>({})

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const orderId = params.get('orderId')?.trim()
    const channel = params.get('channel')
    if (!orderId) return
    setLinkedOrderId(orderId)
    setShowWizard(true)
    const selectedChannel = CANAIS.find((c) => c.id === channel)
    if (selectedChannel) {
      setCanal(selectedChannel.id)
      setIndPres(selectedChannel.defaultPres)
    }
    fetch(`/api/fiscal/order-prefill?orderId=${encodeURIComponent(orderId)}&channel=${encodeURIComponent(channel || 'mercadolivre')}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((prefill) => {
        if (!prefill) return
        const c = prefill.customer || {}
        if (c.name) setDestNome(c.name)
        if (c.doc) {
          setDestDoc(c.doc)
          if (String(c.doc).replace(/\D/g, '').length === 14) setTipoPessoa('J')
        }
        if (c.email) setDestEmail(c.email)
        if (c.cep) setDestCep(c.cep)
        if (c.uf) setDestUf(c.uf)
        if (c.municipio) setDestMunicipio(c.municipio)
        if (c.codigoIbge) setDestCMun(c.codigoIbge)
        if (c.bairro) setDestBairro(c.bairro)
        if (c.endereco) setDestLogradouro(c.endereco)
        if (c.numero) setDestNumero(c.numero)
        if (c.complemento) setDestComplemento(c.complemento)
        if (Array.isArray(prefill.items) && prefill.items.length > 0) {
          setItems(
            prefill.items.map((it: { sku?: string; descricao?: string; ncm?: string; quantidade?: number; valorUnitario?: number }) => ({
              sku: it.sku || '',
              descricao: it.descricao || '',
              ncm: it.ncm || '',
              quantidade: Number(it.quantidade || 1),
              valorUnitario: Number(it.valorUnitario || 0),
              origem: '0',
            }))
          )
        }
      })
      .catch(() => {})
  }, [])

  const cfop =
    finalidade === '4'
      ? destUf.toUpperCase() === 'SP' ? '1202' : '2202'
      : destUf.toUpperCase() === 'SP' ? '5102' : '6102'
  const totalProdutos = items.reduce((acc, it) => acc + (Number(it.quantidade) || 0) * (Number(it.valorUnitario) || 0), 0)
  const totalNota = Math.max(0, totalProdutos + (Number(frete) || 0) - (Number(desconto) || 0))

  const handleSelectCanal = (c: (typeof CANAIS)[number]) => {
    setCanal(c.id)
    setIndPres(c.defaultPres)
  }

  const handleCepBlur = async () => {
    const digits = destCep.replace(/\D/g, '')
    if (digits.length !== 8) return
    setCepLoading(true)
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`)
      const data = await res.json()
      if (data && !data.erro) {
        if (data.uf) setDestUf(data.uf)
        if (data.localidade) setDestMunicipio(data.localidade)
        if (data.ibge) setDestCMun(String(data.ibge))
        if (data.bairro) setDestBairro(data.bairro)
        if (data.logradouro) setDestLogradouro(data.logradouro)
      }
    } catch {
      // ignora erro ViaCEP
    } finally {
      setCepLoading(false)
    }
  }

  const updateItem = (id: string, patch: Partial<ManualItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)))
  }

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      { id: String(Date.now()), codigo: `AVULSO-0${prev.length + 1}`, descricao: '', unidade: 'UN', quantidade: 1, valorUnitario: 0, ncm: '' },
    ])
  }

  const removeItem = (id: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((it) => it.id !== id) : prev))
  }

  const goNextFromCliente = () => {
    if (!destNome.trim() || ![11, 14].includes(destDoc.replace(/\D/g, '').length) || !destMunicipio.trim() || !/^\d{7}$/.test(destCMun) || !destBairro.trim() || !destLogradouro.trim() || !destNumero.trim() || !/^\d{8}$/.test(destCep.replace(/\D/g, ''))) {
      setErrorMsg('Preencha nome, CPF/CNPJ, CEP, município e código IBGE, bairro, endereço e número com os dados reais do pedido.')
      return
    }
    setErrorMsg(null)
    setStep('itens')
  }

  const goNextFromItens = () => {
    const invalid = items.some((it) => !it.descricao.trim() || !it.ncm.trim() || !(Number(it.valorUnitario) > 0))
    if (invalid) {
      setErrorMsg('Informe descrição, NCM (8 dígitos) e preço unitário de todos os itens.')
      return
    }
    setErrorMsg(null)
    setStep('revisao')
  }

  const suggestItemNcm = async (item: ManualItem) => {
    if (!item.descricao.trim()) {
      setErrorMsg('Preencha a descrição do produto antes de consultar a classificação fiscal.')
      return
    }
    setErrorMsg(null)
    try {
      const res = await fetch('/api/fiscal/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sku: item.codigo, name: item.descricao }),
      })
      const data = await res.json()
      const rec = data?.classification?.recommended
      if (rec?.ncm) {
        updateItem(item.id, { ncm: rec.ncm })
        setNcmHint((prev) => ({
          ...prev,
          [item.id]: `Sugerido ${rec.ncm} (${rec.confidencePct}% confiança) · ${rec.legalBasis} · Revisão contábil obrigatória para produção.`,
        }))
      } else {
        setNcmHint((prev) => ({
          ...prev,
          [item.id]: data?.classification?.warnings?.[0] || 'Sem NCM sugerido com segurança — consultar contador.',
        }))
      }
    } catch {
      setErrorMsg('Falha ao consultar o motor de classificação fiscal.')
    }
  }

  const handleEmit = async () => {
    setErrorMsg(null)
    setEmitting(true)
    try {
      const res = await fetch('/api/fiscal/sefaz/emit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          environment: 'homologacao',
          channel: canal,
          orderId: linkedOrderId || undefined,
          naturezaOperacao: natureza,
          finNFe: finalidade,
          refNFe: finalidade === '4' ? refNFe : undefined,
          indPres,
          recipient: {
            name: destNome,
            cpfCnpj: destDoc,
            email: destEmail,
            uf: destUf,
            city: destMunicipio,
            cMun: destCMun,
            neighborhood: destBairro,
            street: destLogradouro,
            number: destNumero,
            cep: destCep,
          },
          items: items.map((it) => ({
            sku: it.codigo,
            description: it.descricao,
            ncm: it.ncm,
            unit: it.unidade,
            quantity: it.quantidade,
            unitPrice: it.valorUnitario,
          })),
          freight: frete,
          discount: desconto,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        setErrorMsg(data?.error || `Rejeição SEFAZ (${data?.cStat || 'Erro'}): ${data?.xMotivo || 'Verifique os dados fiscais.'}`)
        return
      }
      setEmittedKey(data.accessKey || '')
      setEmittedProtocol(data.protocolNumber || '')
      setEmittedNumero(data.numero || null)
      setEmittedDanfeUrl(data.danfeUrl || '')
      setStep('emitida')
    } catch {
      setErrorMsg('Erro de comunicação ao transmitir NF-e para o pipeline fiscal.')
    } finally {
      setEmitting(false)
    }
  }

  const resetAll = () => {
    setDestNome('')
    setDestDoc('')
    setDestEmail('')
    setDestCep('')
    setDestMunicipio('')
    setDestCMun('')
    setDestBairro('')
    setDestLogradouro('')
    setDestNumero('')
    setDestComplemento('')
    setItems([{ id: '1', codigo: 'AVULSO-01', descricao: '', unidade: 'UN', quantidade: 1, valorUnitario: 0, ncm: '' }])
    setFrete(0)
    setDesconto(0)
    setEmittedKey('')
    setLinkedOrderId('')
    setErrorMsg(null)
    setStep('operacao')
  }

  const inputStyle: React.CSSProperties = {
    height: 42,
    padding: '0 14px',
    borderRadius: 10,
    border: '1px solid #e2e8f0',
    background: '#f8fafc',
    color: '#0f172a',
    fontSize: 13.5,
    outline: 'none',
    transition: 'all 160ms cubic-bezier(0.16, 1, 0.3, 1)',
  }

  const shellStyle: React.CSSProperties = {
    maxWidth: 720,
    margin: '12px auto 0',
    background: '#fff',
    border: '1px solid rgba(226, 232, 240, 0.9)',
    borderRadius: 16,
    overflow: 'hidden',
  }

  const btnPrimary: React.CSSProperties = {
    height: 42,
    padding: '0 24px',
    borderRadius: 10,
    border: 0,
    background: '#1D5EFF',
    color: '#fff',
    fontWeight: 500,
    fontSize: 13.5,
    cursor: 'pointer',
    transition: 'all 160ms cubic-bezier(0.16, 1, 0.3, 1)',
  }

  const btnGhost: React.CSSProperties = {
    height: 42,
    padding: '0 16px',
    borderRadius: 10,
    border: '1px solid #e2e8f0',
    background: '#fff',
    color: '#475569',
    fontWeight: 500,
    fontSize: 13.5,
    cursor: 'pointer',
  }

  if (!showWizard) {
    return (
      <div style={{ display: 'grid', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <h2 style={{ fontSize: 14, fontWeight: 600, color: '#1f2328', margin: 0 }}>Notas fiscais</h2>
          <button
            type="button"
            onClick={() => { resetAll(); setShowWizard(true) }}
            style={btnPrimary}
          >
            + Criar nova NF-e
          </button>
        </div>

        {listFeedback && (
          <div style={{ padding: '12px 14px', borderRadius: 10, background: listFeedback.ok ? '#f0fdf4' : '#fef2f2', color: listFeedback.ok ? '#166534' : '#991b1b', fontSize: 13 }}>
            {listFeedback.text}
          </div>
        )}

        <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '20px 22px', display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <input
              type="search"
              className="raw-input"
              value={searchNotes}
              onChange={(e) => setSearchNotes(e.target.value)}
              placeholder="Buscar..."
              style={{ height: 32, width: 200, padding: '0 10px', borderRadius: 8, border: '1px solid #d0d7de', background: '#fff', fontSize: 12.5 }}
            />
            <div className="fk-inline-toolbar" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'nowrap' }}>
              <select
                aria-label="Filtrar ambiente"
                className="raw-select fk-inline-select"
                value={envFilter}
                onChange={(e) => setEnvFilter(e.target.value as 'all' | 'homologacao' | 'producao')}
                style={{ height: 32, width: 'auto', padding: '0 10px', borderRadius: 8, border: '1px solid #d0d7de', background: '#fff', fontSize: 12.5 }}
              >
                <option value="all">Todos</option>
                <option value="homologacao">Homologação</option>
                <option value="producao">Produção / Bling</option>
              </select>
              <button type="button" onClick={loadNotes} style={{ ...btnGhost, height: 32, padding: '0 12px', fontSize: 12.5, whiteSpace: 'nowrap', flexShrink: 0 }}>
                {loadingNotes ? '...' : 'Atualizar'}
              </button>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                  <th style={{ padding: '10px 8px', fontWeight: 500 }}>Número</th>
                  <th style={{ padding: '10px 8px', fontWeight: 500 }}>Ambiente</th>
                  <th style={{ padding: '10px 8px', fontWeight: 500 }}>Canal</th>
                  <th style={{ padding: '10px 8px', fontWeight: 500 }}>Cliente</th>
                  <th style={{ padding: '10px 8px', fontWeight: 500 }}>Valor</th>
                  <th style={{ padding: '10px 8px', fontWeight: 500 }}>SEFAZ</th>
                  <th style={{ padding: '10px 8px', fontWeight: 500 }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredNotes.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '32px 12px', textAlign: 'center', color: '#94a3b8' }}>
                      {loadingNotes ? 'Carregando notas fiscais...' : 'Nenhuma nota encontrada.'}
                    </td>
                  </tr>
                ) : (
                  filteredNotes.map((n) => (
                    <tr key={n.id} style={{ borderBottom: '1px solid #f1f5f9', color: '#0f172a' }}>
                      <td style={{ padding: '11px 8px', fontWeight: 500, whiteSpace: 'nowrap' }}>Nº {n.numero} / S{n.serie}</td>
                      <td style={{ padding: '11px 8px', whiteSpace: 'nowrap' }}>
                        <span style={{ fontSize: 11.5, fontWeight: 600, padding: '3px 8px', borderRadius: 999, background: n.environment === 'producao' ? '#eff6ff' : '#f8fafc', color: n.environment === 'producao' ? '#1d5eff' : '#475569' }}>
                          {n.sourceSystem === 'bling_import' ? 'Bling (Prod)' : n.environment === 'producao' ? 'Produção' : 'Homologação'}
                        </span>
                      </td>
                      <td style={{ padding: '11px 8px' }}>
                        <img
                          src={CANAIS.find((c) => c.id === n.canal)?.logo || '/tambli-favicon.png'}
                          alt={n.canal}
                          title={CANAIS.find((c) => c.id === n.canal)?.label || n.canal}
                          width={20}
                          height={20}
                          style={{ objectFit: 'contain', display: 'block' }}
                        />
                      </td>
                      <td style={{ padding: '11px 8px', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.cliente}</td>
                      <td style={{ padding: '11px 8px', fontWeight: 500, whiteSpace: 'nowrap' }}>{fmtBRL(n.valor)}</td>
                      <td style={{ padding: '11px 8px', color: n.status === 'cancelled' ? '#dc2626' : '#166534', fontWeight: 500 }}>{n.sefazStatus}</td>
                      <td style={{ padding: '11px 8px', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          {n.danfeUrl && (
                            <a href={n.danfeUrl} target="_blank" rel="noreferrer" style={{ height: 28, padding: '0 9px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#fff', color: '#0f172a', fontSize: 12, fontWeight: 500, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
                              DANFE
                            </a>
                          )}
                          {n.xml && (
                            <button type="button" onClick={() => downloadXml(n)} style={{ height: 28, padding: '0 9px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#fff', color: '#1d5eff', fontSize: 12, fontWeight: 500, cursor: 'pointer' }}>
                              XML
                            </button>
                          )}
                          {n.status === 'authorized' && n.environment === 'homologacao' && n.protocolNumber && (
                            <button type="button" disabled={cancellingId === n.id} onClick={() => handleCancelNote(n)} style={{ height: 28, padding: '0 9px', borderRadius: 6, border: '1px solid #fecaca', background: '#fff', color: '#dc2626', fontSize: 12, fontWeight: 500, cursor: 'pointer' }}>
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
        </section>
      </div>
    )
  }

  return (
    <div style={shellStyle}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 20px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc' }}>
        <button type="button" onClick={() => { setShowWizard(false); loadNotes() }} style={{ border: 0, background: 'transparent', color: '#475569', fontSize: 13, fontWeight: 500, cursor: 'pointer', padding: 0 }}>
          ← Voltar para notas geradas
        </button>
        <span style={{ fontSize: 12, color: '#64748b' }}>Emissão manual · Homologação SEFAZ-SP</span>
      </div>
      {/* Barra de progresso minimalista (2px) */}
      <div style={{ height: 2, background: '#f1f5f9', width: '100%' }}>
        <div
          style={{
            height: '100%',
            width: `${STEP_PROGRESS[step]}%`,
            background: '#1D5EFF',
            transition: 'width 260ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        />
      </div>

      <div style={{ padding: '32px 36px', display: 'grid', gap: 24 }}>
        {linkedOrderId && (
          <div style={{ padding: '12px 14px', borderRadius: 10, background: '#eff6ff', color: '#1e40af', fontSize: 13 }}>
            Pedido {linkedOrderId} · Confira os dados do cliente e informe os itens reais antes da emissão em homologação.
          </div>
        )}
        {errorMsg && (
          <div style={{ padding: '12px 14px', borderRadius: 10, background: '#fef2f2', color: '#991b1b', fontSize: 13 }}>
            {errorMsg}
          </div>
        )}

        {step === 'operacao' && (
          <>
            <div>
              <h2 style={{ fontSize: 21, fontWeight: 600, color: '#0f172a', letterSpacing: '-0.02em', margin: 0 }}>
                Origem da venda
              </h2>
              <p style={{ fontSize: 13.5, color: '#64748b', margin: '6px 0 0' }}>
                Tambli Comercio LTDA · Regime normal (CRT 3) · Série 1
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
              {CANAIS.map((c) => {
                const selected = canal === c.id
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCanal(c)}
                    style={{
                      textAlign: 'left',
                      padding: '14px 16px',
                      borderRadius: 12,
                      border: `1.5px solid ${selected ? '#1D5EFF' : '#e2e8f0'}`,
                      background: selected ? '#f5f8ff' : '#fff',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      transition: 'all 160ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  >
                    <span
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 8,
                        border: '1px solid #f1f5f9',
                        background: '#fff',
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <img src={c.logo} alt={c.label} width={20} height={20} style={{ objectFit: 'contain' }} />
                    </span>
                    <span style={{ display: 'grid', gap: 2 }}>
                      <span style={{ fontSize: 13.5, fontWeight: 600, color: '#0f172a' }}>{c.label}</span>
                      <span style={{ fontSize: 12, color: '#64748b' }}>{c.desc}</span>
                    </span>
                  </button>
                )
              })}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, paddingTop: 4 }}>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                Natureza de operação
                <input value={natureza} onChange={(e) => setNatureza(e.target.value)} style={inputStyle} />
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                Finalidade
                <select
                  value={finalidade}
                  onChange={(e) => {
                    const nextFin = e.target.value as '1' | '4'
                    setFinalidade(nextFin)
                    if (nextFin === '4') setNatureza('Devolução de mercadoria')
                    else setNatureza('Venda de mercadoria a não contribuinte')
                  }}
                  style={inputStyle}
                >
                  <option value="1">1 - NF-e normal</option>
                  <option value="4">4 - Devolução de mercadoria (CFOP 1202/2202)</option>
                </select>
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                Indicador de presença
                <select value={indPres} onChange={(e) => setIndPres(e.target.value as '1' | '2' | '9')} style={inputStyle}>
                  <option value="1">1 - Operação presencial</option>
                  <option value="2">2 - Operação pela Internet (Site)</option>
                  <option value="9">9 - Não presencial, outros (Marketplaces)</option>
                </select>
              </label>
              {finalidade === '4' && (
                <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b', gridColumn: '1 / -1' }}>
                  Chave de Acesso da NF-e Original Referenciada (44 dígitos obrigatórios para Devolução) *
                  <input
                    value={refNFe}
                    onChange={(e) => setRefNFe(e.target.value.replace(/\D/g, '').slice(0, 44))}
                    placeholder="3526123806836000010655001000..."
                    style={inputStyle}
                  />
                </label>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 8 }}>
              <button type="button" onClick={() => setStep('cliente')} style={btnPrimary}>
                Continuar →
              </button>
            </div>
          </>
        )}

        {step === 'cliente' && (
          <>
            <div>
              <h2 style={{ fontSize: 21, fontWeight: 600, color: '#0f172a', letterSpacing: '-0.02em', margin: 0 }}>
                Dados do cliente
              </h2>
              <p style={{ fontSize: 13.5, color: '#64748b', margin: '6px 0 0' }}>
                Informe o CEP para preencher o endereço automaticamente.
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b', gridColumn: 'span 2' }}>
                Nome completo ou razão social *
                <input value={destNome} onChange={(e) => setDestNome(e.target.value)} style={inputStyle} />
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                Tipo
                <select value={tipoPessoa} onChange={(e) => setTipoPessoa(e.target.value as 'F' | 'J')} style={inputStyle}>
                  <option value="F">Pessoa física (CPF)</option>
                  <option value="J">Pessoa jurídica (CNPJ)</option>
                </select>
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                {tipoPessoa === 'F' ? 'CPF *' : 'CNPJ *'}
                <input value={destDoc} onChange={(e) => setDestDoc(e.target.value)} placeholder="Somente números" style={inputStyle} />
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                E-mail para envio
                <input type="email" value={destEmail} onChange={(e) => setDestEmail(e.target.value)} placeholder="cliente@email.com" style={inputStyle} />
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                CEP * {cepLoading ? '· buscando...' : ''}
                <input value={destCep} onChange={(e) => { setDestCep(e.target.value); setDestCMun('') }} onBlur={handleCepBlur} placeholder="00000-000" style={inputStyle} />
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                UF * (CFOP {cfop})
                <input maxLength={2} value={destUf} onChange={(e) => { setDestUf(e.target.value.toUpperCase()); setDestCMun('') }} style={inputStyle} />
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                Município *
                <input value={destMunicipio} onChange={(e) => { setDestMunicipio(e.target.value); setDestCMun('') }} style={inputStyle} />
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                Código IBGE do município *
                <input inputMode="numeric" maxLength={7} value={destCMun} onChange={(e) => setDestCMun(e.target.value.replace(/\D/g, ''))} placeholder="Preenchido pelo CEP" style={inputStyle} />
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                Bairro *
                <input value={destBairro} onChange={(e) => setDestBairro(e.target.value)} style={inputStyle} />
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                Endereço *
                <input value={destLogradouro} onChange={(e) => setDestLogradouro(e.target.value)} style={inputStyle} />
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                Número *
                <input value={destNumero} onChange={(e) => setDestNumero(e.target.value)} style={inputStyle} />
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                Complemento
                <input value={destComplemento} onChange={(e) => setDestComplemento(e.target.value)} style={inputStyle} />
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8 }}>
              <button type="button" onClick={() => setStep('operacao')} style={btnGhost}>
                Voltar
              </button>
              <button type="button" onClick={goNextFromCliente} style={btnPrimary}>
                Continuar →
              </button>
            </div>
          </>
        )}

        {step === 'itens' && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h2 style={{ fontSize: 21, fontWeight: 600, color: '#0f172a', letterSpacing: '-0.02em', margin: 0 }}>
                  Itens da nota
                </h2>
                <p style={{ fontSize: 13.5, color: '#64748b', margin: '6px 0 0' }}>
                  Informe qualquer produto, mesmo fora do catálogo.
                </p>
              </div>
              <button type="button" onClick={addItem} style={btnGhost}>
                + Adicionar item
              </button>
            </div>

            <div style={{ display: 'grid', gap: 14 }}>
              {items.map((it) => (
                <div key={it.id} style={{ paddingBottom: 16, borderBottom: '1px solid #f1f5f9', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
                  <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b', gridColumn: 'span 2' }}>
                    Descrição do produto *
                    <input value={it.descricao} onChange={(e) => updateItem(it.id, { descricao: e.target.value })} placeholder="Ex.: Microfone de Lapela Sem Fio" style={inputStyle} />
                  </label>
                  <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                    <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span>NCM (8 dígitos) *</span>
                      <button
                        type="button"
                        onClick={() => suggestItemNcm(it)}
                        style={{ border: 0, background: 'transparent', color: '#1d5eff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', padding: 0 }}
                      >
                        Sugerir NCM
                      </button>
                    </span>
                    <input value={it.ncm} onChange={(e) => updateItem(it.id, { ncm: e.target.value })} placeholder="85181090" style={inputStyle} />
                  </label>
                  {ncmHint[it.id] && (
                    <div style={{ gridColumn: '1 / -1', fontSize: 11.5, color: '#334155', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '6px 10px' }}>
                      {ncmHint[it.id]}
                    </div>
                  )}
                  <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                    Quantidade
                    <input type="number" min={1} value={it.quantidade} onChange={(e) => updateItem(it.id, { quantidade: Number(e.target.value) })} style={inputStyle} />
                  </label>
                  <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                    Preço unitário (R$) *
                    <input type="number" step="0.01" min="0.01" value={it.valorUnitario || ''} onChange={(e) => updateItem(it.id, { valorUnitario: Number(e.target.value) })} style={inputStyle} />
                  </label>
                  {items.length > 1 && (
                    <div style={{ display: 'flex', alignItems: 'end' }}>
                      <button type="button" onClick={() => removeItem(it.id)} style={{ ...btnGhost, color: '#dc2626', width: '100%' }}>
                        Remover
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 14, alignItems: 'end' }}>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                Frete (R$)
                <input type="number" step="0.01" min="0" value={frete} onChange={(e) => setFrete(Number(e.target.value))} style={inputStyle} />
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
                Desconto (R$)
                <input type="number" step="0.01" min="0" value={desconto} onChange={(e) => setDesconto(Number(e.target.value))} style={inputStyle} />
              </label>
              <div>
                <div style={{ fontSize: 12, color: '#64748b' }}>Total da nota</div>
                <div style={{ fontSize: 22, fontWeight: 600, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{fmtBRL(totalNota)}</div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8 }}>
              <button type="button" onClick={() => setStep('cliente')} style={btnGhost}>
                Voltar
              </button>
              <button type="button" onClick={goNextFromItens} style={btnPrimary}>
                Revisar nota →
              </button>
            </div>
          </>
        )}

        {step === 'revisao' && (
          <>
            <div>
              <h2 style={{ fontSize: 21, fontWeight: 600, color: '#0f172a', letterSpacing: '-0.02em', margin: 0 }}>
                Revisão final
              </h2>
              <p style={{ fontSize: 13.5, color: '#64748b', margin: '6px 0 0' }}>
                Homologação · Série 1 · CFOP {cfop} · Indicador de presença {indPres}
              </p>
            </div>

            <div style={{ display: 'grid', gap: 12, fontSize: 13.5 }}>
              <div style={{ paddingBottom: 12, borderBottom: '1px solid #f1f5f9' }}>
                <div style={{ fontSize: 12, color: '#64748b' }}>Destinatário</div>
                <div style={{ color: '#0f172a', fontWeight: 500, marginTop: 2 }}>{destNome} · {destDoc}</div>
                <div style={{ color: '#64748b', fontSize: 12.5 }}>{destLogradouro}, {destNumero} · {destMunicipio}/{destUf}</div>
              </div>
              <div style={{ paddingBottom: 12, borderBottom: '1px solid #f1f5f9' }}>
                <div style={{ fontSize: 12, color: '#64748b' }}>Itens ({items.length})</div>
                {items.map((i) => (
                  <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, color: '#0f172a' }}>
                    <span>{i.quantidade}× {i.descricao} (NCM {i.ncm})</span>
                    <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 500 }}>{fmtBRL(i.quantidade * i.valorUnitario)}</span>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 4 }}>
                <span style={{ fontSize: 14, color: '#64748b' }}>Total da NF-e</span>
                <span style={{ fontSize: 22, fontWeight: 600, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{fmtBRL(totalNota)}</span>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8 }}>
              <button type="button" onClick={() => setStep('itens')} style={btnGhost}>
                Voltar
              </button>
              <button type="button" onClick={handleEmit} disabled={emitting} style={{ ...btnPrimary, opacity: emitting ? 0.65 : 1 }}>
                {emitting ? 'Validando FiscalGate e transmitindo SEFAZ-SP...' : 'Emitir NF-e (Homologação SEFAZ-SP)'}
              </button>
            </div>
          </>
        )}

        {step === 'emitida' && (
          <div style={{ textAlign: 'center', display: 'grid', gap: 18, padding: '16px 0' }}>
            <div style={{ width: 44, height: 44, borderRadius: 999, background: '#f0fdf4', color: '#166534', display: 'grid', placeItems: 'center', margin: '0 auto', fontSize: 20, fontWeight: 600 }}>
              ✓
            </div>
            <div>
              <h2 style={{ fontSize: 21, fontWeight: 600, color: '#0f172a', letterSpacing: '-0.02em', margin: 0 }}>
                NF-e emitida em homologação
              </h2>
              <p style={{ fontSize: 13.5, color: '#64748b', margin: '6px 0 0' }}>
                {destNome} · {fmtBRL(totalNota)} · CFOP {cfop}
              </p>
            </div>
            <div style={{ background: '#f8fafc', borderRadius: 10, padding: '14px 16px', fontSize: 12.5, color: '#334155' }}>
              <div style={{ fontSize: 11.5, color: '#64748b', marginBottom: 4 }}>
                Chave de acesso · Série 1 · Nº {emittedNumero ?? '-'} {emittedProtocol ? `· Protocolo SEFAZ ${emittedProtocol}` : ''}
              </div>
              <code style={{ wordBreak: 'break-all', fontWeight: 500 }}>{emittedKey}</code>
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              {emittedDanfeUrl && (
                <a
                  href={emittedDanfeUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{ ...btnPrimary, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
                >
                  Abrir DANFE PDF oficial
                </a>
              )}
              <button type="button" onClick={resetAll} style={btnGhost}>
                Emitir nova NF-e
              </button>
              <Link href="/sistema/fiscal" style={{ ...btnGhost, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
                Voltar para Visão geral
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
