'use client'

import React, { useEffect, useState } from 'react'

const CHANNEL_META: Record<string, { name: string; logo: string; intermed: string }> = {
  site: { name: 'Site Tambli', logo: '/tambli-favicon.png', intermed: 'Venda direta · indIntermed 0' },
  mercadolivre: { name: 'Mercado Livre', logo: '/logos/mercado-livre.svg', intermed: 'CNPJ 03.007.331/0001-41' },
  shopee: { name: 'Shopee', logo: '/logos/shopee.svg', intermed: 'CNPJ 35.635.824/0001-12' },
  magalu: { name: 'Magalu', logo: '/logos/magalu.svg', intermed: 'CNPJ 47.960.950/0001-21' },
  shein: { name: 'Shein', logo: '/logos/shein.svg', intermed: 'CNPJ 44.916.298/0001-27' },
  amazon: { name: 'Amazon', logo: '/tambli-favicon.png', intermed: 'Intermediador marketplace' },
}

interface ChannelSetting {
  channel: string
  emission_mode: 'manual' | 'automatic' | 'disabled'
  responsible_emitter: 'bling' | 'tambli_flow'
  trigger_event: string
  auto_distribute: boolean
}

export default function FlowFiscalAutomacoesPage() {
  const [settings, setSettings] = useState<ChannelSetting[]>([])
  const [savingCh, setSavingCh] = useState<string | null>(null)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const loadSettings = () => {
    fetch('/api/fiscal/sefaz/config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.channelSettings)) setSettings(d.channelSettings)
        if (d?.channelSettingsError) setErrorMsg('Não foi possível carregar as configurações dos canais.')
      })
      .catch(() => setErrorMsg('Não foi possível carregar as configurações dos canais.'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadSettings()
  }, [])

  const updateChannel = async (
    ch: ChannelSetting,
    patch: Partial<Pick<ChannelSetting, 'emission_mode' | 'responsible_emitter' | 'auto_distribute'>>
  ) => {
    setSavingCh(ch.channel)
    setSavedMsg(null)
    setErrorMsg(null)
    const next = { ...ch, ...patch }
    setSettings((prev) => prev.map((s) => (s.channel === ch.channel ? next : s)))
    try {
      const res = await fetch('/api/fiscal/sefaz/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelUpdate: {
            channel: next.channel,
            emissionMode: next.emission_mode,
            responsibleEmitter: next.responsible_emitter,
            autoDistribute: next.auto_distribute,
          },
        }),
      })
      const result = await res.json().catch(() => null)
      if (!res.ok) throw new Error(result?.error || 'Não foi possível salvar a configuração.')
      setSavedMsg(`Configuração de ${CHANNEL_META[ch.channel]?.name || ch.channel} salva.`)
    } catch (error) {
      setSettings((prev) => prev.map((s) => (s.channel === ch.channel ? ch : s)))
      setErrorMsg(error instanceof Error ? error.message : 'Não foi possível salvar a configuração.')
    } finally {
      setSavingCh(null)
    }
  }

  return (
    <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '24px 26px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
        <div>
          <h2 style={{ fontSize: 17, fontWeight: 700, color: '#0f172a', margin: 0 }}>Emissão por canal</h2>
          <p style={{ fontSize: 12.5, color: '#64748b', margin: '5px 0 0' }}>Defina quem emite e quando a nota é enviada.</p>
        </div>
        {savedMsg && <span style={{ fontSize: 12.5, color: '#166534', fontWeight: 500 }}>{savedMsg}</span>}
        {errorMsg && <span role="alert" style={{ fontSize: 12.5, color: '#b91c1c', fontWeight: 500 }}>{errorMsg}</span>}
      </div>

      <div>
        {loading && <p style={{ fontSize: 13, color: '#64748b' }}>Carregando canais...</p>}
        {!loading && settings.length === 0 && <p role="status" style={{ fontSize: 13, color: '#b45309' }}>Nenhum canal configurado. A emissão pelo FLOW está bloqueada até a configuração ser concluída.</p>}
        {settings.map((ch) => {
          const meta = CHANNEL_META[ch.channel] || { name: ch.channel, logo: '/tambli-favicon.png', intermed: 'Canal externo' }
          const busy = savingCh === ch.channel
          return (
            <div
              key={ch.channel}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 16,
                padding: '15px 0',
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 36, height: 36, borderRadius: 8, border: '1px solid #f1f5f9', background: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <img src={meta.logo} alt={meta.name} width={22} height={22} style={{ objectFit: 'contain' }} />
                </div>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: '#0f172a' }}>{meta.name}</div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    {meta.intermed}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <select
                  aria-label={`Emissor responsável ${meta.name}`}
                  disabled={busy}
                  value={ch.responsible_emitter}
                  onChange={(e) => updateChannel(ch, { responsible_emitter: e.target.value as 'bling' | 'tambli_flow' })}
                  style={{ height: 32, padding: '0 10px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#f8fafc', fontSize: 12.5, color: '#0f172a' }}
                >
                  <option value="bling">Bling</option>
                  <option value="tambli_flow">Tambli FLOW</option>
                </select>

                <select
                  aria-label={`Modo de emissão ${meta.name}`}
                  disabled={busy}
                  value={ch.emission_mode}
                  onChange={(e) => updateChannel(ch, { emission_mode: e.target.value as 'manual' | 'automatic' | 'disabled' })}
                  style={{ height: 32, padding: '0 10px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', fontSize: 12.5, color: '#0f172a' }}
                >
                  <option value="manual">Modo: Manual</option>
                  <option value="automatic">Modo: Automático</option>
                  <option value="disabled">Pausado</option>
                </select>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
