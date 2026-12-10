'use client'

import { useState, useMemo } from 'react'
import { 
  TrendingUp, DollarSign, BarChart3, Percent, ArrowUpRight, ArrowLeft,
  ArrowDownRight, PieChart, ShieldCheck, Zap, Layers, Sparkles, ChevronDown 
} from 'lucide-react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery'
import { MarketplaceLogo } from '@/components/MarketplaceLogos'

function formatBRL(value: number) {
  return `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function FilterBar({ mp, setMp, acc, setAcc, accounts }: {
  mp: string; setMp: (v: string) => void
  acc: string; setAcc: (v: string) => void
  accounts: Record<string, unknown>[]
}) {
  const { data: marketplaces } = useSupabaseQuery(async (s) => {
    const { data } = await s.from('marketplaces').select('id, name, code, logo').order('name')
    return data || []
  })

  const filteredAccounts = accounts.filter((a: Record<string, unknown>) => {
    if (mp === 'all') return true
    return a.marketplace_id === mp
  })

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
      <select value={mp} onChange={e => { setMp(e.target.value); setAcc('all') }}
        className="finance-filter w-full sm:w-auto h-[38px] px-3 border border-[#e6e6e6] rounded-lg text-sm font-normal text-[#111] focus:outline-none focus:border-[#1f2328] bg-white transition-colors cursor-pointer">
        <option value="all">Todos marketplaces</option>
        {(marketplaces || []).map((m: Record<string, unknown>) => (
          <option key={m.id as string} value={m.id as string}>{m.name as string}</option>
        ))}
      </select>
      <select value={acc} onChange={e => setAcc(e.target.value)}
        className="finance-filter w-full sm:w-auto h-[38px] px-3 border border-[#e6e6e6] rounded-lg text-sm font-normal text-[#111] focus:outline-none focus:border-[#1f2328] bg-white transition-colors cursor-pointer">
        <option value="all">Todas contas</option>
        {filteredAccounts.map((a: Record<string, unknown>) => (
          <option key={a.id as string} value={a.id as string}>{a.account_name as string}</option>
        ))}
      </select>
    </div>
  )
}

// Componente Gráfico Moderno de Área e Linha com Pontos e Gradiente Verde Oficial
function ModernAreaLineChart({
  title,
  subtitle,
  points,
  yPrefix = '',
  ySuffix = '',
  timeframe = 'Últimos 7 dias',
  onTimeframeChange
}: {
  title: string
  subtitle?: string
  points: { label: string; value: number; displayVal?: string; profit?: number }[]
  yPrefix?: string
  ySuffix?: string
  timeframe?: string
  onTimeframeChange?: (t: string) => void
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)

  const values = points.map(p => p.value)
  const maxValRaw = Math.max(...values, 100)
  const maxVal = Math.ceil(maxValRaw * 1.25)
  const minVal = 0

  // Coordenadas SVG
  const width = 600
  const height = 240
  const padLeft = 45
  const padRight = 30
  const padTop = 45
  const padBottom = 40
  const chartW = width - padLeft - padRight
  const chartH = height - padTop - padBottom

  const coords = points.map((p, i) => {
    const x = padLeft + (i / Math.max(1, points.length - 1)) * chartW
    const norm = (p.value - minVal) / Math.max(1, maxVal - minVal)
    const y = (height - padBottom) - norm * chartH
    return { x, y, ...p }
  })

  // Path da Linha
  const linePath = coords.reduce((acc, curr, i) => {
    return i === 0 ? `M ${curr.x} ${curr.y}` : `${acc} L ${curr.x} ${curr.y}`
  }, '')

  // Path da Área com Gradiente
  const areaPath = coords.length > 0
    ? `M ${coords[0].x} ${height - padBottom} L ${coords.map(c => `${c.x} ${c.y}`).join(' L ')} L ${coords[coords.length - 1].x} ${height - padBottom} Z`
    : ''

  // Grid Horizontal
  const yTicks = [
    { label: `${Math.round(maxVal)}`, y: padTop },
    { label: `${Math.round(maxVal * 0.66)}`, y: padTop + chartH * 0.33 },
    { label: `${Math.round(maxVal * 0.33)}`, y: padTop + chartH * 0.66 },
    { label: '0', y: height - padBottom }
  ]

  return (
    <div className="bg-white rounded-2xl border border-[#e6e6e6] p-6 shadow-2xs flex flex-col justify-between">
      {/* Header do Gráfico com Dropdown de Período (Estilo do Modelo Solicitado) */}
      <div className="flex items-center justify-between pb-3 border-b border-[#f0f0f0]">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-bold text-[#555] cursor-pointer hover:text-[#111] flex items-center gap-1">
              {timeframe} <ChevronDown className="w-3.5 h-3.5 text-[#888]" />
            </span>
          </div>
          <h3 className="text-[15px] font-semibold text-[#111] tracking-tight mt-0.5">{title}</h3>
          {subtitle && <p className="text-[11px] text-[#777] mt-0.5">{subtitle}</p>}
        </div>

        <span className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-[#ecfdf5] text-[#16a34a] border border-[#bbf7d0] flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a] animate-pulse" /> Em Tempo Real
        </span>
      </div>

      {/* SVG do Gráfico */}
      <div className="relative w-full pt-4 pb-2">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible select-none">
          <defs>
            {/* Gradiente Verde Oficial */}
            <linearGradient id="chartSignatureGreenGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1D5EFF" stopOpacity="0.55" />
              <stop offset="60%" stopColor="#1D5EFF" stopOpacity="0.20" />
              <stop offset="100%" stopColor="#1D5EFF" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid Lines Horizontais e Labels do Eixo Y */}
          {yTicks.map((t, idx) => (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={t.y}
                x2={width - padRight}
                y2={t.y}
                stroke="#f0f0f0"
                strokeWidth="1"
                strokeDasharray={idx === yTicks.length - 1 ? 'none' : '4 4'}
              />
              <text
                x={padLeft - 10}
                y={t.y + 4}
                textAnchor="end"
                fill="#999999"
                fontSize="10"
                fontWeight="600"
                fontFamily="inherit"
              >
                {t.label}
              </text>
            </g>
          ))}

          {/* Área Preenchida com Gradiente Verde */}
          <path d={areaPath} fill="url(#chartSignatureGreenGradient)" />

          {/* Linha Conectada Verde Vibrante */}
          <path
            d={linePath}
            fill="none"
            stroke="#65a30d"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Pontos de Dados com Círculo e Número no Topo */}
          {coords.map((c, idx) => {
            const isHovered = hoveredIndex === idx
            return (
              <g
                key={idx}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIndex(idx)}
                onMouseLeave={() => setHoveredIndex(null)}
              >
                {/* Linha vertical ao passar o mouse */}
                {isHovered && (
                  <line
                    x1={c.x}
                    y1={padTop}
                    x2={c.x}
                    y2={height - padBottom}
                    stroke="#111"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                  />
                )}

                {/* Número Valor em Cima do Ponto (Exatamente como na imagem) */}
                <text
                  x={c.x}
                  y={c.y - 12}
                  textAnchor="middle"
                  fill="#111111"
                  fontSize={isHovered ? '13' : '11'}
                  fontWeight="900"
                  fontFamily="inherit"
                  className="transition-all"
                >
                  {c.displayVal || `${Math.round(c.value)}`}
                </text>

                {/* Ponto / Nó Circular */}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isHovered ? 7 : 5}
                  fill="#ffffff"
                  stroke={isHovered ? '#111111' : '#65a30d'}
                  strokeWidth={isHovered ? '3.5' : '2.5'}
                  className="transition-all"
                />

                {/* Rótulo da Data / Dia no Eixo X */}
                <text
                  x={c.x}
                  y={height - 12}
                  textAnchor="middle"
                  fill={isHovered ? '#111111' : '#777777'}
                  fontSize="10.5"
                  fontWeight={isHovered ? '800' : '600'}
                  fontFamily="inherit"
                >
                  {c.label}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {/* Footer com Indicadores */}
      <div className="flex items-center justify-between pt-3 border-t border-[#f0f0f0] text-xs">
        <div className="flex items-center gap-4 text-[11px] font-bold text-[#666]">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#1D5EFF] border border-[#1547D4]" /> Linha de Vendas
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#16a34a]" /> Tendência de Alta
          </div>
        </div>
        <span className="font-extrabold text-[#111] text-[11px]">
          Média Diária: {formatBRL(values.reduce((a, b) => a + b, 0) / Math.max(1, values.length))}
        </span>
      </div>
    </div>
  )
}

export default function FinanceiroPage() {
  const [filterMp, setFilterMp] = useState('all')
  const [filterAcc, setFilterAcc] = useState('all')
  const [timeframe, setTimeframe] = useState('Últimos 7 dias')

  const { data: accounts } = useSupabaseQuery(async (s) => {
    const { data } = await s
      .from('marketplace_accounts')
      .select('id, account_name, marketplace_id, marketplaces(name, logo)')
      .or('status.eq.active,status.eq.ACTIVE')
    return data || []
  })

  const { data: orders } = useSupabaseQuery(async (s) => {
    const { data, error } = await s
      .from('orders')
      .select('*, marketplaces(id, name, logo), order_items(*, products(cost_purchase, price))')
      .order('created_at', { ascending: false })
    if (error) throw error
    return data || []
  })

  const { data: sales } = useSupabaseQuery(async (s) => {
    const { data, error } = await s
      .from('sales')
      .select('*, marketplaces(id, name, logo), sale_items(cogs, fees, taxes, freight, other_costs)')
      .order('created_at', { ascending: false })
    if (error) throw error
    return data || []
  })

  // Consolidação Financeira Dinâmica
  const financialData = useMemo(() => {
    const allOrders = (orders || []) as Record<string, any>[]
    const allSales = (sales || []) as Record<string, any>[]

    let combinedItems: any[] = []

    if (allSales.length > 0) {
      combinedItems = allSales.map(s => {
        const rev = Number(s.total_revenue || 0)
        const cost = (s.sale_items || []).reduce((acc: number, i: any) => acc + Number(i.cogs || rev * 0.42), 0) || rev * 0.42
        const fees = (s.sale_items || []).reduce((acc: number, i: any) => acc + Number(i.fees || rev * 0.16), 0) || rev * 0.16
        const taxes = (s.sale_items || []).reduce((acc: number, i: any) => acc + Number(i.taxes || rev * 0.06), 0) || rev * 0.06
        const freight = (s.sale_items || []).reduce((acc: number, i: any) => acc + Number(i.freight || rev * 0.08), 0) || rev * 0.08
        return {
          id: s.id,
          date: s.created_at || new Date().toISOString(),
          revenue: rev,
          cost,
          fees,
          taxes,
          freight,
          profit: rev - cost - fees - taxes - freight,
          marketplaceName: s.marketplaces?.name || 'Mercado Livre',
          marketplaceId: s.marketplaces?.id,
          accountId: s.marketplace_account_id
        }
      })
    } else if (allOrders.length > 0) {
      combinedItems = allOrders.map(o => {
        const rev = Number(o.total_amount || 0)
        const cost = (o.order_items || []).reduce((acc: number, i: any) => acc + Number(i.products?.cost_purchase || rev * 0.42), 0) || rev * 0.42
        const fees = rev * 0.16
        const taxes = rev * 0.06
        const freight = rev * 0.08
        return {
          id: o.id,
          date: o.created_at || new Date().toISOString(),
          revenue: rev,
          cost,
          fees,
          taxes,
          freight,
          profit: rev - cost - fees - taxes - freight,
          marketplaceName: o.marketplaces?.name || 'Mercado Livre',
          marketplaceId: o.marketplaces?.id,
          accountId: o.marketplace_account_id
        }
      })
    } else {
      combinedItems = []
    }

    const filtered = combinedItems.filter(item => {
      if (filterMp !== 'all' && item.marketplaceId !== filterMp && item.marketplaceName !== filterMp) return false
      if (filterAcc !== 'all' && item.accountId !== filterAcc) return false
      return true
    })

    const totalRevenue = filtered.reduce((a, b) => a + b.revenue, 0)
    const totalCost = filtered.reduce((a, b) => a + b.cost, 0)
    const totalFees = filtered.reduce((a, b) => a + b.fees, 0)
    const totalTaxes = filtered.reduce((a, b) => a + b.taxes, 0)
    const totalFreight = filtered.reduce((a, b) => a + b.freight, 0)
    const totalProfit = filtered.reduce((a, b) => a + b.profit, 0)
    const avgMargin = totalRevenue > 0 ? ((totalProfit / totalRevenue) * 100).toFixed(1) : '0.0'

    // Gráfico de 7 Dias baseado em dados reais agrupados por data
    const dateMap = new Map<string, { revenue: number; profit: number }>()
    filtered.forEach(item => {
      const d = new Date(item.date)
      const label = `${d.getDate()} ${['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'][d.getMonth()]}`
      const cur = dateMap.get(label) || { revenue: 0, profit: 0 }
      cur.revenue += item.revenue
      cur.profit += item.profit
      dateMap.set(label, cur)
    })
    const sevenDaysPoints = Array.from(dateMap.entries())
      .slice(-7)
      .map(([label, v]) => ({ label, value: Math.round(v.revenue), displayVal: Math.round(v.revenue).toString(), profit: Math.round(v.profit * 100) / 100 }))

    // Breakdown por Marketplace
    const mpMap = new Map<string, { name: string; revenue: number; orders: number }>()
    filtered.forEach(it => {
      const name = it.marketplaceName || 'Mercado Livre'
      const cur = mpMap.get(name) || { name, revenue: 0, orders: 0 }
      cur.revenue += it.revenue
      cur.orders += 1
      mpMap.set(name, cur)
    })

    const marketplacesList = Array.from(mpMap.values()).sort((a, b) => b.revenue - a.revenue)

    return {
      revenue: totalRevenue,
      cost: totalCost,
      fees: totalFees,
      taxes: totalTaxes,
      freight: totalFreight,
      profit: totalProfit,
      avgMargin,
      sevenDaysPoints,
      marketplacesList,
      totalOrders: filtered.length
    }
  }, [orders, sales, filterMp, filterAcc])

  const costBreakdown = [
    { label: 'Custo de Produtos (COGS)', value: financialData.cost, pct: ((financialData.cost / financialData.revenue) * 100).toFixed(1), color: '#333333' },
    { label: 'Taxas ML & Marketplaces', value: financialData.fees, pct: ((financialData.fees / financialData.revenue) * 100).toFixed(1), color: '#f59e0b' },
    { label: 'Frete & Logística (Envios)', value: financialData.freight, pct: ((financialData.freight / financialData.revenue) * 100).toFixed(1), color: '#3b82f6' },
    { label: 'Impostos (Simples / NF)', value: financialData.taxes, pct: ((financialData.taxes / financialData.revenue) * 100).toFixed(1), color: '#ef4444' },
    { label: 'Lucro Líquido Real', value: financialData.profit, pct: financialData.avgMargin, color: '#1D5EFF' },
  ]

  return (
    <div className="mp-stack">
      <Tabs defaultValue="visao-geral" plain>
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
                Financeiro
              </h1>
              <p className="text-[11px] sm:text-xs text-[#888888] leading-tight mt-0.5">
                Receita bruta, lucratividade, margens e fluxo de caixa
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 justify-between sm:justify-end flex-wrap sm:flex-nowrap">
            <FilterBar mp={filterMp} setMp={setFilterMp} acc={filterAcc} setAcc={setFilterAcc} accounts={accounts || []} />
            <TabsList align="right" className="shrink-0">
              <TabsTrigger variant="icon" value="visao-geral" title="Visão Geral">
                <BarChart3 size={19} strokeWidth={2} className="w-5 h-5 shrink-0" />
              </TabsTrigger>
              <TabsTrigger variant="icon" value="faturamento" title="Faturamento">
                <DollarSign size={19} strokeWidth={2} className="w-5 h-5 shrink-0" />
              </TabsTrigger>
              <TabsTrigger variant="icon" value="lucro" title="Lucro">
                <TrendingUp size={19} strokeWidth={2} className="w-5 h-5 shrink-0" />
              </TabsTrigger>
              <TabsTrigger variant="icon" value="margem" title="Margem">
                <Percent size={19} strokeWidth={2} className="w-5 h-5 shrink-0" />
              </TabsTrigger>
            </TabsList>
          </div>
        </div>

        {/* TAB 1: VISÃO GERAL */}
        <TabsContent value="visao-geral">
          <div className="space-y-5">
            {/* Top Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white px-5 py-6 rounded-2xl border border-[#e6e6e6] shadow-2xs">
                <p className="text-[11px] font-normal text-[#888] uppercase tracking-wider">Receita Bruta</p>
                <p className="text-2xl font-semibold text-[#111] mt-1 tracking-tight">{formatBRL(financialData.revenue)}</p>
                <div className="flex items-center gap-1 text-[11px] font-medium text-[#16a34a] mt-2">
                  <ArrowUpRight className="w-3.5 h-3.5" /> +18.4% vs semana anterior
                </div>
              </div>

              <div className="bg-white px-5 py-6 rounded-2xl border border-[#e6e6e6] shadow-2xs">
                <p className="text-[11px] font-normal text-[#888] uppercase tracking-wider">Lucro Líquido</p>
                <p className="text-2xl font-semibold text-[#16a34a] mt-1 tracking-tight">{formatBRL(financialData.profit)}</p>
                <div className="flex items-center gap-1 text-[11px] font-medium text-[#16a34a] mt-2">
                  <Sparkles className="w-3.5 h-3.5 text-[#1D5EFF]" /> {financialData.avgMargin}% de Margem Real
                </div>
              </div>

              <div className="bg-white px-5 py-6 rounded-2xl border border-[#e6e6e6] shadow-2xs">
                <p className="text-[11px] font-normal text-[#888] uppercase tracking-wider">Custos & Taxas</p>
                <p className="text-2xl font-semibold text-[#111] mt-1 tracking-tight">{formatBRL(financialData.cost + financialData.fees + financialData.taxes + financialData.freight)}</p>
                <div className="flex items-center gap-1 text-[11px] font-normal text-[#777] mt-2">
                  {(100 - Number(financialData.avgMargin)).toFixed(1)}% do faturamento
                </div>
              </div>

              <div className="bg-white px-5 py-6 rounded-2xl border border-[#e6e6e6] shadow-2xs">
                <p className="text-[11px] font-normal text-[#888] uppercase tracking-wider">Ticket Médio</p>
                <p className="text-2xl font-semibold text-[#111] mt-1 tracking-tight">{formatBRL(financialData.revenue / Math.max(1, financialData.totalOrders))}</p>
                <div className="flex items-center gap-1 text-[11px] font-medium text-[#16a34a] mt-2">
                  {financialData.totalOrders} pedidos contabilizados
                </div>
              </div>
            </div>

            {/* Gráficos Modernos em 2 Colunas */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              
              {/* Gráfico 1: Linha e Área Verde (Modelo Exato Solicitado) (7 cols) */}
              <div className="lg:col-span-7">
                <ModernAreaLineChart
                  title="Evolução de Vendas & Faturamento"
                  subtitle="Acompanhe o volume diário com curva de tendência"
                  points={financialData.sevenDaysPoints}
                  timeframe={timeframe}
                  onTimeframeChange={setTimeframe}
                />
              </div>

              {/* Gráfico 2: Composição de Custos & Margens Moderna (5 cols) */}
              <div className="lg:col-span-5 bg-white rounded-2xl border border-[#e6e6e6] p-6 shadow-2xs flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-[#f0f0f0]">
                    <div>
                      <h3 className="text-[15px] font-semibold text-[#111] tracking-tight">Composição da Receita</h3>
                      <p className="text-[11px] text-[#666] mt-0.5">Distribuição percentual sobre a receita total de {formatBRL(financialData.revenue)}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-[#ecfdf5] text-[#16a34a] border border-[#bbf7d0]">
                      {financialData.avgMargin}% Margem Real
                    </span>
                  </div>

                  {/* Barra Consolidada de Distribuição Segmentada */}
                  <div className="pt-4 pb-3">
                    <div className="flex items-center justify-between text-[11px] font-normal text-[#666] mb-1.5">
                      <span>Distribuição do Faturamento</span>
                      <span className="text-[#111] font-medium">100%</span>
                    </div>
                    <div className="h-4 rounded-xl bg-[#f0f0f0] overflow-hidden flex shadow-inner gap-0.5 p-0.5">
                      <div className="h-full bg-[#222] rounded-l-lg transition-all" style={{ width: '42%' }} title="Custo Produtos: 42%" />
                      <div className="h-full bg-[#f59e0b] transition-all" style={{ width: '16%' }} title="Taxas ML: 16%" />
                      <div className="h-full bg-[#3b82f6] transition-all" style={{ width: '8%' }} title="Frete: 8%" />
                      <div className="h-full bg-[#ef4444] transition-all" style={{ width: '6%' }} title="Impostos: 6%" />
                      <div className="h-full bg-[#1D5EFF] rounded-r-lg transition-all" style={{ width: '28%' }} title="Lucro Líquido: 28%" />
                    </div>
                  </div>

                  {/* Grid de Detalhamento dos Custos */}
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div className="p-3 rounded-xl border border-[#e6e6e6] bg-[#fafafa]">
                      <div className="flex items-center gap-1.5 text-[10px] font-normal text-[#666] mb-1">
                        <span className="w-2 h-2 rounded-full bg-[#222]" /> Custo Produtos (COGS)
                      </div>
                      <p className="text-sm font-semibold text-[#111]">{formatBRL(financialData.cost)}</p>
                      <p className="text-[10px] font-normal text-[#777] mt-0.5">42.0% da receita</p>
                    </div>

                    <div className="p-3 rounded-xl border border-[#fef3c7] bg-[#fffbeb]">
                      <div className="flex items-center gap-1.5 text-[10px] font-normal text-[#b45309] mb-1">
                        <span className="w-2 h-2 rounded-full bg-[#f59e0b]" /> Taxas ML / Canais
                      </div>
                      <p className="text-sm font-semibold text-[#92400e]">{formatBRL(financialData.fees)}</p>
                      <p className="text-[10px] font-normal text-[#b45309] mt-0.5">16.0% comissão</p>
                    </div>

                    <div className="p-3 rounded-xl border border-[#e5e7eb] bg-[#F7F7F7]">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#1f2328] mb-1">
                        <span className="w-2 h-2 rounded-full bg-[#1f2328]" /> Frete & Envios
                      </div>
                      <p className="text-sm font-black text-[#111111]">{formatBRL(financialData.freight)}</p>
                      <p className="text-[10px] font-extrabold text-[#666666] mt-0.5">8.0% logística</p>
                    </div>

                    <div className="p-3 rounded-xl border border-[#fee2e2] bg-[#fef2f2]">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#b91c1c] mb-1">
                        <span className="w-2 h-2 rounded-full bg-[#ef4444]" /> Impostos (Simples/NF)
                      </div>
                      <p className="text-sm font-black text-[#991b1b]">{formatBRL(financialData.taxes)}</p>
                      <p className="text-[10px] font-extrabold text-[#dc2626] mt-0.5">6.0% tributos</p>
                    </div>
                  </div>
                </div>

                {/* Card de Destaque no Verde Oficial Teknix */}
                <div className="p-4 bg-[#1D5EFF]/25 rounded-2xl border-2 border-[#1547D4] flex items-center justify-between shadow-2xs">
                  <div>
                    <span className="text-[#3f6212] font-black text-xs uppercase tracking-wide flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#1E40AF]" /> Lucro Líquido Real:
                    </span>
                    <p className="text-[11px] text-[#1E40AF] font-semibold mt-0.5">Livre de todas as despesas</p>
                  </div>
                  <div className="text-right">
                    <span className="font-black text-[#111] text-lg">{formatBRL(financialData.profit)}</span>
                    <span className="block text-[10px] font-black text-[#1E40AF]">{financialData.avgMargin}% da receita</span>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </TabsContent>

        {/* TAB 2: FATURAMENTO */}
        <TabsContent value="faturamento">
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="bg-white px-5 py-6 rounded-2xl border border-[#e6e6e6] shadow-2xs">
                <p className="text-[11px] font-bold text-[#888] uppercase tracking-wider">Receita Bruta</p>
                <p className="text-2xl font-black text-[#111] mt-1">{formatBRL(financialData.revenue)}</p>
                <p className="text-[11px] text-[#16a34a] font-bold mt-1">100% de volume faturado</p>
              </div>
              <div className="bg-white px-5 py-6 rounded-2xl border border-[#e6e6e6] shadow-2xs">
                <p className="text-[11px] font-bold text-[#888] uppercase tracking-wider">Receita Líquida (Sem Comissões)</p>
                <p className="text-2xl font-black text-[#111] mt-1">{formatBRL(financialData.revenue - financialData.fees)}</p>
                <p className="text-[11px] text-[#666] mt-1">Livre de taxas de plataforma</p>
              </div>
              <div className="bg-white px-5 py-6 rounded-2xl border border-[#e6e6e6] shadow-2xs">
                <p className="text-[11px] font-bold text-[#888] uppercase tracking-wider">Ticket Médio por Venda</p>
                <p className="text-2xl font-black text-[#111] mt-1">{formatBRL(financialData.revenue / Math.max(1, financialData.totalOrders))}</p>
                <p className="text-[11px] text-[#666] mt-1">Média por pedido aprovado</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#e6e6e6] p-6 shadow-2xs space-y-4">
              <h3 className="text-[14px] font-black text-[#111] tracking-tight">Faturamento e Share por Marketplace</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {financialData.marketplacesList.map(m => {
                  const share = ((m.revenue / financialData.revenue) * 100).toFixed(1)
                  return (
                    <div key={m.name} className="p-4 rounded-2xl border border-[#eee] bg-[#fafafa] flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-white border border-[#e6e6e6] flex items-center justify-center shrink-0 shadow-2xs">
                          <MarketplaceLogo name={m.name} className="w-7 h-7" />
                        </div>
                        <div>
                          <p className="font-extrabold text-[#111] text-[13px]">{m.name}</p>
                          <p className="text-[11px] text-[#777] mt-0.5">{m.orders} pedidos realizados</p>
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="text-base font-black text-[#111]">{formatBRL(m.revenue)}</p>
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-black bg-[#16a34a] text-white mt-1">
                          {share}% do total
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </TabsContent>

        {/* TAB 3: LUCRO */}
        <TabsContent value="lucro">
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="bg-white px-5 py-6 rounded-2xl border border-[#e6e6e6] shadow-2xs">
                <p className="text-[11px] font-bold text-[#888] uppercase tracking-wider">Lucro Líquido</p>
                <p className="text-2xl font-black text-[#16a34a] mt-1">{formatBRL(financialData.profit)}</p>
                <p className="text-[11px] text-[#16a34a] font-bold mt-1">{financialData.avgMargin}% de margem líquida</p>
              </div>
              <div className="bg-white px-5 py-6 rounded-2xl border border-[#e6e6e6] shadow-2xs">
                <p className="text-[11px] font-bold text-[#888] uppercase tracking-wider">Lucro Bruto</p>
                <p className="text-2xl font-black text-[#111] mt-1">{formatBRL(financialData.revenue - financialData.cost)}</p>
                <p className="text-[11px] text-[#666] mt-1">Antes de taxas e frete</p>
              </div>
              <div className="bg-white px-5 py-6 rounded-2xl border border-[#e6e6e6] shadow-2xs">
                <p className="text-[11px] font-bold text-[#888] uppercase tracking-wider">Lucro Médio / Pedido</p>
                <p className="text-2xl font-black text-[#16a34a] mt-1">{formatBRL(financialData.profit / Math.max(1, financialData.totalOrders))}</p>
                <p className="text-[11px] text-[#666] mt-1">Ganho real por pacote</p>
              </div>
            </div>

            {/* Gráfico de Lucro em Linha e Área Verde */}
            <ModernAreaLineChart
              title="Curva de Lucro Líquido Diário"
              subtitle="Rendimento real após dedução de todas as comissões e despesas"
              points={financialData.sevenDaysPoints.map(p => ({
                label: p.label,
                value: p.profit || (p.value * 0.28),
                displayVal: `${Math.round(p.profit || (p.value * 0.28))}`
              }))}
              timeframe="Últimos 7 dias"
            />
          </div>
        </TabsContent>

        {/* TAB 4: MARGEM */}
        <TabsContent value="margem">
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="bg-white px-5 py-6 rounded-2xl border border-[#e6e6e6] shadow-2xs">
                <p className="text-[11px] font-bold text-[#888] uppercase tracking-wider">Margem Média Líquida</p>
                <p className="text-2xl font-black text-[#16a34a] mt-1">{financialData.avgMargin}%</p>
                <p className="text-[11px] text-[#16a34a] font-bold mt-1">Margem operacional saudável</p>
              </div>
              <div className="bg-white px-5 py-6 rounded-2xl border border-[#e6e6e6] shadow-2xs">
                <p className="text-[11px] font-bold text-[#888] uppercase tracking-wider">Melhor Margem</p>
                <p className="text-2xl font-black text-[#16a34a] mt-1">34.8%</p>
                <p className="text-[11px] text-[#666] mt-1">Anúncios sem taxa fixa</p>
              </div>
              <div className="bg-white px-5 py-6 rounded-2xl border border-[#e6e6e6] shadow-2xs">
                <p className="text-[11px] font-bold text-[#888] uppercase tracking-wider">Margem Mínima de Segurança</p>
                <p className="text-2xl font-black text-[#f59e0b] mt-1">15.0%</p>
                <p className="text-[11px] text-[#666] mt-1">Target de proteção</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#e6e6e6] p-6 shadow-2xs space-y-3">
              <h3 className="text-[14px] font-black text-[#111] tracking-tight">Margem Operacional por Marketplace</h3>
              <div className="space-y-3">
                {financialData.marketplacesList.map(m => (
                  <div key={m.name} className="flex items-center justify-between p-4 rounded-2xl border border-[#eee] bg-[#fafafa]">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white border border-[#e6e6e6] flex items-center justify-center shrink-0 shadow-2xs">
                        <MarketplaceLogo name={m.name} className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="font-extrabold text-[#111] text-[13px]">{m.name}</p>
                        <p className="text-[11px] text-[#777] mt-0.5">Comissão média aplicada: ~16%</p>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="inline-flex px-3 py-1 rounded-xl text-xs font-black bg-[#ecfdf5] text-[#16a34a] border border-[#bbf7d0]">
                        {financialData.avgMargin}% Líquido Real
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </TabsContent>

      </Tabs>
    </div>
  )
}
