import { NextResponse } from 'next/server'
import { requireStaff } from '@/lib/require-staff'
import { getServiceSupabase } from '@/lib/fiscal/fiscalPipeline'
import { parseDeliveryAddressString } from '@/lib/fiscal/fiscalRecipient'

export const dynamic = 'force-dynamic'

export async function GET() {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const supabase = getServiceSupabase()

  const [{ data: storeOrders }, { data: marketplaceOrders }, { data: invoices }] = await Promise.all([
    supabase
      .from('store_orders')
      .select('id, order_number, status, payment_status, customer_name, customer_email, customer_document, delivery_address, total, created_at')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('marketplace_orders')
      .select('id, marketplace_id, external_order_id, status, total_amount, order_date, raw_data, created_at')
      .order('order_date', { ascending: false, nullsFirst: false })
      .limit(100),
    supabase
      .from('fiscal_invoices')
      .select('id, numero, serie, channel, order_id, recipient_name, total_invoice, status, distribution_status, environment, source_system, danfe_url, xml_authorized, created_at')
      .order('created_at', { ascending: false })
      .limit(100),
  ])

  const invoiceByOrderKey = new Map<string, Record<string, unknown>>()
  for (const inv of invoices || []) {
    if (inv.order_id && inv.status !== 'cancelled') {
      invoiceByOrderKey.set(`${inv.channel}:${inv.order_id}`, inv)
      invoiceByOrderKey.set(String(inv.order_id), inv)
    }
  }

  // 1. Pedidos reais da loja própria (store_orders) ainda pendentes ou já faturados
  const queueItems: Array<{
    id: string
    orderId: string
    channel: string
    channelLabel: string
    customerName: string
    customerDoc: string
    customerUf: string
    total: number
    fiscalStatus: 'pending' | 'authorized' | 'processing' | 'rejected' | 'blocked'
    invoiceId: string | null
    invoiceNumber: number | null
    environment: string | null
    distributionStatus: string
    danfeUrl: string | null
    createdAt: string
  }> = []

  const seenOrders = new Set<string>()

  for (const ord of storeOrders || []) {
    const ordKey = String(ord.order_number || ord.id)
    seenOrders.add(ordKey)
    const linked = invoiceByOrderKey.get(`site:${ordKey}`) || invoiceByOrderKey.get(ordKey)
    const parsedAddr = parseDeliveryAddressString(ord.delivery_address)

    queueItems.push({
      id: String(ord.id),
      orderId: ordKey,
      channel: 'site',
      channelLabel: 'Site Tambli',
      customerName: String(ord.customer_name || 'Cliente Site'),
      customerDoc: String(ord.customer_document || ''),
      customerUf: parsedAddr.uf || 'SP',
      total: Number(ord.total || 0),
      fiscalStatus: linked
        ? (String(linked.status) as 'authorized' | 'processing' | 'rejected' | 'blocked')
        : 'pending',
      invoiceId: linked ? String(linked.id) : null,
      invoiceNumber: linked ? Number(linked.numero) : null,
      environment: linked ? String(linked.environment) : null,
      distributionStatus: linked ? String(linked.distribution_status || 'pending') : 'Aguardando NF-e',
      danfeUrl: linked && linked.xml_authorized ? `/api/fiscal/sefaz/danfe/${linked.id}` : null,
      createdAt: String(ord.created_at),
    })
  }

  // 1b. Pedidos sincronizados de marketplaces (Mercado Livre, Shopee, etc.)
  for (const mOrd of marketplaceOrders || []) {
    const ordKey = String(mOrd.external_order_id || mOrd.id)
    if (seenOrders.has(ordKey)) continue
    const raw = (mOrd.raw_data && typeof mOrd.raw_data === 'object' ? mOrd.raw_data : {}) as Record<string, unknown>
    const buyer = (raw.buyer && typeof raw.buyer === 'object' ? raw.buyer : {}) as Record<string, unknown>
    const billing = (buyer.billing_info && typeof buyer.billing_info === 'object' ? buyer.billing_info : {}) as Record<string, unknown>
    const fullName = [buyer.first_name, buyer.last_name].filter(Boolean).join(' ').trim() || String(buyer.nickname || 'Cliente Mercado Livre')
    const ch = String(mOrd.marketplace_id || 'mercadolivre').toLowerCase()
    const linked = invoiceByOrderKey.get(`${ch}:${ordKey}`) || invoiceByOrderKey.get(ordKey)
    seenOrders.add(ordKey)

    queueItems.push({
      id: String(mOrd.id),
      orderId: ordKey,
      channel: ch,
      channelLabel: ch === 'mercadolivre' ? 'Mercado Livre' : ch,
      customerName: fullName,
      customerDoc: String(billing.doc_number || ''),
      customerUf: 'SP',
      total: Number(mOrd.total_amount || 0),
      fiscalStatus: linked
        ? (String(linked.status) as 'authorized' | 'processing' | 'rejected' | 'blocked')
        : 'pending',
      invoiceId: linked ? String(linked.id) : null,
      invoiceNumber: linked ? Number(linked.numero) : null,
      environment: linked ? String(linked.environment) : null,
      distributionStatus: linked ? String(linked.distribution_status || 'pending') : 'Aguardando NF-e',
      danfeUrl: linked && linked.xml_authorized ? `/api/fiscal/sefaz/danfe/${linked.id}` : null,
      createdAt: String(mOrd.order_date || mOrd.created_at),
    })
  }

  // 2. Inclui também os pedidos já vinculados em fiscal_invoices (ex.: Mercado Livre reconciliados do Bling e testes E2E)
  for (const inv of invoices || []) {
    if (!inv.order_id || seenOrders.has(String(inv.order_id))) continue
    seenOrders.add(String(inv.order_id))
    const chMap: Record<string, string> = {
      site: 'Site Tambli',
      mercadolivre: 'Mercado Livre',
      shopee: 'Shopee',
      magalu: 'Magalu',
      shein: 'Shein',
      presencial: 'Venda Presencial',
      bling_import: 'Bling',
    }
    queueItems.push({
      id: String(inv.id),
      orderId: String(inv.order_id),
      channel: String(inv.channel),
      channelLabel: chMap[String(inv.channel)] || String(inv.channel),
      customerName: String(inv.recipient_name),
      customerDoc: '',
      customerUf: 'SP',
      total: Number(inv.total_invoice || 0),
      fiscalStatus: (inv.status === 'authorized' || inv.status === 'processing' || inv.status === 'rejected' || inv.status === 'blocked')
        ? inv.status
        : 'pending',
      invoiceId: String(inv.id),
      invoiceNumber: Number(inv.numero),
      environment: String(inv.environment),
      distributionStatus: inv.source_system === 'bling_import'
        ? 'Faturado via Bling (travado anti-duplicidade)'
        : String(inv.distribution_status || 'not_applicable'),
      danfeUrl: inv.xml_authorized ? `/api/fiscal/sefaz/danfe/${inv.id}` : null,
      createdAt: String(inv.created_at),
    })
  }

  return NextResponse.json({
    ok: true,
    pendingCount: queueItems.filter((q) => q.fiscalStatus === 'pending').length,
    orders: queueItems,
  })
}
