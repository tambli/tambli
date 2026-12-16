'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { DollarSign, Store, ArrowUpRight, Search, CheckCircle2, User, MoreHorizontal, ArrowLeft, Truck, Link2, AlertCircle, Globe, Building2, X, Check } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery'
import { MarketplaceLogo } from '@/components/MarketplaceLogos'
import ShareContextModal from '@/components/internal-chat/ShareContextModal'
import LoadingState from '@/components/ui/LoadingState'
import { createClient } from '@/utils/supabase/client'

function formatBRL(val: number) {
  return `R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function resolveMarketplaceName(o: Record<string, any>, mp: Record<string, any>): string {
  if (mp?.name) return String(mp.name)
  const ch = String(o.channel || '').toLowerCase()
  if (ch === 'site' || ch === 'loja_propria' || ch === 'own_site') return 'Site Próprio (TEKNIX)'
  if (ch === 'mercadolivre' || ch === 'mercado_livre' || ch === 'ml') return 'Mercado Livre'
  if (ch === 'shopee') return 'Shopee'
  if (ch === 'amazon') return 'Amazon'
  if (ch === 'magalu') return 'Magalu'
  const num = String(o.order_number || '').toUpperCase()
  if (num.startsWith('MLB-') || num.startsWith('ML-')) return 'Mercado Livre'
  if (num.startsWith('SHP-')) return 'Shopee'
  if (num.startsWith('AMZ-')) return 'Amazon'
  if (num.startsWith('MAG-')) return 'Magalu'
  if (num.startsWith('TKN-') || num.startsWith('SITE-')) return 'Site Próprio (TEKNIX)'
  return 'Site Próprio (TEKNIX)'
}

function SalesTab() {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [filterMp, setFilterMp] = useState('all')
  const [filterAcc, setFilterAcc] = useState('all')
  const [filterLink, setFilterLink] = useState<'all' | 'linked' | 'unlinked'>('all')
  const [shareSale, setShareSale] = useState<any | null>(null)
  const [actionSale, setActionSale] = useState<any | null>(null)
  const [linkingSale, setLinkingSale] = useState<any | null>(null)
  const [linkMode, setLinkMode] = useState<'site' | 'account'>('account')
  const [linkAccountId, setLinkAccountId] = useState('')
  const [linkCustomerName, setLinkCustomerName] = useState('')
  const [linkCarrier, setLinkCarrier] = useState('')
  const [savingLink, setSavingLink] = useState(false)

  // `orders` is the operational source of truth. The former `sales` table is
  // an analytics projection and must not create a second, divergent list.
  const { data: orders, loading, refetch } = useSupabaseQuery(async (s) => {
    const { data, error } = await s
      .from('orders')
      .select('*, marketplaces(name, code, logo, id), order_items(*, products(id, name, sku, price, supplier_id, suppliers(id, name)))')
      .order('created_at', { ascending: false })

    // Marketplace relations are useful presentation data, not a prerequisite
    // for the operational order list. This mirrors /pedidos and keeps both
    // views on the same source even while an integration is being repaired.
    if (error) {
      const { data: fallbackData, error: fallbackError } = await s
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
      if (fallbackError) throw fallbackError
      return fallbackData || []
    }
    return data || []
  })

  const { data: accounts } = useSupabaseQuery(async (s) => {
    const { data } = await s
      .from('marketplace_accounts')
      .select('id, account_name, marketplace_id, seller_id')
      .or('status.eq.active,status.eq.ACTIVE')
    return data || []
  })

  const accountsById = useMemo(() => {
    const map = new Map<string, Record<string, any>>()
    for (const acc of (accounts || []) as Record<string, any>[]) {
      if (acc.id) map.set(String(acc.id), acc)
    }
    return map
  }, [accounts])

  // Consolidação Inteligente de Vendas com Vinculação Completa
  const consolidatedSales = useMemo(() => {
    const ordersList = (orders || []) as Record<string, any>[]
    return ordersList.map(o => {
      const mp = o.marketplaces || {}
      const items = o.order_items || []
      const qty = items.reduce((sum: number, i: any) => sum + (Number(i.quantity) || 1), 0) || 1
      const marketplaceName = resolveMarketplaceName(o, mp)
      const acc = o.marketplace_account_id ? accountsById.get(String(o.marketplace_account_id)) : null
      const isOwnSite =
        String(o.channel || '').toLowerCase() === 'site' ||
        marketplaceName.toLowerCase().includes('site próprio') ||
        marketplaceName.toLowerCase().includes('loja própria')

      const rawCustomer = String(o.customer_name || '').trim()
      const hasCustomer = Boolean(rawCustomer && rawCustomer.toLowerCase() !== 'comprador')
      const customerName = hasCustomer ? rawCustomer : 'Cliente não identificado'

      const accountName = acc?.account_name
        ? String(acc.account_name)
        : isOwnSite
          ? 'Nosso Site (TEKNIX)'
          : (o.seller_name ? String(o.seller_name) : 'Não vinculado')

      const supplierNames = Array.from(
        new Set(
          items
            .map((i: any) => i.products?.suppliers?.name)
            .filter(Boolean)
        )
      ) as string[]

      const shippingCarrier = o.carrier || o.shipping_method || (marketplaceName === 'Mercado Livre' ? 'Mercado Envios' : isOwnSite ? 'Envio Próprio (Site)' : 'Padrão do canal')
      const shippingOrigin = supplierNames.length > 0
        ? supplierNames.join(', ')
        : isOwnSite
          ? 'Estoque Próprio (TEKNIX)'
          : (acc?.account_name ? `Estoque ${acc.account_name}` : 'Origem não vinculada')

      const isSellerLinked = Boolean(acc?.account_name || o.seller_name || isOwnSite)
      const isFullyLinked = hasCustomer && isSellerLinked

      return {
        id: o.id,
        orderId: o.order_number || o.id?.slice(0, 8),
        customerName,
        customerPhone: o.customer_phone || '',
        hasCustomer,
        marketplaceName,
        marketplaceId: mp.id,
        marketplaceLogo: mp.logo,
        accountName,
        accountId: o.marketplace_account_id,
        isOwnSite,
        isSellerLinked,
        isFullyLinked,
        shippingCarrier,
        shippingOrigin,
        revenue: Number(o.total_amount || 0),
        itemsCount: qty,
        status: ['CANCELADO', 'DEVOLVIDO'].includes(o.status) ? 'CANCELADO' : 'CONCLUIDO',
        date: o.created_at ? new Date(o.created_at).toLocaleDateString('pt-BR') : '—',
        time: o.created_at ? new Date(o.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''
      }
    })
  }, [orders, accountsById])

  const filtered = useMemo(() => {
    return consolidatedSales.filter(s => {
      if (filterMp !== 'all' && s.marketplaceId !== filterMp && s.marketplaceName !== filterMp) return false
      if (filterAcc !== 'all' && s.accountId !== filterAcc) return false
      if (filterLink === 'linked' && !s.isFullyLinked) return false
      if (filterLink === 'unlinked' && s.isFullyLinked) return false
      if (search) {
        const query = search.toLowerCase()
        const matchId = s.orderId.toLowerCase().includes(query)
        const matchCustomer = s.customerName.toLowerCase().includes(query)
        const matchMp = s.marketplaceName.toLowerCase().includes(query)
        const matchAcc = s.accountName.toLowerCase().includes(query)
        const matchOrigin = s.shippingOrigin.toLowerCase().includes(query)
        if (!matchId && !matchCustomer && !matchMp && !matchAcc && !matchOrigin) return false
      }
      return true
    })
  }, [consolidatedSales, filterMp, filterAcc, filterLink, search])

  const openLinkModal = (sale: any) => {
    setLinkingSale(sale)
    setLinkMode(sale.isOwnSite ? 'site' : 'account')
    setLinkAccountId(sale.accountId || ((accounts as any[])?.[0]?.id || ''))
    setLinkCustomerName(sale.hasCustomer ? sale.customerName : '')
    setLinkCarrier(sale.shippingCarrier || '')
  }

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!linkingSale) return
    setSavingLink(true)
    try {
      const supabase = createClient()
      const updates: Record<string, any> = {
        customer_name: linkCustomerName.trim() || linkingSale.customerName,
        carrier: linkCarrier.trim() || null,
      }
      if (linkMode === 'site') {
        updates.marketplace_account_id = null
        updates.channel = 'site'
      } else {
        updates.marketplace_account_id = linkAccountId || null
      }
      const { error } = await supabase.from('orders').update(updates).eq('id', linkingSale.id)
      if (error) {
        // Fallback if `channel` column is not present on `orders`
        delete updates.channel
        await supabase.from('orders').update(updates).eq('id', linkingSale.id)
      }
      setLinkingSale(null)
      await refetch()
    } finally {
      setSavingLink(false)
    }
  }

  const unlinkedCount = consolidatedSales.filter(s => !s.isFullyLinked).length
  const totalRevenue = filtered.reduce((a, b) => a + b.revenue, 0)
  const totalItems = filtered.reduce((a, b) => a + b.itemsCount, 0)

  return (
    <div className="space-y-4">
      {/* Top Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white px-3 py-4 sm:px-5 sm:py-6 rounded-xl sm:rounded-2xl border border-[#e6e6e6] shadow-none">
          <p className="text-[10px] sm:text-[11px] font-semibold text-[#999] uppercase tracking-wider">Receita de Vendas</p>
          <p className="text-xl sm:text-2xl font-bold text-[#111] mt-1 tracking-tight">{formatBRL(totalRevenue)}</p>
          <div className="flex items-center gap-1 text-[10px] sm:text-xs font-medium text-[#16a34a] mt-2">
            <ArrowUpRight className="w-3.5 h-3.5" /> 100% faturamento ativo
          </div>
        </div>

        <div className="bg-white px-3 py-4 sm:px-5 sm:py-6 rounded-xl sm:rounded-2xl border border-[#e6e6e6] shadow-none">
          <p className="text-[10px] sm:text-[11px] font-semibold text-[#999] uppercase tracking-wider">Total de Vendas</p>
          <p className="text-xl sm:text-2xl font-bold text-[#111] mt-1 tracking-tight">{filtered.length}</p>
          <p className="text-[10px] sm:text-xs text-[#777] font-normal mt-1 sm:mt-2">Pedidos processados</p>
        </div>

        <div className="bg-white px-3 py-4 sm:px-5 sm:py-6 rounded-xl sm:rounded-2xl border border-[#e6e6e6] shadow-none">
          <p className="text-[10px] sm:text-[11px] font-semibold text-[#999] uppercase tracking-wider">Itens Vendidos</p>
          <p className="text-xl sm:text-2xl font-bold text-[#111] mt-1 tracking-tight">{totalItems}</p>
          <p className="text-[10px] sm:text-xs text-[#777] font-normal mt-1 sm:mt-2">Unidades expedidas</p>
        </div>

        <div className="bg-white px-3 py-4 sm:px-5 sm:py-6 rounded-xl sm:rounded-2xl border border-[#e6e6e6] shadow-none">
          <p className="text-[10px] sm:text-[11px] font-semibold text-[#999] uppercase tracking-wider">Ticket Médio</p>
          <p className="text-xl sm:text-2xl font-bold text-[#111] mt-1 tracking-tight">{formatBRL(totalRevenue / Math.max(1, filtered.length))}</p>
          <p className="text-[10px] sm:text-xs text-[#16a34a] font-medium mt-1 sm:mt-2">Média por venda</p>
        </div>
      </div>

      {/* Filtros em uma única linha */}
      <div className="sales-filters flex items-center gap-2.5 flex-nowrap overflow-x-auto [&::-webkit-scrollbar]:hidden">
        <div className="flex-1 min-w-[200px] relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#999]" />
          <input
            type="text"
            placeholder="Buscar por pedido, cliente, vendedor ou canal..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-3.5 h-[38px] border border-[#e6e6e6] rounded-lg text-sm font-normal text-[#111] focus:outline-none focus:border-[#1f2328] bg-white transition-colors"
          />
        </div>
        <select 
          value={filterMp} 
          onChange={e => { setFilterMp(e.target.value); setFilterAcc('all') }} 
          className="w-[200px] flex-none h-[38px] px-3 border border-[#e6e6e6] rounded-lg text-sm font-normal text-[#111] focus:outline-none focus:border-[#1f2328] bg-white transition-colors cursor-pointer"
        >
          <option value="all">Todos canais</option>
          <option value="Mercado Livre">Mercado Livre</option>
          <option value="Site Próprio (TEKNIX)">Nosso Site (TEKNIX)</option>
          <option value="Shopee">Shopee</option>
          <option value="Amazon">Amazon</option>
          <option value="Magalu">Magalu</option>
        </select>
        <select 
          value={filterAcc} 
          onChange={e => setFilterAcc(e.target.value)} 
          className="w-[180px] flex-none h-[38px] px-3 border border-[#e6e6e6] rounded-lg text-sm font-normal text-[#111] focus:outline-none focus:border-[#1f2328] bg-white transition-colors cursor-pointer"
        >
          <option value="all">Todas contas</option>
          {(accounts || []).map((a: Record<string, unknown>) => (
            <option key={a.id as string} value={a.id as string}>{a.account_name as string}</option>
          ))}
        </select>
        <select
          value={filterLink}
          onChange={e => setFilterLink(e.target.value as 'all' | 'linked' | 'unlinked')}
          className="w-[190px] flex-none h-[38px] px-3 border border-[#e6e6e6] rounded-lg text-sm font-normal text-[#111] focus:outline-none focus:border-[#1f2328] bg-white transition-colors cursor-pointer"
        >
          <option value="all">Todas vinculações</option>
          <option value="linked">Vinculadas</option>
          <option value="unlinked">Sem vinculação ({unlinkedCount})</option>
        </select>
      </div>

      {/* Tabela de Vendas Ativa */}
      {loading ? (
        <div className="bg-white rounded-xl border border-[#e6e6e6]">
          <LoadingState message="Carregando vendas..." padding={60} />
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#e6e6e6] overflow-hidden shadow-none">
          <div className="overflow-x-auto">
            <table className="sales-table w-full text-left">
              <thead className="bg-[#fafafa] border-b border-[#f0f0f0]">
                <tr>
                  <th className="text-left py-2.5 px-4 font-semibold text-[#666666] text-[11px] uppercase tracking-wider">Pedido / ID</th>
                  <th className="text-left py-2.5 px-4 font-semibold text-[#666666] text-[11px] uppercase tracking-wider">Canal</th>
                  <th className="text-left py-2.5 px-4 font-semibold text-[#666666] text-[11px] uppercase tracking-wider">Cliente</th>
                  <th className="text-left py-2.5 px-4 font-semibold text-[#666666] text-[11px] uppercase tracking-wider">Vendedor / Origem</th>
                  <th className="text-left py-2.5 px-4 font-semibold text-[#666666] text-[11px] uppercase tracking-wider">Envio</th>
                  <th className="text-left py-2.5 px-4 font-semibold text-[#666666] text-[11px] uppercase tracking-wider">Data</th>
                  <th className="text-right py-2.5 px-4 font-semibold text-[#666666] text-[11px] uppercase tracking-wider">Valor Total</th>
                  <th className="text-center py-2.5 px-4 font-semibold text-[#666666] text-[11px] uppercase tracking-wider">Status</th>
                  <th className="text-right py-2.5 px-4 font-semibold text-[#666666] text-[11px] uppercase tracking-wider">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f0f0]">
                {filtered.map(s => (
                  <tr 
                    key={s.id} 
                    onClick={() => router.push(`/pedidos/${s.orderId || s.id}`)} 
                    className="hover:bg-[#fafafa] transition-colors cursor-pointer group"
                  >
                    <td
                      className="py-4 px-4 text-[#111111]"
                      style={{ fontSize: '12px', fontFamily: 'inherit', fontWeight: 400 }}
                    >
                      <div className="font-mono font-medium text-[#111111]">{s.orderId}</div>
                      <div className="text-[11px] text-[#888888]">{s.itemsCount} un</div>
                    </td>
                    <td className="py-4 px-4 text-[#555555]">
                      <div className="flex items-center gap-2" title={s.marketplaceName}>
                        <MarketplaceLogo name={s.marketplaceName} className="w-4 h-4 shrink-0" />
                        <span className="text-[12px] font-medium text-[#222222] truncate max-w-[130px]">{s.marketplaceName}</span>
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="flex items-center gap-1.5 min-w-0 max-w-[160px]">
                        <User className="w-3.5 h-3.5 text-[#94a3b8] shrink-0" />
                        <span className={`text-[12px] truncate ${s.hasCustomer ? 'font-medium text-[#111111]' : 'text-[#d97706] italic'}`} title={s.customerName}>
                          {s.customerName}
                        </span>
                      </div>
                      {s.customerPhone && (
                        <span className="text-[10.5px] text-[#888888] block pl-5 truncate">{s.customerPhone}</span>
                      )}
                    </td>
                    <td className="py-4 px-4" onClick={e => e.stopPropagation()}>
                      {s.isSellerLinked ? (
                        <button
                          type="button"
                          onClick={() => openLinkModal(s)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            s.isOwnSite
                              ? 'bg-[#eff6ff] text-[#1d4ed8] border-[#bfdbfe] hover:bg-[#dbeafe]'
                              : 'bg-[#f8fafc] text-[#1f2328] border-[#e2e8f0] hover:bg-[#f1f5f9]'
                          }`}
                          title="Clique para ajustar vinculação"
                        >
                          {s.isOwnSite
                            ? <img src="/tambli-logo.svg" alt="Tambli" className="w-3.5 h-3.5 object-contain shrink-0" />
                            : <Building2 className="w-3 h-3 shrink-0" />}
                          <span className="truncate max-w-[140px]">{s.accountName}</span>
                          <Check className="w-3 h-3 text-[#16a34a] shrink-0" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openLinkModal(s)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#fffbeb] text-[#b45309] border border-[#fde68a] hover:bg-[#fef3c7] transition-colors cursor-pointer"
                          title="Vincular vendedor ou marcar como Nosso Site"
                        >
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>Ticar / Vincular</span>
                        </button>
                      )}
                    </td>
                    <td className="py-4 px-4 text-[12px] text-[#555555]">
                      <div className="flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5 text-[#94a3b8] shrink-0" />
                        <span className="truncate max-w-[140px] font-medium text-[#222222]" title={s.shippingOrigin}>{s.shippingOrigin}</span>
                      </div>
                      <span className="text-[10.5px] text-[#888888] block pl-5 truncate">{s.shippingCarrier}</span>
                    </td>
                    <td className="py-4 px-4 text-[#666666] font-normal text-[12px] whitespace-nowrap">
                      {s.date} <span className="text-[#999999] text-[11px]">{s.time}</span>
                    </td>
                    <td className="py-4 px-4 text-right font-semibold text-[#111111] text-[13px] whitespace-nowrap">
                      {formatBRL(s.revenue)}
                    </td>
                    <td className="py-4 px-4 text-center">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        s.status === 'CONCLUIDO' 
                          ? 'bg-[#ecfdf5] text-[#16a34a] border border-[#bbf7d0]' 
                          : 'bg-[#fef2f2] text-[#ef4444] border border-[#fecaca]'
                      }`}>
                        {s.status === 'CONCLUIDO' ? 'Concluída' : 'Cancelada'}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-right">
                      <div className="relative flex items-center justify-end gap-1.5" onClick={e => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => openLinkModal(s)}
                          title="Vincular / Ticar origem"
                          aria-label="Vincular origem"
                          className={`h-7 px-2 flex items-center gap-1 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer shadow-none ${
                            s.isFullyLinked
                              ? 'border-[#e6e6e6] bg-white hover:bg-[#F7F7F7] text-[#555555]'
                              : 'border-[#fde68a] bg-[#fffbeb] hover:bg-[#fef3c7] text-[#b45309]'
                          }`}
                        >
                          <Link2 className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => setActionSale(actionSale?.id === s.id ? null : s)}
                          title="Mais ações"
                          aria-label="Mais ações"
                          className="w-7 h-7 flex items-center justify-center rounded-lg border border-[#e6e6e6] bg-white hover:bg-[#F7F7F7] text-[#555555] transition-all cursor-pointer shadow-none"
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        </button>
                        {actionSale?.id === s.id && (
                          <div className="absolute right-0 top-9 z-20 min-w-[180px] rounded-lg border border-[#e6e6e6] bg-white p-1.5 text-left shadow-lg">
                            <button
                              onClick={() => { setActionSale(null); openLinkModal(s) }}
                              className="w-full rounded-md px-3 py-2 text-left text-xs text-[#333] hover:bg-[#f5f5f5]"
                            >
                              Vincular cliente / vendedor
                            </button>
                            <button
                              onClick={() => { setActionSale(null); setShareSale(s) }}
                              className="w-full rounded-md px-3 py-2 text-left text-xs text-[#333] hover:bg-[#f5f5f5]"
                            >
                              Compartilhar no chat
                            </button>
                            <button
                              onClick={() => router.push(`/pedidos/${s.orderId || s.id}`)}
                              className="w-full rounded-md px-3 py-2 text-left text-xs text-[#333] hover:bg-[#f5f5f5]"
                            >
                              Abrir detalhes
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {linkingSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setLinkingSale(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#e6e6e6] p-6 shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#f0f0f0]">
              <div>
                <h3 className="text-sm font-bold text-[#111]">Vincular Venda #{linkingSale.orderId}</h3>
                <p className="text-xs text-[#666] mt-0.5">Defina cliente, vendedor/site e origem do envio</p>
              </div>
              <button type="button" onClick={() => setLinkingSale(null)} className="p-1.5 rounded-lg text-[#888] hover:bg-[#f5f5f5] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveLink} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#333] mb-1.5">De quem é essa venda?</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLinkMode('site')}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      linkMode === 'site'
                        ? 'bg-[#1f2328] text-white border-[#1f2328]'
                        : 'bg-white text-[#444] border-[#e6e6e6] hover:bg-[#fafafa]'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Nosso Site (TEKNIX)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkMode('account')}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      linkMode === 'account'
                        ? 'bg-[#1f2328] text-white border-[#1f2328]'
                        : 'bg-white text-[#444] border-[#e6e6e6] hover:bg-[#fafafa]'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    Vendedor / Conta
                  </button>
                </div>
              </div>

              {linkMode === 'account' && (
                <div>
                  <label className="block text-xs font-semibold text-[#333] mb-1">Conta / Vendedor</label>
                  <select
                    value={linkAccountId}
                    onChange={e => setLinkAccountId(e.target.value)}
                    required
                    className="w-full h-9 px-3 border border-[#e6e6e6] rounded-lg text-sm text-[#111] bg-white focus:outline-none focus:border-[#1f2328]"
                  >
                    <option value="">Selecione a conta / vendedor...</option>
                    {(accounts || []).map((a: Record<string, unknown>) => (
                      <option key={a.id as string} value={a.id as string}>{a.account_name as string}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#333] mb-1">Cliente (Quem comprou)</label>
                <input
                  type="text"
                  value={linkCustomerName}
                  onChange={e => setLinkCustomerName(e.target.value)}
                  placeholder="Nome completo do cliente"
                  className="w-full h-9 px-3 border border-[#e6e6e6] rounded-lg text-sm text-[#111] bg-white focus:outline-none focus:border-[#1f2328]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#333] mb-1">Origem / Método de Envio</label>
                <input
                  type="text"
                  value={linkCarrier}
                  onChange={e => setLinkCarrier(e.target.value)}
                  placeholder="Ex: Mercado Envios, Correios, Estoque Próprio"
                  className="w-full h-9 px-3 border border-[#e6e6e6] rounded-lg text-sm text-[#111] bg-white focus:outline-none focus:border-[#1f2328]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLinkingSale(null)}
                  className="px-4 py-2 rounded-lg border border-[#e6e6e6] text-xs font-semibold text-[#555] hover:bg-[#f5f5f5] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingLink}
                  className="px-4 py-2 rounded-lg bg-[#1f2328] hover:bg-black text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingLink ? 'Salvando...' : 'Confirmar Vinculação'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {shareSale && (
        <ShareContextModal
          isOpen={!!shareSale}
          onClose={() => setShareSale(null)}
          title={`Venda: ${shareSale.orderId}`}
          messageType="CARD_ORDER"
          metadata={{
            order_id: shareSale.id,
            order_number: shareSale.orderId,
            customer_name: shareSale.customerName,
            total_amount: shareSale.revenue,
            marketplace_name: shareSale.marketplaceName
          }}
          defaultNote={`Compartilhando venda ${shareSale.orderId} (${shareSale.customerName} - ${formatBRL(shareSale.revenue)}).`}
        />
      )}
    </div>
  )
}

function MarketplacesTab() {
  const { data: marketplaces, loading } = useSupabaseQuery(async (s) => {
    const { data } = await s.from('marketplaces').select('*').order('name')
    return data || []
  })

  return (
    <div className="space-y-4">
      {loading ? (
        <div className="bg-white rounded-2xl border border-[#e6e6e6]">
          <LoadingState message="Carregando canais..." padding={60} />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(marketplaces || []).map((m: any) => (
            <div key={m.id} className="bg-white px-5 py-6 rounded-2xl border border-[#e6e6e6] shadow-2xs flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-[#fafafa] border border-[#eee] flex items-center justify-center">
                  <MarketplaceLogo name={m.name} className="w-7 h-7" />
                </div>
                <div>
                  <p className="font-extrabold text-[#111] text-[14px]">{m.name}</p>
                  <p className="text-sm text-[#16a34a] font-bold mt-0.5">Sincronização Ativa</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-[#ecfdf5] text-[#16a34a] border border-[#bbf7d0]">
                Online
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function VendasPage() {
  return (
    <div className="-mx-3 sm:-mx-6 lg:-mx-12 xl:-mx-16 px-3 sm:px-4 lg:px-6 xl:px-8">
      <div className="mp-stack">
        <Tabs defaultValue="vendas" plain>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#eeeeee] pb-4 mb-6">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => window.history.back()}
                className="hub-mobile-back-btn !w-8 !h-8 sm:!w-9 sm:!h-9 !rounded-xl"
                aria-label="Voltar"
                title="Voltar"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <h1 className="text-[15px] sm:text-[16px] font-bold tracking-tight text-[#111111] leading-tight">
                  Vendas
                </h1>
                <p className="text-[11px] sm:text-xs text-[#888888] leading-tight mt-0.5">
                  Monitoramento de vendas, canais integrados e pedidos
                </p>
              </div>
            </div>

            <TabsList align="right" className="shrink-0">
              <TabsTrigger variant="icon" value="vendas" title="Vendas">
                <DollarSign size={19} strokeWidth={2} className="w-5 h-5 shrink-0" />
              </TabsTrigger>
              <TabsTrigger variant="icon" value="marketplaces" title="Canais">
                <Store size={19} strokeWidth={2} className="w-5 h-5 shrink-0" />
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="vendas"><SalesTab /></TabsContent>
          <TabsContent value="marketplaces"><MarketplacesTab /></TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
