'use client'

import { useState, useEffect } from 'react'
import { X, CheckCircle2, Loader2, ArrowRight, Zap, ExternalLink, Key, Store, RefreshCw, AlertCircle, ShieldCheck } from 'lucide-react'
import { MarketplaceLogo } from '@/components/MarketplaceLogos'
import { createClient } from '@/utils/supabase/client'
import { useNotification } from '@/contexts/NotificationContext'

interface ConnectMarketplaceModalProps {
  open: boolean
  onClose: () => void
  onSuccess: () => void
  initialPlatformId?: string
}

interface PlatformConfig {
  id: string
  name: string
  code: string
  tagline: string
  color: string
  bgColor: string
  borderColor: string
  authType: 'oauth' | 'token' | 'shopify'
  authUrl?: string
  tokenLabel?: string
  tokenPlaceholder?: string
  fields?: { key: string; label: string; placeholder: string; type?: string; required?: boolean }[]
  disabled?: boolean
}

const PLATFORMS: PlatformConfig[] = [
  {
    id: 'mercadolivre',
    name: 'Mercado Livre',
    code: 'MERCADO_LIVRE',
    tagline: 'Vendas, anúncios, estoque e etiquetas de envio',
    color: '#FFE600',
    bgColor: 'bg-[#FFFDE7]',
    borderColor: 'border-[#FFE600]',
    authType: 'oauth',
    authUrl: '/api/auth/mercadolivre',
    fields: [
      { key: 'account_name', label: 'Nome / Apelido da Conta', placeholder: 'Ex: TEKNIXBRASIL 2 ou Nome da Loja', required: true },
      { key: 'seller_id', label: 'ID do Vendedor (User ID)', placeholder: 'Ex: 470831049', required: true },
      { key: 'access_token', label: 'Token de Acesso / Access Token (Opcional se clicar no botão acima)', placeholder: 'APP_USR-8874323668438382-...', type: 'password' },
    ]
  },
  {
    id: 'shopee',
    name: 'Shopee',
    code: 'SHOPEE',
    tagline: 'Sincronização de pedidos, estoque e catálogo',
    color: '#EE4D2D',
    bgColor: 'bg-[#FFF2EE]',
    borderColor: 'border-[#EE4D2D]',
    authType: 'token',
    fields: [
      { key: 'account_name', label: 'Nome / Apelido da Loja', placeholder: 'Ex: TEKNIX Shopee Oficial', required: true },
      { key: 'seller_id', label: 'ID da Loja (Shop ID)', placeholder: 'Ex: 123456789', required: true },
      { key: 'access_token', label: 'Partner Key / Access Token', placeholder: 'Token de acesso da API Shopee', type: 'password', required: true },
    ]
  },
  {
    id: 'magalu',
    name: 'Magazine Luiza',
    code: 'MAGALU',
    tagline: 'Sincronização de pedidos e estoque Magalu',
    color: '#0086FF',
    bgColor: 'bg-[#EBF5FF]',
    borderColor: 'border-[#0086FF]',
    authType: 'token',
    fields: [
      { key: 'account_name', label: 'Nome / Apelido da Loja', placeholder: 'Ex: TEKNIX Magalu', required: true },
      { key: 'seller_id', label: 'Seller ID Magalu', placeholder: 'Ex: magalu_teknix', required: true },
      { key: 'access_token', label: 'Chave de Acesso / Token API', placeholder: 'Token do Integrakit / Magalu', type: 'password', required: true },
    ]
  },
  {
    id: 'amazon',
    name: 'Amazon',
    code: 'AMAZON',
    tagline: 'Sincronização de pedidos, estoque e catálogo Amazon SP-API',
    color: '#FF9900',
    bgColor: 'bg-[#FFF8E7]',
    borderColor: 'border-[#FF9900]',
    authType: 'token',
    fields: [
      { key: 'account_name', label: 'Nome da Loja Amazon', placeholder: 'Ex: TEKNIX Amazon Store', required: true },
      { key: 'seller_id', label: 'Merchant / Seller ID', placeholder: 'Ex: A21TJRUUN4KGV', required: true },
      { key: 'access_token', label: 'LWA Refresh Token / Client Secret', placeholder: 'Atzr|...', type: 'password', required: true },
    ]
  },
  {
    id: 'tiktok',
    name: 'TikTok Shop',
    code: 'TIKTOK_SHOP',
    tagline: 'Vendas, catálogo e pedidos TikTok Shop',
    color: '#000000',
    bgColor: 'bg-[#F5F5F5]',
    borderColor: 'border-[#333333]',
    authType: 'token',
    fields: [
      { key: 'account_name', label: 'Nome da Loja TikTok', placeholder: 'Ex: TEKNIX TikTok Shop', required: true },
      { key: 'seller_id', label: 'Shop Cipher / Seller ID', placeholder: 'Ex: ROW_12345678', required: true },
      { key: 'access_token', label: 'Access Token / App Secret', placeholder: 'Token da API TikTok Shop Partner', type: 'password', required: true },
    ]
  },
  {
    id: 'shopify',
    name: 'Shopify',
    code: 'SHOPIFY',
    tagline: 'Catálogo e pedidos Shopify',
    color: '#95BF47',
    bgColor: 'bg-[#F4F9EC]',
    borderColor: 'border-[#95BF47]',
    authType: 'token',
    fields: [
      { key: 'account_name', label: 'Nome da Loja', placeholder: 'Ex: Loja Shopify Principal', required: true },
      { key: 'seller_id', label: 'Domínio (myshopify.com)', placeholder: 'Ex: loja.myshopify.com', required: true },
      { key: 'access_token', label: 'Admin API Access Token', placeholder: 'shpat_...', type: 'password', required: true },
    ]
  },
]

