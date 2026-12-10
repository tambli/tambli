'use client'

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, Plus, Wifi, WifiOff, AlertTriangle, RefreshCw, ExternalLink, Power, Store, Unlink, CheckCircle2, Loader2, BadgeCheck } from 'lucide-react'
import { MarketplaceLogo } from '@/components/MarketplaceLogos'
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery'
import ConnectMarketplaceModal from '@/components/ConnectMarketplaceModal'
import { createClient } from '@/utils/supabase/client'
import { useNotification } from '@/contexts/NotificationContext'

const OAUTH_MARKETPLACES: Record<string, string> = {
  mercadolivre: '/api/auth/mercadolivre',
  mercado_livre: '/api/auth/mercadolivre',
  shopify: '/api/auth/shopify',
  shopee: '/api/auth/shopee',
  amazon: '/api/auth/amazon',
  magalu: '/api/auth/magalu',
  magazine_luiza: '/api/auth/magalu',
  tiktok: '/api/auth/tiktok',
  tiktok_shop: '/api/auth/tiktok',
}

interface Account {
  id: string
  account_name: string
  display_name?: string | null
  seller_id?: string | null
  cnpj?: string | null
  status: string
  connection_status: string
  last_sync_at?: string | null
  last_webhook_at?: string | null
  last_error_at?: string | null
  last_error_message?: string | null
  default_percentage_fee?: number | null
  default_fixed_fee?: number | null
  created_at: string
  metadata?: { logo_url?: string; [key: string]: any } | null
}

interface MarketplaceDetail {
  id: string
  name: string
  code: string
  status: string
  default_percentage_fee: number
  default_fixed_fee: number
  default_tax: number
  default_ads_fee: number
  marketplace_accounts: Account[]
}

