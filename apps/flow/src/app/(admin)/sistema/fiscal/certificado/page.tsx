'use client'

import React, { useEffect, useState } from 'react'

export default function FlowFiscalCertificadoPage() {
  const [configured, setConfigured] = useState(false)
  const [environment, setEnvironment] = useState<'homologacao' | 'producao'>('homologacao')
  const [accountantLocked, setAccountantLocked] = useState(true)
  const [certValidTo, setCertValidTo] = useState<string | null>(null)
  const [certDaysRemaining, setCertDaysRemaining] = useState<number | null>(null)
  const [certSubjectCn, setCertSubjectCn] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  const [replaceOpen, setReplaceOpen] = useState(false)
  const [pfxBase64, setPfxBase64] = useState('')
  const [pfxFileName, setPfxFileName] = useState('')
  const [passphrase, setPassphrase] = useState('')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const loadConfig = () => {
    fetch('/api/fiscal/sefaz/config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setConfigured(Boolean(d.configured))
          if (d.environment === 'producao') setEnvironment('producao')
          else setEnvironment('homologacao')
          setAccountantLocked(d.accountantLocked !== false)
          setCertValidTo(d.certValidTo || null)
          setCertDaysRemaining(typeof d.certDaysRemaining === 'number' ? d.certDaysRemaining : null)
          setCertSubjectCn(d.certSubjectCn || null)
          if (d.updatedAt) setUpdatedAt(d.updatedAt)
        }
      })
      .catch(() => {})
  }

  useEffect(() => {
    loadConfig()
  }, [])

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setPfxFileName(file.name)
    const reader = new FileReader()
    reader.onload = () => {
      const s = String(reader.result || '')
      setPfxBase64(s.includes(',') ? s.split(',')[1] : s)
    }
    reader.readAsDataURL(file)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/fiscal/sefaz/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pfxBase64: pfxBase64 || undefined, passphrase: passphrase || undefined }),
      })
      const data = await res.json()
      if (res.ok && data.ok) {
        setReplaceOpen(false)
        setPassphrase('')
        setPfxBase64('')
        setPfxFileName('')
        setFeedback({ ok: true, text: 'Certificado digital A1 criptografado (AES-256-GCM) e atualizado no servidor.' })
        loadConfig()
      } else {
        setFeedback({ ok: false, text: data.error || 'Falha ao salvar certificado.' })
      }
    } finally {
      setSaving(false)
    }
  }

  const handleEnvChange = async (nextEnv: 'homologacao' | 'producao') => {
    if (nextEnv === environment) return
    if (nextEnv === 'producao' && accountantLocked) {
      setFeedback({
        ok: false,
        text: 'Produção bloqueada: aprove primeiro todas as pendências contábeis em Saúde Fiscal antes de mudar o ambiente.',
      })
      return
    }
    setSaving(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/fiscal/sefaz/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ environment: nextEnv }),
      })
      const data = await res.json()
      if (res.ok && data.ok) {
        setEnvironment(nextEnv)
        setFeedback({ ok: true, text: `Ambiente atualizado para ${nextEnv === 'producao' ? 'Produção' : 'Homologação'}.` })
      } else {
        setFeedback({ ok: false, text: data.error || 'Bloqueado pelo servidor.' })
      }
    } finally {
      setSaving(false)
    }
  }

  const handleTest = async () => {
    setTesting(true)
    setFeedback(null)
    try {
      const res = await fetch(`/api/fiscal/sefaz/status?env=${environment}`)
      const d = await res.json()
      setFeedback({
        ok: Boolean(d.ok),
        text: d.ok
          ? `SEFAZ-SP online (cStat ${d.cStat} — ${d.xMotivo}) · ${d.latencyMs}ms`
          : d.message || d.error || 'Falha ao validar certificado na SEFAZ-SP.',
      })
    } finally {
      setTesting(false)
    }
  }

  const formattedUpdated = updatedAt
    ? new Date(updatedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
    : '—'
  const formattedValidTo = certValidTo
    ? new Date(certValidTo).toLocaleDateString('pt-BR')
    : '—'

  return (
    <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '26px 28px', display: 'grid', gap: 22 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 600, color: '#0f172a', margin: 0 }}>Certificado digital A1</h2>
          <p style={{ fontSize: 13, color: '#64748b', margin: '4px 0 0' }}>
            e-CNPJ criptografado com AES-256-GCM exclusivamente no servidor · SEFAZ-SP (Barueri · cUF 35)
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            style={{ height: 36, padding: '0 14px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#0f172a', fontWeight: 500, fontSize: 13, cursor: 'pointer' }}
          >
            {testing ? 'Testando...' : 'Testar na SEFAZ-SP'}
          </button>
          <button
            type="button"
            onClick={() => setReplaceOpen((v) => !v)}
            style={{ height: 36, padding: '0 16px', borderRadius: 8, border: 0, background: '#1D5EFF', color: '#fff', fontWeight: 500, fontSize: 13, cursor: 'pointer' }}
          >
            {replaceOpen ? 'Cancelar' : 'Substituir certificado'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 8,
            background: feedback.ok ? '#f0fdf4' : '#fef2f2',
            border: `1px solid ${feedback.ok ? '#bbf7d0' : '#fecaca'}`,
            color: feedback.ok ? '#166534' : '#991b1b',
            fontSize: 13,
          }}
        >
          {feedback.text}
        </div>
      )}

      <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '18px 24px', margin: 0 }}>
        <div>
          <dt style={{ fontSize: 12, color: '#64748b' }}>Status & Criptografia</dt>
          <dd style={{ margin: '5px 0 0', fontSize: 14, fontWeight: 600, color: configured ? '#166534' : '#92400e' }}>
            {configured ? 'Ativo · AES-256-GCM' : 'Pendente'}
          </dd>
        </div>
        <div>
          <dt style={{ fontSize: 12, color: '#64748b' }}>Titular X.509</dt>
          <dd style={{ margin: '5px 0 0', fontSize: 13.5, fontWeight: 500, color: '#0f172a' }}>
            {certSubjectCn || 'Tambli Comercio LTDA · 38.068.360/0001-06'}
          </dd>
        </div>
        <div>
          <dt style={{ fontSize: 12, color: '#64748b' }}>Validade / Vencimento A1</dt>
          <dd style={{
            margin: '5px 0 0',
            fontSize: 14,
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums',
            color: certDaysRemaining !== null && certDaysRemaining <= 30 ? '#dc2626' : '#0f172a',
          }}>
            {formattedValidTo}
            {certDaysRemaining !== null ? ` (${certDaysRemaining} dias restantes)` : ''}
          </dd>
        </div>
        <div>
          <dt style={{ fontSize: 12, color: '#64748b' }}>Última atualização</dt>
          <dd style={{ margin: '5px 0 0', fontSize: 14, fontWeight: 500, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
            {formattedUpdated}
          </dd>
        </div>
        <div>
          <dt style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>Ambiente SEFAZ-SP</dt>
          <dd style={{ margin: 0, display: 'inline-flex', gap: 16, alignItems: 'center' }}>
            {(['homologacao', 'producao'] as const).map((env) => (
              <button
                key={env}
                type="button"
                disabled={saving}
                onClick={() => handleEnvChange(env)}
                style={{
                  padding: '2px 0',
                  border: 0,
                  borderBottom: environment === env ? '2px solid #0f172a' : '2px solid transparent',
                  background: 'transparent',
                  color: environment === env ? '#0f172a' : '#64748b',
                  fontSize: 13.5,
                  fontWeight: environment === env ? 600 : 400,
                  cursor: env === 'producao' && accountantLocked ? 'not-allowed' : 'pointer',
                  opacity: env === 'producao' && accountantLocked ? 0.55 : 1,
                }}
                title={env === 'producao' && accountantLocked ? 'Bloqueado até aprovação contábil em Saúde Fiscal' : undefined}
              >
                {env === 'homologacao' ? 'Homologação' : 'Produção (Trava Contábil)'}
              </button>
            ))}
          </dd>
        </div>
      </dl>

      {replaceOpen && (
        <form onSubmit={handleSave} style={{ borderTop: '1px solid #f1f5f9', paddingTop: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
            Novo arquivo .pfx
            <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', height: 40, borderRadius: 10, border: '1.5px dashed #1D5EFF', background: '#f5f8ff', color: '#1D5EFF', fontWeight: 500, fontSize: 13, cursor: 'pointer' }}>
              {pfxFileName || 'Selecionar arquivo .pfx'}
            </span>
            <input type="file" accept=".pfx,.p12" onChange={handleFile} style={{ display: 'none' }} />
          </label>
          <label style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#64748b' }}>
            Senha do certificado
            <input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} style={{ height: 40, padding: '0 12px', borderRadius: 10, border: '1px solid #e2e8f0', background: '#f8fafc', fontSize: 13.5 }} />
          </label>
          <div style={{ display: 'flex', alignItems: 'end' }}>
            <button type="submit" disabled={saving} style={{ height: 40, padding: '0 20px', borderRadius: 10, border: 0, background: '#1D5EFF', color: '#fff', fontWeight: 500, fontSize: 13.5, cursor: 'pointer' }}>
              {saving ? 'Salvando...' : 'Confirmar substituição'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
