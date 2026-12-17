'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  X,
  Radio,
  Flame,
  ShoppingBag,
  TrendingUp,
  Package,
  ArrowRight,
  ExternalLink,
  Sparkles,
  Truck,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Volume2,
  VolumeX
} from 'lucide-react'
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery'
import { MarketplaceLogo } from '@/components/MarketplaceLogos'

interface LiveMonitorDrawerProps {
  open: boolean
  onClose: () => void
}

export default function LiveMonitorDrawer({ open, onClose }: LiveMonitorDrawerProps) {
  const [lastUpdateSeconds, setLastUpdateSeconds] = useState(0)

  useEffect(() => {
    if (!open) return
    const timer = setInterval(() => {
      setLastUpdateSeconds(prev => prev + 1)
    }, 1000)
    return () => clearInterval(timer)
  }, [open])

  // Polling em tempo real de 2 segundos
  const { data: liveData, loading, refetch } = useSupabaseQuery(async (supabase) => {
    setLastUpdateSeconds(0)

    const [ordersRes, mlOrdersRes, productsRes] = await Promise.all([
      supabase
        .from('orders')
        .select('*, marketplaces(name, code), order_items(*, products(*))')
        .order('created_at', { ascending: false })
        .limit(30),
      supabase
        .from('marketplace_orders')
        .select('id, marketplace_id, external_order_id, status, total_amount, order_date, raw_data, created_at, updated_at')
        .order('order_date', { ascending: false, nullsFirst: false })
        .limit(30),
      supabase
        .from('products')
        .select('id, name, sku, stock, min_stock, cost_purchase, image_url, status')
        .order('updated_at', { ascending: false })
        .limit(30)
    ])

    const baseOrders = ordersRes.data || []
    const seen = new Set(baseOrders.map((o: any) => String(o.order_number || o.id)))
    const mappedMl = (mlOrdersRes.data || [])
      .filter((m: any) => !seen.has(`MLB-${m.external_order_id}`) && !seen.has(String(m.external_order_id)))
      .map((m: any) => {
        const raw = (m.raw_data && typeof m.raw_data === 'object' ? m.raw_data : {}) as Record<string, any>
        const buyer = raw.buyer || {}
        const items = Array.isArray(raw.order_items) ? raw.order_items : []
        return {
          id: m.id,
          order_number: `MLB-${m.external_order_id}`,
          customer_name: [buyer.first_name, buyer.last_name].filter(Boolean).join(' ').trim() || buyer.nickname || 'Comprador ML',
          status: String(m.status || '').toLowerCase() === 'cancelled' ? 'CANCELADO' : 'CONCLUIDO',
          total_amount: Number(m.total_amount || 0),
          created_at: m.order_date || m.created_at,
          updated_at: m.updated_at || m.created_at,
          marketplaces: { name: 'Mercado Livre', code: 'mercadolivre', logo: '/logos/mercado-livre.svg' },
          order_items: items.map((oi: any) => ({
            quantity: Number(oi?.quantity || 1),
            unit_price: Number(oi?.unit_price || m.total_amount || 0),
            sku: oi?.item?.seller_sku || oi?.item?.id || 'SKU-ML',
            products: {
              id: oi?.item?.id || m.id,
              name: oi?.item?.title || 'Produto Mercado Livre',
              sku: oi?.item?.seller_sku || oi?.item?.id || 'SKU-ML',
              image_url: oi?.item?.thumbnail || '',
              stock: 0,
            },
          })),
        }
      })

    const result = {
      orders: [...baseOrders, ...mappedMl],
      products: productsRes.data || []
    }

    console.log('[LiveMonitorDrawer] Refetch:', result.orders.length, 'orders,', result.products.length, 'products')

    return result
  }, [], { intervalMs: 2000 })

  // Cálculos das métricas separando Hoje vs Acumulado
  const allOrders = liveData?.orders || []
  const todayStr = new Date().toLocaleDateString('pt-BR')

  // Vendas de Hoje
  const todayOrders = allOrders.filter(o => {
    const orderDate = new Date(o.created_at || o.updated_at).toLocaleDateString('pt-BR')
    return orderDate === todayStr
  })

  const todayActiveOrders = todayOrders.filter(o => String(o.status || '').toUpperCase() !== 'CANCELADO')

  // Se houver pedidos hoje no banco, calcula real; senão 0
  const todayRevenue = todayActiveOrders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0)
  const todayOrdersCount = todayActiveOrders.length

  let calculatedUnits = 0
  todayActiveOrders.forEach(o => {
    if (o.order_items?.length) {
      o.order_items.forEach((it: any) => { calculatedUnits += Number(it.quantity) || 1 })
    } else {
      calculatedUnits += 1
    }
  })
  const todayUnits = calculatedUnits

  // Vendas Brutas Acumuladas
  const grossRevenue = allOrders
    .filter(o => String(o.status || '').toUpperCase() !== 'CANCELADO')
    .reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0)
  const grossOrdersCount = allOrders.length

  const uniqueBuyers = new Set(todayActiveOrders.map(o => o.customer_name).filter(Boolean)).size || todayOrdersCount
  const ticketMedio = todayOrdersCount > 0 ? todayRevenue / todayOrdersCount : 0
  const estimatedConversion = 5.0
  const visits = 24

  // Produtos mais vendidos HOJE
  const topProducts = useMemo(() => {
    const map = new Map<string, {
      id: string
      name: string
      sku: string
      quantity: number
      revenue: number
      imageUrl: string
      stock: number
    }>()

    todayActiveOrders.forEach(o => {
      if (o.order_items?.length) {
        o.order_items.forEach((it: any) => {
          const sku = it.sku || it.product_name || 'Sem SKU'
          const existing = map.get(sku) || {
            id: it.product_id || sku,
            name: it.products?.name || it.product_name || it.sku || 'Produto',
            sku,
            quantity: 0,
            revenue: 0,
            imageUrl: it.products?.image_url || 'https://http2.mlstatic.com/D_NQ_NP_2X_789396-MLB78028328731_072024-F.webp',
            stock: it.products?.stock ?? 0
          }
          existing.quantity += Number(it.quantity) || 1
          existing.revenue += Number(it.total_price || (it.unit_price * (it.quantity || 1))) || 0
          if (it.products?.name) existing.name = it.products.name
          if (it.products?.image_url) existing.imageUrl = it.products.image_url
          if (it.products?.stock !== undefined) existing.stock = it.products.stock
          map.set(sku, existing)
        })
      }
    })

    return Array.from(map.values()).sort((a, b) => b.quantity - a.quantity).slice(0, 3)
  }, [todayActiveOrders])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[100] flex justify-end">
      {/* Backdrop com blur suave */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      {/* Drawer no Canto Direito */}
      <div className="relative z-10 w-full max-w-md bg-[#f5f5f7] h-full shadow-2xl flex flex-col overflow-hidden border-l border-[#e6e6e6] animate-in slide-in-from-right duration-300">
        
        {/* Header do Drawer */}
        <div className="bg-white px-5 py-4 border-b border-[#e6e6e6] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#e74c3c] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-[#e74c3c]"></span>
            </span>
            <span className="text-[14px] font-black text-[#111] tracking-tight uppercase flex items-center gap-1.5">
              Monitor ao Vivo
            </span>
          </div>

           <div className="flex items-center gap-2">
             <button
               onClick={() => refetch()}
               className="p-2 rounded-lg bg-white border border-[#e2e2e2] hover:bg-[#f5f5f5] text-[#111] transition-all active:scale-95"
               title="Atualizar dados"
             >
               <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
             </button>
             <button
               onClick={onClose}
               className="p-2 rounded-lg bg-white border border-[#e2e2e2] hover:bg-[#f5f5f5] text-[#111] transition-all active:scale-95"
             >
               <X className="w-5 h-5" />
             </button>
           </div>
        </div>

        {/* Conteúdo com Scroll */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          
          {/* Card Destaque Verde Padrão do Sistema - Vendas de Hoje */}
          <div className="bg-[#1D5EFF] rounded-2xl p-5 shadow-sm border border-[#1547D4] text-white relative overflow-hidden">
            <div className="flex items-center justify-between text-[12px] font-bold text-[#333]">
              <span className="font-extrabold uppercase text-[11px] tracking-wider text-[#333]">Vendas de hoje</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/10 text-[#111] font-bold uppercase">
                {lastUpdateSeconds <= 3 ? 'Ao vivo' : `há ${lastUpdateSeconds}s`}
              </span>
            </div>

            <div className="mt-2 mb-2">
              <div className="text-[34px] font-black tracking-tight text-[#111] font-sans flex items-baseline gap-1">
                <span className="text-[20px] font-bold">R$</span>
                {todayRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <p className="text-[11px] font-semibold text-[#444] mt-0.5 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#e74c3c] inline-block animate-pulse" />
                {new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' })}, {new Date().toLocaleTimeString('pt-BR')}
              </p>
            </div>

            <Link
              href="/ao-vivo"
              onClick={onClose}
              className="mt-3 pt-3 border-t border-black/10 flex items-center justify-between text-[12px] font-bold text-[#111] hover:text-black group"
            >
              <span>Ir para o Painel ao vivo</span>
              <span className="group-hover:translate-x-1 transition-transform font-bold">›</span>
            </Link>
          </div>

          {/* Card Vendas Brutas (Acumulado) */}
          <div className="bg-white rounded-2xl border border-[#e6e6e6] p-4 shadow-2xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-extrabold uppercase text-[#777]">Vendas brutas (Acumulado)</span>
              <span className="text-[11px] font-bold text-[#16a34a] bg-[#ecfdf5] px-2 py-0.5 rounded-full">{grossOrdersCount} vendas</span>
            </div>
            <div className="text-[24px] font-black text-[#111] font-sans flex items-baseline gap-1">
              <span className="text-[16px] font-bold">R$</span>
              {grossRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-[#888] mt-0.5">Total consolidado dos pedidos recebidos</p>
          </div>

          {/* Card Métricas-Chave */}
          <div className="bg-white rounded-2xl border border-[#e6e6e6] p-4 shadow-2xs">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#999] mb-3">
              Métricas-chave
            </h4>

            <div className="grid grid-cols-2 gap-2">
              <div className="p-3 rounded-xl bg-[#fafafa] border border-[#f0f0f0] text-center">
                <span className="text-[10px] font-semibold text-[#888] block">Visitas únicas</span>
                <span className="text-[18px] font-black text-[#111] mt-0.5 block">{visits}</span>
              </div>

              <div className="p-3 rounded-xl bg-[#fafafa] border border-[#f0f0f0] text-center">
                <span className="text-[10px] font-semibold text-[#888] block">Total de compradores</span>
                <span className="text-[18px] font-black text-[#111] mt-0.5 block">{uniqueBuyers}</span>
              </div>

              <div className="p-3 rounded-xl bg-[#fafafa] border border-[#f0f0f0] text-center">
                <span className="text-[10px] font-semibold text-[#888] block">Quantidade de vendas</span>
                <span className="text-[18px] font-black text-[#111] mt-0.5 block">{todayOrdersCount}</span>
              </div>

              <div className="p-3 rounded-xl bg-[#fafafa] border border-[#f0f0f0] text-center">
                <span className="text-[10px] font-semibold text-[#888] block">Conversão</span>
                <span className="text-[18px] font-black text-[#16a34a] mt-0.5 block">{estimatedConversion.toFixed(0)}%</span>
              </div>

              <div className="p-3 rounded-xl bg-[#fafafa] border border-[#f0f0f0] text-center">
                <span className="text-[10px] font-semibold text-[#888] block">Unidades vendidas</span>
                <span className="text-[18px] font-black text-[#111] mt-0.5 block">{todayUnits} <span className="text-[11px] font-normal text-[#888]">u.</span></span>
              </div>

              <div className="p-3 rounded-xl bg-[#fafafa] border border-[#f0f0f0] text-center">
                <span className="text-[10px] font-semibold text-[#888] block">Preço médio</span>
                <span className="text-[18px] font-black text-[#111] mt-0.5 block">R$ {Math.round(ticketMedio)}</span>
              </div>
            </div>
          </div>

          {/* Card Produtos Mais Vendidos */}
          <div className="bg-white rounded-2xl border border-[#e6e6e6] p-4 shadow-2xs">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#999] mb-3 flex items-center justify-between">
              <span>Produtos mais vendidos</span>
              <span className="text-[10px] text-[#5c8a00] font-bold">Hoje</span>
            </h4>

            {topProducts.length === 0 ? (
              <p className="text-[12px] text-[#999] py-4 text-center">Nenhum produto vendido hoje.</p>
            ) : (
              <div className="divide-y divide-[#f0f0f0]">
                {topProducts.map((p, idx) => (
                  <Link
                    key={p.id}
                    href={`/produtos/${p.id}`}
                    onClick={onClose}
                    className="py-2.5 flex items-center gap-3 hover:bg-[#fafafa] -mx-2 px-2 rounded-xl transition-colors group cursor-pointer"
                  >
                    <span className="text-[12px] font-bold text-[#888] w-4">{idx + 1}</span>
                    <div className="w-10 h-10 rounded-xl bg-[#fafafa] border border-[#eee] p-1 flex items-center justify-center shrink-0 overflow-hidden group-hover:border-[#1f2328] transition-colors">
                      {p.imageUrl && p.imageUrl !== '/placeholder.png' ? (
                        <img src={p.imageUrl} alt={p.name} className="w-full h-full object-contain" />
                      ) : (
                        <Package className="w-4 h-4 text-[#ccc]" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[12px] font-bold text-[#222] group-hover:text-[#1f2328] transition-colors truncate">{p.name}</p>
                      <p className="text-[10px] text-[#888]">R$ {Math.round(p.revenue / (p.quantity || 1))} | {p.quantity} u. | Estoque: {p.stock}</p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[#ccc] group-hover:text-[#1f2328] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Últimos Pedidos / Detalhes do Envio */}
          <div className="bg-white rounded-2xl border border-[#e6e6e6] p-4 shadow-2xs">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#999] mb-3 flex items-center justify-between">
              <span>Últimos Envios & Pedidos</span>
              <Truck className="w-3.5 h-3.5 text-[#5c8a00]" />
            </h4>

            <div className="space-y-2.5">
              {(allOrders as any[]).slice(0, 4).map((o: any) => (
                <Link
                  key={o.id}
                  href={`/pedidos/${o.id || o.order_number}`}
                  onClick={onClose}
                  className="block p-2.5 rounded-xl bg-[#fafafa] hover:bg-[#f5f5f5] border border-[#eee] hover:border-[#e5e7eb] text-[11px] transition-all group cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#111] group-hover:text-[#1f2328] transition-colors">{o.order_number}</span>
                    <span className="font-extrabold text-[#16a34a]">R$ {Number(o.total_amount || 0).toFixed(2)}</span>
                  </div>
                  <p className="text-[#666] truncate mt-0.5">{o.customer_name || 'Cliente'} • {o.shipping_city || 'Destino'}/{o.shipping_state || 'BR'}</p>
                  <div className="mt-1.5 pt-1.5 border-t border-[#eee] flex items-center justify-between text-[10px] text-[#888]">
                    <span>{o.shipping_method || 'Mercado Envios'}</span>
                    <span className={`font-bold text-[10px] ${o.status === 'CANCELADO' ? 'text-[#dc2626] bg-[#fee2e2] px-2 py-0.5 rounded-full' : 'text-[#5c8a00]'}`}>
                      {o.status === 'CANCELADO' ? 'CANCELADO' : o.tracking_code ? `Rastreio: ${o.tracking_code}` : o.status}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Recomendações */}
          <div className="bg-[#EFF6FF] rounded-2xl border border-[#BFDBFE] p-4 text-[12px]">
            <h4 className="font-bold text-[#1E40AF] mb-1 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#65a30d]" />
              Recomendações
            </h4>
            <p className="text-[#333] text-[11px] leading-relaxed">
              Mantenha os pedidos despachados até o horário limite da transportadora para manter sua reputação alta nos marketplaces.
            </p>
          </div>

        </div>

        {/* Footer do Drawer com Botão Ver Mais */}
        <div className="p-4 bg-white border-t border-[#eee] shrink-0">
          <Link
            href="/ao-vivo"
            onClick={onClose}
            className="w-full h-[38px] bg-[#0071e3] hover:bg-[#0062c4] active:bg-[#004f9e] text-white text-[13px] font-semibold rounded-lg flex items-center justify-center gap-2 shadow-none transition-all text-center"
          >
            <span>Ver Painel Completo ao Vivo</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

      </div>
    </div>
  )
}