export default function ConnectMarketplaceModal({ open, onClose, onSuccess, initialPlatformId }: ConnectMarketplaceModalProps) {
  const { notify } = useNotification()
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformConfig | null>(null)
  const [authSubMode, setAuthSubMode] = useState<'oauth' | 'manual'>('oauth')
  const [formData, setFormData] = useState<Record<string, string>>({})
  const [connecting, setConnecting] = useState(false)
  const [showOther, setShowOther] = useState(false)

  // Auto-seleciona a plataforma inicial quando modal abre
  useEffect(() => {
    if (open && initialPlatformId) {
      const cleanTarget = initialPlatformId.toLowerCase().replace(/[^a-z0-9]/g, '')
      const match = PLATFORMS.find(p => {
        const pId = p.id.toLowerCase().replace(/[^a-z0-9]/g, '')
        const pCode = p.code.toLowerCase().replace(/[^a-z0-9]/g, '')
        const pName = p.name.toLowerCase().replace(/[^a-z0-9]/g, '')
        return pId === cleanTarget || pCode === cleanTarget || pName.includes(cleanTarget) || cleanTarget.includes(pId) || cleanTarget.includes(pCode)
      })
      if (match) {
        setSelectedPlatform(match)
        setAuthSubMode(match.authType === 'oauth' ? 'oauth' : 'manual')
        setFormData({ account_name: `Loja ${match.name}` })
      }
    } else if (!open) {
      setSelectedPlatform(null)
    }
  }, [open, initialPlatformId])

  if (!open) return null

  const handleSelect = (p: PlatformConfig) => {
    if (p.disabled) return
    setSelectedPlatform(p)
    setAuthSubMode('oauth')
    setFormData({ account_name: `Minha Loja ${p.name}` })
  }

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedPlatform || selectedPlatform.disabled) return

    setConnecting(true)

    try {
      const accountName = formData.account_name || `Loja ${selectedPlatform.name}`
      const sellerId = formData.seller_id || formData.store_domain
      const accessToken = formData.access_token

      if (!sellerId && !accountName) {
        throw new Error('Informe o ID do Vendedor ou Nome da Conta.')
      }

      // Envia diretamente para a API do servidor Flow, que possui privilégios de banco
      // e garante a inserção em marketplace_connections e marketplace_accounts
      const res = await fetch('/api/marketplaces/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform_id: selectedPlatform.id,
          platform_code: selectedPlatform.code,
          account_name: accountName,
          seller_id: sellerId,
          access_token: accessToken || null
        })
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Falha ao salvar conta no banco de dados.')
      }

      // Notifica em tempo real para atualizar todas as telas instantaneamente
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('teknix:data-updated'))
      }

      notify({
        type: 'success',
        title: 'Conta Conectada com Sucesso!',
        message: data.message || `A conta "${accountName}" foi conectada e salva no sistema.`
      })

      onSuccess()
      onClose()
      setSelectedPlatform(null)
    } catch (err: unknown) {
      console.error('Erro na conexão:', err)
      notify({
        type: 'error',
        title: 'Erro ao Conectar',
        message: err instanceof Error ? err.message : 'Não foi possível salvar a conta no banco de dados.'
      })
    } finally {
      setConnecting(false)
    }
  }

  const handleOAuthRedirect = (url: string) => {
    window.location.href = url
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-[4px] p-3 sm:p-5 animate-in fade-in duration-200">
      <div className="bg-white rounded-[22px] w-full max-w-4xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.3)] flex flex-col max-h-[90vh] overflow-hidden border border-slate-200/90">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 sm:px-7 py-4 border-b border-slate-100 bg-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200/60 flex items-center justify-center text-amber-600 shadow-xs">
              <Zap className="w-5 h-5 fill-amber-500/20 text-amber-600" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[16.5px] font-bold text-slate-900 tracking-tight">
                  Conectar Canal de Venda
                </h2>
                {selectedPlatform && (
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200/80">
                    {selectedPlatform.name}
                  </span>
                )}
              </div>
              <p className="text-[12px] text-slate-500 mt-0.5">
                {selectedPlatform
                  ? `Configure a sincronização automática de pedidos e estoque com o ${selectedPlatform.name}.`
                  : 'Selecione o marketplace para autenticar e sincronizar estoque e pedidos automaticamente.'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content (com visual landscape) */}
        <div className="p-6 sm:p-7 overflow-y-auto">
          {!selectedPlatform ? (
            <>
              <p className="text-[11px] font-semibold uppercase text-slate-400 tracking-wider mb-3">
                Canais Disponíveis para Integração Direta
              </p>

              {/* Grid 3 colunas em landscape */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                {PLATFORMS.map(p => (
                  <div
                    key={p.id}
                    onClick={() => handleSelect(p)}
                    className={`p-4 rounded-2xl border transition-all flex flex-col justify-between ${
                      p.disabled
                        ? 'border-slate-200 bg-slate-50/60 opacity-65 cursor-not-allowed'
                        : 'border-slate-200 hover:border-slate-900 hover:shadow-md cursor-pointer bg-white group'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="w-11 h-11 rounded-xl bg-slate-50 border border-slate-100 p-2 flex items-center justify-center">
                          <MarketplaceLogo name={p.name} className="w-7 h-7" />
                        </div>
                        {p.disabled ? (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                            Em breve
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 group-hover:bg-slate-900 group-hover:text-white transition-colors">
                            Conectar →
                          </span>
                        )}
                      </div>
                      <h3 className="text-[14px] font-bold text-slate-800 group-hover:text-slate-900 transition-colors">
                        {p.name}
                      </h3>
                      <p className="text-[11.5px] text-slate-500 mt-1 leading-relaxed line-clamp-2">
                        {p.tagline}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[10.5px] text-slate-400">
                      <span>API & Webhook</span>
                      {p.disabled ? (
                        <span className="flex items-center gap-1 text-slate-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                          Em breve
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-emerald-600 font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Disponível
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Shopee & Amazon info */}
              <div className="mt-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center gap-2.5 text-[11.5px] text-slate-500">
                <Store className="w-4 h-4 text-slate-400" />
                <span>Novos marketplaces (Amazon, Shopee, TikTok Shop) são integrados diretamente pelo ecossistema TEKNIX.</span>
              </div>
            </>
          ) : (
            /* Selected Platform Form em Layout Paisagem (2 colunas) */
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* Coluna Esquerda: Canal, Recursos e Dicas (5 de 12 colunas) */}
              <div className="md:col-span-5 space-y-3.5">
                {/* Identidade do Canal */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-white p-2 border border-slate-200/90 shadow-xs flex items-center justify-center shrink-0">
                      <MarketplaceLogo name={selectedPlatform.name} className="w-7 h-7" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[14px] font-bold text-slate-900 truncate">{selectedPlatform.name}</h3>
                      <p className="text-[11px] text-slate-500 line-clamp-1">{selectedPlatform.tagline}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPlatform(null)}
                    className="text-[11.5px] text-slate-600 hover:text-slate-900 font-semibold px-2.5 py-1 rounded-lg hover:bg-slate-200/70 transition-colors shrink-0 ml-2"
                  >
                    Trocar
                  </button>
                </div>

                {/* Card de Recursos e Vantagens */}
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/70 space-y-2">
                  <p className="text-[11.5px] font-bold text-emerald-950 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Recursos incluídos na integração:</span>
                  </p>
                  <ul className="text-[11px] text-emerald-900/90 space-y-1 pl-5 list-disc leading-relaxed">
                    <li>Sincronização em tempo real de pedidos</li>
                    <li>Atualização automática de estoque central</li>
                    <li>Emissão de etiquetas de envio</li>
                    <li>Sincronização de catálogo e anúncios</li>
                  </ul>
                </div>

                {/* Dica para novas contas */}
                {selectedPlatform.authType === 'oauth' && (
                  <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200/80 text-left text-[11px] text-amber-900 space-y-0.5">
                    <p className="font-bold flex items-center gap-1.5 text-amber-800">
                      <span>ℹ️</span> Dica:
                    </p>
                    <p className="text-amber-900/90 leading-relaxed">
                      Se o Mercado Livre solicitar aprovação do app, use a aba <strong>Token Manual</strong> para conectar imediatamente.
                    </p>
                  </div>
                )}
              </div>

              {/* Coluna Direita: Alternador de Modo e Ação Principal (7 de 12 colunas) */}
              <div className="md:col-span-7 space-y-3.5">
                {selectedPlatform.disabled ? (
                  <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1">
                    <p className="text-[13px] font-medium text-slate-600">Esta integração ainda não está disponível.</p>
                    <p className="text-[11.5px] text-slate-400">Estamos trabalhando para disponibilizar em breve.</p>
                  </div>
                ) : (
                  <>
                    {/* SEGMENTED CONTROL RESUMIDO E ELEGANTE */}
                    {selectedPlatform.authType === 'oauth' && (
                      <div className="p-1 bg-[#f1f3f5] rounded-xl border border-slate-200/80 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setAuthSubMode('oauth')}
                          className={`flex-1 py-2 px-3 rounded-lg transition-all text-center cursor-pointer flex items-center justify-center gap-1.5 text-[12px] whitespace-nowrap ${
                            authSubMode === 'oauth'
                              ? 'bg-white text-slate-900 shadow-xs border border-slate-200/90 font-bold'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-white/50 font-medium'
                          }`}
                        >
                          <Zap className={`w-3.5 h-3.5 shrink-0 ${authSubMode === 'oauth' ? 'text-amber-500 fill-amber-500/20' : 'text-slate-400'}`} />
                          <span className="whitespace-nowrap">1 Clique (OAuth)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAuthSubMode('manual')}
                          className={`flex-1 py-2 px-3 rounded-lg transition-all text-center cursor-pointer flex items-center justify-center gap-1.5 text-[12px] whitespace-nowrap ${
                            authSubMode === 'manual'
                              ? 'bg-white text-slate-900 shadow-xs border border-slate-200/90 font-bold'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-white/50 font-medium'
                          }`}
                        >
                          <Key className={`w-3.5 h-3.5 shrink-0 ${authSubMode === 'manual' ? 'text-blue-500' : 'text-slate-400'}`} />
                          <span className="whitespace-nowrap">Token Manual</span>
                        </button>
                      </div>
                    )}

                    {/* Modo 1-Clique OAuth */}
                    {selectedPlatform.authType === 'oauth' && authSubMode === 'oauth' ? (
                      <div className="p-5 rounded-2xl bg-gradient-to-b from-slate-50/80 to-white border border-slate-200/90 space-y-3.5 text-center shadow-xs">
                        <div className="w-13 h-13 rounded-2xl bg-white shadow-xs border border-slate-200/80 mx-auto flex items-center justify-center p-2.5">
                          <MarketplaceLogo name={selectedPlatform.name} className="w-8 h-8" />
                        </div>
                        <div>
                          <h4 className="text-[14.5px] font-bold text-slate-900">Autenticação Instantânea</h4>
                          <p className="text-[12px] text-slate-500 mt-0.5 max-w-sm mx-auto leading-relaxed">
                            Autorize a sincronização diretamente no <strong>{selectedPlatform.name}</strong>.
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (selectedPlatform.authUrl) {
                              window.location.href = selectedPlatform.authUrl
                            }
                          }}
                          className="w-full py-3 px-4 bg-[#FFE600] hover:bg-[#F5DC00] text-[#111] text-[13px] font-extrabold rounded-xl flex items-center justify-center gap-2 shadow-sm hover:shadow transition-all cursor-pointer"
                        >
                          <span>Entrar no {selectedPlatform.name} e Autorizar</span>
                          <ExternalLink className="w-4 h-4 text-[#111]" />
                        </button>

                        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>OAuth 2.0 oficial e criptografado</span>
                        </div>
                      </div>
                    ) : (
                      /* Modo Inserção Manual de Token */
                      <form id="connect-mp-form" onSubmit={handleConnect} className="space-y-3 p-4.5 rounded-2xl bg-slate-50/70 border border-slate-200/80 shadow-xs">
                        {selectedPlatform.fields?.map(f => (
                          <div key={f.key}>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              {f.label} {f.required && <span className="text-red-500">*</span>}
                            </label>
                            <input
                              type={f.type || 'text'}
                              required={f.required}
                              placeholder={f.placeholder}
                              value={formData[f.key] || ''}
                              onChange={e => setFormData({ ...formData, [f.key]: e.target.value })}
                              className="w-full h-9.5 px-3 rounded-xl border border-slate-300 bg-white text-[12.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 transition-all"
                            />
                          </div>
                        ))}

                        <div className="p-2.5 rounded-xl bg-white border border-emerald-200/80 flex items-center gap-2 text-[11px] text-emerald-800">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>Ao salvar, o TEKNIX iniciará a sincronização automática e segura.</span>
                        </div>
                      </form>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 sm:px-7 py-3.5 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              if (selectedPlatform) setSelectedPlatform(null)
              else onClose()
            }}
            disabled={connecting}
            className="px-4 py-2 text-[12px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
          >
            {selectedPlatform ? '← Voltar aos Canais' : 'Cancelar'}
          </button>

          {selectedPlatform && (
            selectedPlatform.disabled ? (
              <button
                type="button"
                disabled
                className="px-5 py-2.5 bg-slate-200 text-slate-400 text-[12px] font-bold rounded-xl cursor-not-allowed"
              >
                Em breve
              </button>
            ) : selectedPlatform.authType === 'oauth' && authSubMode === 'oauth' ? (
              <button
                type="button"
                onClick={() => {
                  if (selectedPlatform.authUrl) {
                    window.location.href = selectedPlatform.authUrl
                  }
                }}
                className="px-5 py-2.5 bg-[#FFE600] hover:bg-[#F5DC00] text-[#111] text-[12.5px] font-extrabold rounded-xl shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" />
                Autorizar no {selectedPlatform.name}
              </button>
            ) : (
              <button
                type="submit"
                form="connect-mp-form"
                disabled={connecting}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-[12.5px] font-bold rounded-xl shadow-xs transition-colors flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {connecting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Conectando API...
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    Conectar {selectedPlatform.name}
                  </>
                )}
              </button>
            )
          )}
        </div>

      </div>
    </div>
  )
}