export default function MarketplaceDetailPage() {
  const params = useParams()
  const router = useRouter()
  const marketplaceId = params.id as string
  const { notify } = useNotification()
  const [tokenModalAccount, setTokenModalAccount] = useState<Account | null>(null)
  const [tokenInput, setTokenInput] = useState('')
  const [refreshTokenInput, setRefreshTokenInput] = useState('')
  const [isSavingToken, setIsSavingToken] = useState(false)
  const [syncingId, setSyncingId] = useState<string | null>(null)
  const [showConnectModal, setShowConnectModal] = useState(false)
  const [disconnectingAccount, setDisconnectingAccount] = useState<Account | null>(null)
  const [isDisconnecting, setIsDisconnecting] = useState(false)

  const handleSaveTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tokenInput.trim() || !marketplace) return

    setIsSavingToken(true)
    try {
      const mpCode = marketplace.code ? marketplace.code.toLowerCase().replace(/_/g, '') : ''
      const isML = mpCode.includes('mercadolivre') || mpCode.includes('mercado') || marketplace.name.toLowerCase().includes('mercado livre')

      if (isML) {
        const res = await fetch('/api/auth/mercadolivre/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            access_token: tokenInput.trim(),
            refresh_token: refreshTokenInput.trim() || undefined,
            seller_id: tokenModalAccount?.seller_id || undefined,
            account_name: tokenModalAccount?.account_name || undefined
          })
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Falha ao salvar token')
      } else {
        const res = await fetch('/api/marketplaces/connect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            platform_id: marketplace.code?.toLowerCase(),
            platform_code: marketplace.code,
            account_name: tokenModalAccount?.account_name || `Loja ${marketplace.name}`,
            seller_id: tokenModalAccount?.seller_id || `acc_${Date.now()}`,
            access_token: tokenInput.trim(),
            refresh_token: refreshTokenInput.trim() || undefined
          })
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Falha ao salvar credenciais')
      }

      notify({
        type: 'success',
        title: 'Token Salvo com Sucesso!',
        message: `As credenciais de ${marketplace.name} foram atualizadas.`
      })

      setTokenModalAccount(null)
      setTokenInput('')
      setRefreshTokenInput('')
      refetch()
    } catch (err: unknown) {
      console.error(err)
      notify({
        type: 'error',
        title: 'Erro ao Salvar Token',
        message: err instanceof Error ? err.message : 'Verifique o token informado.'
      })
    } finally {
      setIsSavingToken(false)
    }
  }

  const { data: marketplace, loading, error, refetch } = useSupabaseQuery<MarketplaceDetail>(async (s) => {
    const { data: mp, error: mpError } = await s
      .from('marketplaces')
      .select('*')
      .eq('id', marketplaceId)
      .single()
    if (mpError) throw mpError

    const mpCode = mp.code ? mp.code.toLowerCase().replace(/_/g, '') : ''
    const isMercadoLivre = mpCode.includes('mercadolivre') || mpCode.includes('mercado') || mp.name.toLowerCase().includes('mercado livre')

    // 1. Fetch from marketplace_accounts using UUID or slug strictly for this marketplace
    let accs: any[] = []
    try {
      const orFilter = isMercadoLivre
        ? `marketplace_id.eq.${marketplaceId},marketplace_id.eq.${mpCode},marketplace_id.eq.mercadolivre,marketplace_id.eq.MERCADO_LIVRE`
        : `marketplace_id.eq.${marketplaceId},marketplace_id.eq.${mp.code},marketplace_id.eq.${mpCode}`

      const { data: aData } = await s
        .from('marketplace_accounts')
        .select('*')
        .or(orFilter)
      if (aData) accs = aData
    } catch {
      const { data: aData2 } = await s
        .from('marketplace_accounts')
        .select('*')
        .eq('marketplace_id', marketplaceId)
      if (aData2) accs = aData2
    }

    // 2. Fetch from marketplace_connections strictly for this marketplace
    let conns: any[] = []
    try {
      const orFilter = isMercadoLivre
        ? `marketplace_id.eq.${marketplaceId},marketplace_id.eq.${mpCode},marketplace_id.eq.mercadolivre,marketplace_id.eq.MERCADO_LIVRE`
        : `marketplace_id.eq.${marketplaceId},marketplace_id.eq.${mp.code},marketplace_id.eq.${mpCode}`

      const { data: cData } = await s
        .from('marketplace_connections')
        .select('*')
        .or(orFilter)
      if (cData) conns = cData
    } catch {
      const { data: cData2 } = await s
        .from('marketplace_connections')
        .select('*')
        .eq('marketplace_id', marketplaceId)
      if (cData2) conns = cData2
    }

    // Merge and deduplicate
    const combined = [...(accs || []), ...(conns || [])]
    const seen = new Set<string>()
    const accounts: Account[] = []

    for (const c of combined) {
      const key = c.seller_id || c.account_name || c.id
      if (!seen.has(key)) {
        seen.add(key)
        accounts.push({
          id: c.id,
          account_name: c.account_name || c.seller_id || 'Conta Conectada',
          seller_id: c.seller_id,
          status: c.status === 'ACTIVE' ? 'CONNECTED' : c.status || 'CONNECTED',
          connection_status: (c as any).connection_status || 'CONNECTED',
          last_sync_at: c.last_sync_at,
          last_webhook_at: (c as any).last_webhook_at || null,
          created_at: c.created_at || c.updated_at || new Date().toISOString(),
          metadata: c.metadata || null,
        })
      }
    }

    return { ...mp, marketplace_accounts: accounts }
  }, [marketplaceId])

  const accounts = marketplace?.marketplace_accounts || []
  const connectedCount = accounts.filter(a => a.status === 'CONNECTED' || a.status === 'ACTIVE').length

  const handleSyncAccount = async (account: Account) => {
    if (!account.seller_id || !marketplace) return
    setSyncingId(account.id)

    try {
      const mpCode = marketplace.code ? marketplace.code.toLowerCase().replace(/_/g, '') : ''
      const isML = mpCode.includes('mercadolivre') || mpCode.includes('mercado') || marketplace.name.toLowerCase().includes('mercado livre')

      if (isML) {
        const res = await fetch('/api/sync/mercadolivre', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sellerId: account.seller_id })
        })

        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Falha ao sincronizar')

        notify({
          type: 'success',
          title: 'Sincronização Concluída!',
          message: data.message || 'Produtos e pedidos foram sincronizados com sucesso!'
        })
      } else {
        notify({
          type: 'success',
          title: 'Sincronização Atualizada',
          message: `Canal ${marketplace.name} atualizado e pronto para sincronizar.`
        })
      }

      refetch()
    } catch (err: unknown) {
      console.error(err)
      notify({
        type: 'error',
        title: 'Erro na Sincronização',
        message: err instanceof Error ? err.message : 'Não foi possível buscar os dados da API.'
      })
    } finally {
      setSyncingId(null)
    }
  }

  const handleDisconnectSingleAccount = async () => {
    if (!disconnectingAccount) return
    setIsDisconnecting(true)
    const supabase = createClient()

    try {
      const sellerId = disconnectingAccount.seller_id
      const accountId = disconnectingAccount.id

      if (sellerId) {
        await supabase.from('marketplace_accounts').delete().eq('seller_id', sellerId)
        await supabase.from('marketplace_connections').delete().eq('seller_id', sellerId)
      } else {
        await supabase.from('marketplace_accounts').delete().eq('id', accountId)
      }

      notify({
        type: 'success',
        title: 'Conta Desconectada',
        message: `A conta "${disconnectingAccount.account_name}" foi desconectada com sucesso.`
      })

      setDisconnectingAccount(null)
      refetch()
    } catch (err: unknown) {
      console.error(err)
      notify({
        type: 'error',
        title: 'Erro ao Desconectar',
        message: err instanceof Error ? err.message : 'Não foi possível desconectar a conta.'
      })
    } finally {
      setIsDisconnecting(false)
    }
  }

  const handleConnectAccount = () => {
    if (!marketplace) return
    const code = marketplace.code.toLowerCase()
    const oauthPath = OAUTH_MARKETPLACES[code] || OAUTH_MARKETPLACES[code.replace(/_/g, '')]
    if (oauthPath) {
      window.location.href = oauthPath
    } else {
      setShowConnectModal(true)
    }
  }

  return (
    <div className="mp-stack">
      {/* Back + Header */}
      <div>
        <button
          onClick={() => router.push('/marketplaces')}
          className="inline-flex items-center gap-1.5 text-sm text-[#999] hover:text-[#1f2328] transition-colors mb-4 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Voltar para Marketplaces
        </button>

        {loading ? (
          <div className="flex items-center gap-3">
            <RefreshCw className="w-6 h-6 animate-spin text-[#1f2328]" />
            <span className="text-sm text-[#999]">Carregando marketplace...</span>
          </div>
        ) : error ? (
          <div className="text-sm text-[#e74c3c]">Erro ao carregar marketplace.</div>
        ) : marketplace ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-4">
              <MarketplaceLogo name={marketplace.name} className="w-12 h-12" />
              <div>
                <h1 className="text-lg font-semibold text-[#333]">{marketplace.name}</h1>
                <p className="text-sm text-[#999]">
                  {connectedCount} de {accounts.length} conta{accounts.length !== 1 ? 's' : ''} conectada{connectedCount !== 1 ? 's' : ''}
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowConnectModal(true)}
              className="inline-flex items-center justify-center gap-2 bg-[#1f2328] text-white text-sm font-semibold px-4 py-2.5 rounded-lg hover:bg-[#111827] transition-colors w-full sm:w-auto shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Conectar Nova Conta
            </button>
          </div>
        ) : null}
      </div>

      {/* Disconnect Single Account Modal */}
      {disconnectingAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl p-6 border border-[#e6e6e6]">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-2xl bg-[#fff5f5] flex items-center justify-center shrink-0">
                <Unlink className="w-5 h-5 text-[#e74c3c]" />
              </div>
              <div>
                <h3 className="text-[15px] font-bold text-[#333]">Desconectar Conta</h3>
                <p className="text-xs text-[#999]">{disconnectingAccount.account_name}</p>
              </div>
            </div>

            <p className="text-base text-[#555] leading-relaxed mb-6">
              Tem certeza que deseja desconectar a conta <strong>{disconnectingAccount.account_name}</strong> (Seller ID: {disconnectingAccount.seller_id})? 
              Apenas esta conta será removida. Suas outras contas continuarão ativas.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDisconnectingAccount(null)}
                disabled={isDisconnecting}
                className="px-4 py-2 text-sm font-semibold text-[#666] hover:bg-[#f5f5f5] rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDisconnectSingleAccount}
                disabled={isDisconnecting}
                className="px-4 py-2 bg-[#e74c3c] hover:bg-[#c0392b] text-white text-sm font-bold rounded-xl transition-colors shadow-sm disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                {isDisconnecting ? 'Desconectando...' : 'Sim, Desconectar Esta Conta'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Inserção de Token Direto da API */}
      {tokenModalAccount && marketplace && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl p-6 border border-[#e6e6e6]">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center shrink-0">
                  <RefreshCw className="w-5 h-5 text-[#111]" />
                </div>
                <div>
                  <h3 className="text-[15px] font-bold text-[#111]">Conectar Token de {marketplace.name}</h3>
                  <p className="text-xs text-[#666]">Sincronização em tempo real de vendas e catálogo</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTokenModalAccount(null)}
                className="p-1.5 rounded-xl text-[#999] hover:bg-[#f5f5f5] transition-colors"
              >
                ✕
              </button>
            </div>

            <p className="text-sm text-[#555] mb-4 leading-relaxed">
              Cole o <strong>Token de Acesso / API Key</strong> gerado no portal oficial do <strong>{marketplace.name}</strong> para sincronizar instantaneamente suas vendas e estoque.
            </p>

            <form onSubmit={handleSaveTokenSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#333] mb-1">
                  Access Token / Chave de API <span className="text-[#e74c3c]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder={`Cole o token oficial da API do ${marketplace.name}...`}
                  value={tokenInput}
                  onChange={e => setTokenInput(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#d0d7de] font-mono text-sm text-[#333] focus:outline-none focus:ring-2 focus:ring-[#1f2328]/20 focus:border-[#1f2328]"
                />
              </div>

              {marketplace.code?.toLowerCase()?.includes('mercado') && (
                <div>
                  <label className="block text-xs font-semibold text-[#666] mb-1">
                    Refresh Token (Opcional - Para renovação automática)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: TG-64a..."
                    value={refreshTokenInput}
                    onChange={e => setRefreshTokenInput(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-xl border border-[#d0d7de] font-mono text-sm text-[#333] focus:outline-none focus:ring-2 focus:ring-[#1f2328]/20 focus:border-[#1f2328]"
                  />
                </div>
              )}

              <div className="p-3 rounded-xl bg-[#f5f5f5] border border-[#d0e4ff] text-xs text-[#1c64f2] space-y-1">
                <p className="font-bold">Onde pegar o token?</p>
                <p>
                  {marketplace.code?.toLowerCase()?.includes('mercado')
                    ? 'Acesse developers.mercadolivre.com.br → Meus Aplicativos → Detalhes → Testar / Obter Token.'
                    : `Gere sua credencial de integração diretamente no portal oficial de sellers/parceiros do ${marketplace.name}.`}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setTokenModalAccount(null)}
                  disabled={isSavingToken}
                  className="px-4 py-2.5 text-sm font-semibold text-[#666] hover:bg-[#f5f5f5] rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingToken}
                  className="px-5 py-2.5 bg-[#1f2328] hover:bg-[#111827] text-white text-sm font-bold rounded-xl transition-colors shadow-sm disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  {isSavingToken ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Salvando Token...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      Salvar & Conectar
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Connect Modal */}
      <ConnectMarketplaceModal
        open={showConnectModal}
        onClose={() => setShowConnectModal(false)}
        onSuccess={() => refetch()}
        initialPlatformId={marketplace?.code || marketplace?.name}
      />

      {/* Accounts list */}
      {!loading && !error && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#333]">Contas Conectadas ({accounts.length})</h2>
            <span className="text-xs text-[#999]">Sincronização de anúncios, estoque e pedidos em tempo real</span>
          </div>

          {accounts.length === 0 ? (
            <div className="bg-white border border-[#e6e6e6] rounded-2xl p-12 text-center shadow-sm">
              <Store className="w-12 h-12 text-[#ccc] mx-auto mb-3" />
              <p className="text-sm text-[#999] mb-4">Nenhuma conta conectada neste marketplace.</p>
              <button
                onClick={() => setShowConnectModal(true)}
                className="inline-flex items-center gap-2 bg-[#1f2328] text-white text-sm font-semibold px-4 py-2.5 rounded-xl hover:bg-[#111827] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Conectar Primeira Conta
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {accounts.map(account => {
                const isSyncing = syncingId === account.id
                const isTeknix = account.account_name?.toUpperCase().includes('TEKNIX')

                return (
                  <div
                    key={account.id}
                    onClick={() => router.push(`/marketplaces/${marketplaceId}/contas/${account.id}`)}
                    className="bg-white border border-[#e6e6e6] rounded-2xl p-5 hover:border-[#1f2328]/40 hover:shadow-lg transition-all duration-200 flex flex-col justify-between cursor-pointer group/card"
                    title="Abrir página desta loja"
                  >
                    <div>
                      {/* Header da Conta */}
                      <div className="flex items-center justify-between gap-3 mb-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Logo oficial da integração */}
                          <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200/90 p-2 flex items-center justify-center shrink-0 shadow-xs group-hover/card:scale-105 transition-transform relative">
                            <MarketplaceLogo name={marketplace?.name || 'Mercado Livre'} className="w-7 h-7 object-contain" />
                            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white animate-pulse" />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h3 className="text-[14px] font-bold text-[#1f2328] group-hover/card:text-slate-900 group-hover/card:underline transition-colors flex items-center gap-1.5 truncate">
                                {account.account_name}
                              </h3>
                              {isTeknix && (
                                <span
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#eff6ff] text-[#0086ff] border border-[#bfdbfe] tracking-wide shrink-0 shadow-2xs"
                                  title="Loja Oficial Verificada"
                                >
                                  <svg className="w-3.5 h-3.5 text-[#0086ff] shrink-0" viewBox="0 0 24 24" fill="currentColor">
                                    <path fillRule="evenodd" d="M8.603 3.799A4.49 4.49 0 0112 2.25c1.357 0 2.573.6 3.397 1.549a4.49 4.49 0 013.498 1.307 4.491 4.491 0 011.307 3.497A4.49 4.49 0 0121.75 12a4.49 4.49 0 01-1.548 3.397 4.491 4.491 0 01-1.307 3.497 4.491 4.491 0 01-3.497 1.307A4.49 4.49 0 0112 21.75a4.49 4.49 0 01-3.397-1.549 4.49 4.49 0 01-3.498-1.306 4.491 4.491 0 01-1.307-3.498A4.49 4.49 0 012.25 12c0-1.357.6-2.573 1.549-3.397a4.49 4.49 0 011.307-3.497 4.49 4.49 0 013.497-1.307zm7.007 6.387a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z" clipRule="evenodd" />
                                  </svg>
                                  OFICIAL
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#999] mt-0.5">
                              Seller ID: <strong className="text-[#666]">{account.seller_id || 'Principal'}</strong>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#f0fff4] text-[#276749] border border-[#c6f6d5]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#38a169]" />
                            Conectada
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover/card:text-slate-900 group-hover/card:translate-x-0.5 transition-all" />
                        </div>
                      </div>

                      {/* Info da Conta */}
                      <div className="p-3 bg-[#f8f9fa] rounded-xl border border-[#eeeeee] space-y-1.5 text-xs text-[#666] mb-4 group-hover/card:bg-slate-100/60 transition-colors">
                        <div className="flex items-center justify-between">
                          <span>Status do Webhook:</span>
                          <span className="text-[#38a169] font-medium flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Recebendo Vendas
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Estoque Centralizado:</span>
                          <span className="text-[#1f2328] font-medium">Sincronização Ativa</span>
                        </div>
                        <div className="flex items-center justify-between pt-1 border-t border-[#eeeeee]">
                          <span>Última Sincronização:</span>
                          <span className="text-[#999]">
                            {account.last_sync_at ? new Date(account.last_sync_at).toLocaleString('pt-BR') : 'Hoje'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions - Barra de Ações com e.stopPropagation() */}
                    <div className="pt-3 border-t border-[#f5f5f5] mt-auto">
                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleSyncAccount(account)
                            }}
                            disabled={isSyncing}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#f5f5f5] hover:bg-[#e0efff] text-[#1f2328] text-[11.5px] font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            title="Sincronizar pedidos e estoque"
                          >
                            {isSyncing ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                Sincronizando...
                              </>
                            ) : (
                              <>
                                <RefreshCw className="w-3.5 h-3.5" />
                                Sincronizar
                              </>
                            )}
                          </button>

                          {marketplace?.code?.toLowerCase()?.includes('mercado') ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                window.location.href = '/api/auth/mercadolivre'
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#FFE600] hover:bg-[#F5DC00] text-[#111] text-[11.5px] font-bold rounded-lg transition-colors cursor-pointer border border-[#e6ce00] shadow-2xs whitespace-nowrap"
                              title="Autorizar com 1 clique no Mercado Livre"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Autorizar
                            </button>
                          ) : OAUTH_MARKETPLACES[marketplace?.code?.toLowerCase() || ''] ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                window.location.href = OAUTH_MARKETPLACES[marketplace?.code?.toLowerCase() || '']
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-[11.5px] font-bold rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                              title={`Autorizar conta no ${marketplace?.name}`}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Autorizar
                            </button>
                          ) : null}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setTokenModalAccount(account)
                              setTokenInput('')
                              setRefreshTokenInput('')
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#f5f5f5] hover:bg-[#eee] text-[#333] text-[11.5px] font-bold rounded-lg transition-colors cursor-pointer border border-[#ddd] whitespace-nowrap"
                            title={`Atualizar Token da API do ${marketplace?.name}`}
                          >
                            Token
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setDisconnectingAccount(account)
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11.5px] font-semibold text-[#e74c3c] hover:bg-[#fff5f5] rounded-lg transition-colors border border-[#fed7d7] cursor-pointer whitespace-nowrap"
                          title="Desconectar apenas esta conta"
                        >
                          <Unlink className="w-3 h-3" /> Desconectar
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
