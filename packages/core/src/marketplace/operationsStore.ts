/**
 * ============================================================================
 * TAMBLI — STORE OPERACIONAL DO MARKETPLACE (NF-e, PERGUNTAS, SUPORTE, VISITAS)
 * ============================================================================
 * Persistência primária nas tabelas dedicadas do Supabase:
 *   - public.marketplace_order_nfe
 *   - public.marketplace_questions
 *   - public.marketplace_support_tickets
 *   - public.marketplace_offer_views
 *
 * Fallback resiliente automático:
 *   1. public.marketplace_store_state (quando a migration operacional ainda não
 *      foi aplicada no banco remoto)
 *   2. localStorage (quando offline ou sem acesso ao Supabase)
 */

import { supabase } from '../../../database/src/index'

// ============================================================================
// TIPOS — NF-e
// ============================================================================

export type OrderNfeStatus = 'pending' | 'issued' | 'cancelled'
export type FiscalDocumentType = 'nfe' | 'dce'

export interface MarketplaceOrderNfe {
  orderId: string
  sellerId: string
  nfeKey?: string | null
  nfeNumber?: string | null
  nfeSeries?: string | null
  nfeXmlUrl?: string | null
  nfeDanfeUrl?: string | null
  documentType: FiscalDocumentType
  status: OrderNfeStatus
  issuedAt?: string | null
  updatedAt: string
}

export interface UpsertOrderNfeInput {
  orderId: string
  sellerId: string
  nfeKey?: string | null
  nfeNumber?: string | null
  nfeSeries?: string | null
  nfeXmlUrl?: string | null
  nfeDanfeUrl?: string | null
  documentType?: FiscalDocumentType
  status?: OrderNfeStatus
  issuedAt?: string | null
}

// ============================================================================
// TIPOS — PERGUNTAS
// ============================================================================

export type MarketplaceQuestionStatus = 'pending' | 'answered' | 'hidden'

export interface MarketplaceQuestion {
  id: string
  sellerId: string
  productId: string
  productTitle: string
  buyerName: string
  question: string
  answer?: string | null
  status: MarketplaceQuestionStatus
  createdAt: string
  answeredAt?: string | null
  updatedAt: string
}

export interface CreateMarketplaceQuestionInput {
  id?: string
  sellerId: string
  productId: string
  productTitle: string
  buyerName: string
  question: string
  status?: MarketplaceQuestionStatus
}

// ============================================================================
// TIPOS — SUPORTE BIDIRECIONAL
// ============================================================================

export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed'
export type SupportTicketPriority = 'low' | 'normal' | 'high' | 'urgent'
export type SupportTicketAuthorRole = 'seller' | 'hub' | 'admin' | 'system'

export interface SupportTicketMessage {
  id: string
  authorRole: SupportTicketAuthorRole
  authorName: string
  message: string
  createdAt: string
}

export interface MarketplaceSupportTicket {
  id: string
  sellerId: string
  sellerName: string
  subject: string
  category: string
  priority: SupportTicketPriority | string
  status: SupportTicketStatus
  messages: SupportTicketMessage[]
  createdAt: string
  updatedAt: string
}

export interface CreateSupportTicketInput {
  id?: string
  sellerId: string
  sellerName: string
  subject: string
  category?: string
  priority?: SupportTicketPriority | string
  status?: SupportTicketStatus
  initialMessage?: string
  authorRole?: SupportTicketAuthorRole
  authorName?: string
}

// ============================================================================
// TIPOS — TELEMETRIA DE VISITAS
// ============================================================================

export interface MarketplaceOfferView {
  id: string
  sellerId: string
  productId: string
  sku: string
  channel: string
  viewedAt: string
}

export interface RecordOfferViewInput {
  id?: string
  sellerId: string
  productId: string
  sku?: string
  channel?: string
  viewedAt?: string
}

export interface OfferViewsProductSummary {
  productId: string
  sku: string
  views: number
  lastViewedAt: string
}

export interface OfferViewsDailyBucket {
  date: string
  views: number
}

export interface OfferViewsSummary {
  sellerId: string
  days: number
  totalViews: number
  byProduct: OfferViewsProductSummary[]
  byChannel: Record<string, number>
  byDay: OfferViewsDailyBucket[]
}

// ============================================================================
// CONSTANTES & HELPERS DE STORAGE / FALLBACK
// ============================================================================

const STORE_STATE_TABLE = 'marketplace_store_state'

const STATE_KEY_NFES = 'order_nfes'
const STATE_KEY_QUESTIONS = 'marketplace_questions'
const STATE_KEY_TICKETS = 'marketplace_support_tickets'
const STATE_KEY_VIEWS = 'marketplace_offer_views'

const LOCAL_KEY_PREFIX = 'tambli_mkp_ops_'

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function emitSyncEvent(key: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('tambli:mkp-sync', { detail: { key } }))
  }
}

function readLocal<T>(stateKey: string, fallback: T): T {
  try {
    if (typeof localStorage === 'undefined') return fallback
    const raw = localStorage.getItem(`${LOCAL_KEY_PREFIX}${stateKey}`)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    if (Array.isArray(fallback)) {
      return Array.isArray(parsed) ? (parsed as T) : fallback
    }
    return parsed ? (parsed as T) : fallback
  } catch {
    return fallback
  }
}

function writeLocal<T>(stateKey: string, value: T): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`${LOCAL_KEY_PREFIX}${stateKey}`, JSON.stringify(value))
    }
  } catch {
    // Ignora erro de quota ou ambiente sem localStorage
  }
}

async function readStoreStateFallback<T>(stateKey: string, fallback: T): Promise<T> {
  try {
    const { data, error } = await supabase
      .from(STORE_STATE_TABLE)
      .select('payload')
      .eq('key', stateKey)
      .maybeSingle()

    if (!error && data && data.payload !== undefined && data.payload !== null) {
      writeLocal(stateKey, data.payload as T)
      return data.payload as T
    }
  } catch {
    // Fallback para localStorage
  }
  return readLocal<T>(stateKey, fallback)
}

async function writeStoreStateFallback<T>(stateKey: string, value: T): Promise<void> {
  writeLocal(stateKey, value)
  try {
    await supabase
      .from(STORE_STATE_TABLE)
      .upsert({ key: stateKey, payload: value, updated_at: new Date().toISOString() }, { onConflict: 'key' })
    emitSyncEvent(stateKey)
  } catch {
    // Fallback silencioso quando offline
  }
}

// ============================================================================
// MAPPERS DB ↔ DOMAIN
// ============================================================================

interface OrderNfeRow {
  order_id: string
  seller_id: string
  nfe_key: string | null
  nfe_number: string | null
  nfe_series: string | null
  nfe_xml_url: string | null
  nfe_danfe_url: string | null
  document_type?: FiscalDocumentType | null
  status: OrderNfeStatus
  issued_at: string | null
  updated_at: string
}

function mapNfeRow(row: OrderNfeRow): MarketplaceOrderNfe {
  return {
    orderId: row.order_id,
    sellerId: row.seller_id,
    nfeKey: row.nfe_key,
    nfeNumber: row.nfe_number,
    nfeSeries: row.nfe_series,
    nfeXmlUrl: row.nfe_xml_url,
    nfeDanfeUrl: row.nfe_danfe_url,
    documentType: row.document_type === 'dce' ? 'dce' : 'nfe',
    status: row.status,
    issuedAt: row.issued_at,
    updatedAt: row.updated_at,
  }
}

interface QuestionRow {
  id: string
  seller_id: string
  product_id: string
  product_title: string
  buyer_name: string
  question: string
  answer: string | null
  status: MarketplaceQuestionStatus
  created_at: string
  answered_at: string | null
  updated_at: string
}

function mapQuestionRow(row: QuestionRow): MarketplaceQuestion {
  return {
    id: row.id,
    sellerId: row.seller_id,
    productId: row.product_id,
    productTitle: row.product_title,
    buyerName: row.buyer_name,
    question: row.question,
    answer: row.answer,
    status: row.status,
    createdAt: row.created_at,
    answeredAt: row.answered_at,
    updatedAt: row.updated_at,
  }
}

interface SupportTicketRow {
  id: string
  seller_id: string
  seller_name: string
  subject: string
  category: string
  priority: string
  status: SupportTicketStatus
  messages: SupportTicketMessage[] | null
  created_at: string
  updated_at: string
}

function mapTicketRow(row: SupportTicketRow): MarketplaceSupportTicket {
  return {
    id: row.id,
    sellerId: row.seller_id,
    sellerName: row.seller_name,
    subject: row.subject,
    category: row.category,
    priority: row.priority,
    status: row.status,
    messages: Array.isArray(row.messages) ? row.messages : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

interface OfferViewRow {
  id: string
  seller_id: string
  product_id: string
  sku: string
  channel: string
  viewed_at: string
}

function mapOfferViewRow(row: OfferViewRow): MarketplaceOfferView {
  return {
    id: row.id,
    sellerId: row.seller_id,
    productId: row.product_id,
    sku: row.sku,
    channel: row.channel,
    viewedAt: row.viewed_at,
  }
}

// ============================================================================
// 1. NF-e (public.marketplace_order_nfe + fallback store_state['order_nfes'])
// ============================================================================

export async function listOrderNfes(sellerId: string): Promise<MarketplaceOrderNfe[]> {
  try {
    const { data, error } = await supabase
      .from('marketplace_order_nfe')
      .select('*')
      .eq('seller_id', sellerId)
      .order('updated_at', { ascending: false })

    if (!error && Array.isArray(data)) {
      return (data as OrderNfeRow[]).map(mapNfeRow)
    }
  } catch {
    // Fallback abaixo
  }

  const all = await readStoreStateFallback<MarketplaceOrderNfe[]>(STATE_KEY_NFES, [])
  return all
    .filter((item) => item.sellerId === sellerId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function getOrderNfe(orderId: string): Promise<MarketplaceOrderNfe | null> {
  try {
    const { data, error } = await supabase
      .from('marketplace_order_nfe')
      .select('*')
      .eq('order_id', orderId)
      .maybeSingle()

    if (!error && data) {
      return mapNfeRow(data as OrderNfeRow)
    }
    if (!error && !data) {
      return null
    }
  } catch {
    // Fallback abaixo
  }

  const all = await readStoreStateFallback<MarketplaceOrderNfe[]>(STATE_KEY_NFES, [])
  return all.find((item) => item.orderId === orderId) || null
}

export async function upsertOrderNfe(input: UpsertOrderNfeInput): Promise<MarketplaceOrderNfe> {
  const now = new Date().toISOString()
  const status: OrderNfeStatus = input.status || (input.nfeKey ? 'issued' : 'pending')
  const issuedAt =
    input.issuedAt !== undefined ? input.issuedAt : status === 'issued' ? now : null

  const record: MarketplaceOrderNfe = {
    orderId: input.orderId,
    sellerId: input.sellerId,
    nfeKey: input.nfeKey ?? null,
    nfeNumber: input.nfeNumber ?? null,
    nfeSeries: input.nfeSeries ?? null,
    nfeXmlUrl: input.nfeXmlUrl ?? null,
    nfeDanfeUrl: input.nfeDanfeUrl ?? null,
    documentType: input.documentType || 'nfe',
    status,
    issuedAt,
    updatedAt: now,
  }

  try {
    const { data, error } = await supabase
      .from('marketplace_order_nfe')
      .upsert(
        {
          order_id: record.orderId,
          seller_id: record.sellerId,
          nfe_key: record.nfeKey,
          nfe_number: record.nfeNumber,
          nfe_series: record.nfeSeries,
          nfe_xml_url: record.nfeXmlUrl,
          nfe_danfe_url: record.nfeDanfeUrl,
          document_type: record.documentType,
          status: record.status,
          issued_at: record.issuedAt,
          updated_at: record.updatedAt,
        },
        { onConflict: 'order_id' }
      )
      .select('*')
      .single()

    if (!error && data) {
      emitSyncEvent(STATE_KEY_NFES)
      return mapNfeRow(data as OrderNfeRow)
    }
  } catch {
    // Fallback abaixo
  }

  const all = await readStoreStateFallback<MarketplaceOrderNfe[]>(STATE_KEY_NFES, [])
  const exists = all.some((item) => item.orderId === record.orderId)
  const next = exists
    ? all.map((item) => (item.orderId === record.orderId ? record : item))
    : [record, ...all]
  await writeStoreStateFallback(STATE_KEY_NFES, next)
  return record
}

// ============================================================================
// 2. PERGUNTAS (public.marketplace_questions)
// ============================================================================

export async function listMarketplaceQuestions(sellerId?: string): Promise<MarketplaceQuestion[]> {
  try {
    let query = supabase
      .from('marketplace_questions')
      .select('*')
      .order('created_at', { ascending: false })

    if (sellerId) {
      query = query.eq('seller_id', sellerId)
    }

    const { data, error } = await query
    if (!error && Array.isArray(data)) {
      return (data as QuestionRow[]).map(mapQuestionRow)
    }
  } catch {
    // Fallback abaixo
  }

  const all = await readStoreStateFallback<MarketplaceQuestion[]>(STATE_KEY_QUESTIONS, [])
  const filtered = sellerId ? all.filter((q) => q.sellerId === sellerId) : all
  return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function createMarketplaceQuestion(
  input: CreateMarketplaceQuestionInput
): Promise<MarketplaceQuestion> {
  const now = new Date().toISOString()
  const record: MarketplaceQuestion = {
    id: input.id || makeId('qst'),
    sellerId: input.sellerId,
    productId: input.productId,
    productTitle: input.productTitle.trim(),
    buyerName: input.buyerName.trim(),
    question: input.question.trim(),
    answer: null,
    status: input.status || 'pending',
    createdAt: now,
    answeredAt: null,
    updatedAt: now,
  }

  try {
    const { data, error } = await supabase
      .from('marketplace_questions')
      .insert({
        id: record.id,
        seller_id: record.sellerId,
        product_id: record.productId,
        product_title: record.productTitle,
        buyer_name: record.buyerName,
        question: record.question,
        answer: record.answer,
        status: record.status,
        created_at: record.createdAt,
        answered_at: record.answeredAt,
        updated_at: record.updatedAt,
      })
      .select('*')
      .single()

    if (!error && data) {
      emitSyncEvent(STATE_KEY_QUESTIONS)
      return mapQuestionRow(data as QuestionRow)
    }
  } catch {
    // Fallback abaixo
  }

  const all = await readStoreStateFallback<MarketplaceQuestion[]>(STATE_KEY_QUESTIONS, [])
  await writeStoreStateFallback(STATE_KEY_QUESTIONS, [record, ...all])
  return record
}

export async function answerMarketplaceQuestion(
  id: string,
  answer: string
): Promise<MarketplaceQuestion | null> {
  const now = new Date().toISOString()
  const trimmed = answer.trim()

  try {
    const { data, error } = await supabase
      .from('marketplace_questions')
      .update({
        answer: trimmed,
        status: 'answered' as MarketplaceQuestionStatus,
        answered_at: now,
        updated_at: now,
      })
      .eq('id', id)
      .select('*')
      .maybeSingle()

    if (!error && data) {
      emitSyncEvent(STATE_KEY_QUESTIONS)
      return mapQuestionRow(data as QuestionRow)
    }
    if (!error && !data) {
      return null
    }
  } catch {
    // Fallback abaixo
  }

  const all = await readStoreStateFallback<MarketplaceQuestion[]>(STATE_KEY_QUESTIONS, [])
  let updated: MarketplaceQuestion | null = null
  const next = all.map((q) => {
    if (q.id !== id) return q
    updated = {
      ...q,
      answer: trimmed,
      status: 'answered',
      answeredAt: now,
      updatedAt: now,
    }
    return updated
  })
  if (updated) {
    await writeStoreStateFallback(STATE_KEY_QUESTIONS, next)
  }
  return updated
}

// ============================================================================
// 3. SUPORTE BIDIRECIONAL (public.marketplace_support_tickets)
// ============================================================================

export async function listSupportTickets(sellerId?: string): Promise<MarketplaceSupportTicket[]> {
  try {
    let query = supabase
      .from('marketplace_support_tickets')
      .select('*')
      .order('updated_at', { ascending: false })

    if (sellerId) {
      query = query.eq('seller_id', sellerId)
    }

    const { data, error } = await query
    if (!error && Array.isArray(data)) {
      return (data as SupportTicketRow[]).map(mapTicketRow)
    }
  } catch {
    // Fallback abaixo
  }

  const all = await readStoreStateFallback<MarketplaceSupportTicket[]>(STATE_KEY_TICKETS, [])
  const filtered = sellerId ? all.filter((t) => t.sellerId === sellerId) : all
  return filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function createSupportTicket(
  input: CreateSupportTicketInput
): Promise<MarketplaceSupportTicket> {
  const now = new Date().toISOString()
  const initialMessages: SupportTicketMessage[] = input.initialMessage?.trim()
    ? [
        {
          id: makeId('msg'),
          authorRole: input.authorRole || 'seller',
          authorName: input.authorName?.trim() || input.sellerName.trim(),
          message: input.initialMessage.trim(),
          createdAt: now,
        },
      ]
    : []

  const record: MarketplaceSupportTicket = {
    id: input.id || makeId('tkt'),
    sellerId: input.sellerId,
    sellerName: input.sellerName.trim(),
    subject: input.subject.trim(),
    category: input.category?.trim() || 'geral',
    priority: input.priority || 'normal',
    status: input.status || 'open',
    messages: initialMessages,
    createdAt: now,
    updatedAt: now,
  }

  try {
    const { data, error } = await supabase
      .from('marketplace_support_tickets')
      .insert({
        id: record.id,
        seller_id: record.sellerId,
        seller_name: record.sellerName,
        subject: record.subject,
        category: record.category,
        priority: record.priority,
        status: record.status,
        messages: record.messages,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      })
      .select('*')
      .single()

    if (!error && data) {
      emitSyncEvent(STATE_KEY_TICKETS)
      return mapTicketRow(data as SupportTicketRow)
    }
  } catch {
    // Fallback abaixo
  }

  const all = await readStoreStateFallback<MarketplaceSupportTicket[]>(STATE_KEY_TICKETS, [])
  await writeStoreStateFallback(STATE_KEY_TICKETS, [record, ...all])
  return record
}

export async function replySupportTicket(
  ticketId: string,
  authorRole: SupportTicketAuthorRole,
  authorName: string,
  message: string
): Promise<MarketplaceSupportTicket | null> {
  const now = new Date().toISOString()
  const newMessage: SupportTicketMessage = {
    id: makeId('msg'),
    authorRole,
    authorName: authorName.trim(),
    message: message.trim(),
    createdAt: now,
  }

  try {
    const { data: existing, error: fetchError } = await supabase
      .from('marketplace_support_tickets')
      .select('*')
      .eq('id', ticketId)
      .maybeSingle()

    if (!fetchError && existing) {
      const current = mapTicketRow(existing as SupportTicketRow)
      const nextMessages = [...current.messages, newMessage]
      const nextStatus: SupportTicketStatus =
        current.status === 'open' && (authorRole === 'hub' || authorRole === 'admin')
          ? 'in_progress'
          : current.status

      const { data: updated, error: updateError } = await supabase
        .from('marketplace_support_tickets')
        .update({
          messages: nextMessages,
          status: nextStatus,
          updated_at: now,
        })
        .eq('id', ticketId)
        .select('*')
        .single()

      if (!updateError && updated) {
        emitSyncEvent(STATE_KEY_TICKETS)
        return mapTicketRow(updated as SupportTicketRow)
      }
    } else if (!fetchError && !existing) {
      return null
    }
  } catch {
    // Fallback abaixo
  }

  const all = await readStoreStateFallback<MarketplaceSupportTicket[]>(STATE_KEY_TICKETS, [])
  let updatedTicket: MarketplaceSupportTicket | null = null
  const next = all.map((t) => {
    if (t.id !== ticketId) return t
    const nextStatus: SupportTicketStatus =
      t.status === 'open' && (authorRole === 'hub' || authorRole === 'admin')
        ? 'in_progress'
        : t.status
    updatedTicket = {
      ...t,
      status: nextStatus,
      messages: [...t.messages, newMessage],
      updatedAt: now,
    }
    return updatedTicket
  })
  if (updatedTicket) {
    await writeStoreStateFallback(STATE_KEY_TICKETS, next)
  }
  return updatedTicket
}

export async function updateSupportTicketStatus(
  ticketId: string,
  status: SupportTicketStatus
): Promise<MarketplaceSupportTicket | null> {
  const now = new Date().toISOString()

  try {
    const { data, error } = await supabase
      .from('marketplace_support_tickets')
      .update({
        status,
        updated_at: now,
      })
      .eq('id', ticketId)
      .select('*')
      .maybeSingle()

    if (!error && data) {
      emitSyncEvent(STATE_KEY_TICKETS)
      return mapTicketRow(data as SupportTicketRow)
    }
    if (!error && !data) {
      return null
    }
  } catch {
    // Fallback abaixo
  }

  const all = await readStoreStateFallback<MarketplaceSupportTicket[]>(STATE_KEY_TICKETS, [])
  let updatedTicket: MarketplaceSupportTicket | null = null
  const next = all.map((t) => {
    if (t.id !== ticketId) return t
    updatedTicket = { ...t, status, updatedAt: now }
    return updatedTicket
  })
  if (updatedTicket) {
    await writeStoreStateFallback(STATE_KEY_TICKETS, next)
  }
  return updatedTicket
}

// ============================================================================
// 4. TELEMETRIA DE VISITAS (public.marketplace_offer_views)
// ============================================================================

export async function recordOfferView(
  input: RecordOfferViewInput
): Promise<MarketplaceOfferView> {
  const now = input.viewedAt || new Date().toISOString()
  const record: MarketplaceOfferView = {
    id: input.id || makeId('view'),
    sellerId: input.sellerId,
    productId: input.productId,
    sku: input.sku?.trim() || '',
    channel: input.channel?.trim() || 'site',
    viewedAt: now,
  }

  try {
    const { data, error } = await supabase
      .from('marketplace_offer_views')
      .insert({
        id: record.id,
        seller_id: record.sellerId,
        product_id: record.productId,
        sku: record.sku,
        channel: record.channel,
        viewed_at: record.viewedAt,
      })
      .select('*')
      .single()

    if (!error && data) {
      return mapOfferViewRow(data as OfferViewRow)
    }
  } catch {
    // Fallback abaixo
  }

  const all = await readStoreStateFallback<MarketplaceOfferView[]>(STATE_KEY_VIEWS, [])
  const trimmed = [record, ...all].slice(0, 2000)
  await writeStoreStateFallback(STATE_KEY_VIEWS, trimmed)
  return record
}

export async function listOfferViewsSummary(
  sellerId: string,
  days = 30
): Promise<OfferViewsSummary> {
  const safeDays = Math.max(1, Math.floor(days))
  const sinceIso = new Date(Date.now() - safeDays * 86400000).toISOString()

  let views: MarketplaceOfferView[] = []
  let loadedFromPrimary = false

  try {
    const { data, error } = await supabase
      .from('marketplace_offer_views')
      .select('*')
      .eq('seller_id', sellerId)
      .gte('viewed_at', sinceIso)
      .order('viewed_at', { ascending: false })

    if (!error && Array.isArray(data)) {
      views = (data as OfferViewRow[]).map(mapOfferViewRow)
      loadedFromPrimary = true
    }
  } catch {
    // Fallback abaixo
  }

  if (!loadedFromPrimary) {
    const all = await readStoreStateFallback<MarketplaceOfferView[]>(STATE_KEY_VIEWS, [])
    views = all.filter((v) => v.sellerId === sellerId && v.viewedAt >= sinceIso)
  }

  const productMap = new Map<string, OfferViewsProductSummary>()
  const byChannel: Record<string, number> = {}
  const dayMap = new Map<string, number>()

  for (const v of views) {
    const prevProd = productMap.get(v.productId)
    if (prevProd) {
      prevProd.views += 1
      if (v.viewedAt > prevProd.lastViewedAt) {
        prevProd.lastViewedAt = v.viewedAt
      }
      if (!prevProd.sku && v.sku) {
        prevProd.sku = v.sku
      }
    } else {
      productMap.set(v.productId, {
        productId: v.productId,
        sku: v.sku,
        views: 1,
        lastViewedAt: v.viewedAt,
      })
    }

    const ch = v.channel || 'site'
    byChannel[ch] = (byChannel[ch] || 0) + 1

    const dayKey = v.viewedAt.slice(0, 10)
    dayMap.set(dayKey, (dayMap.get(dayKey) || 0) + 1)
  }

  const byProduct = Array.from(productMap.values()).sort((a, b) => b.views - a.views)
  const byDay: OfferViewsDailyBucket[] = Array.from(dayMap.entries())
    .map(([date, count]) => ({ date, views: count }))
    .sort((a, b) => a.date.localeCompare(b.date))

  return {
    sellerId,
    days: safeDays,
    totalViews: views.length,
    byProduct,
    byChannel,
    byDay,
  }
}

// ============================================================================
// OBJETO AGRUPADO (CONVENIÊNCIA)
// ============================================================================

export const operationsStore = {
  listOrderNfes,
  getOrderNfe,
  upsertOrderNfe,
  listMarketplaceQuestions,
  createMarketplaceQuestion,
  answerMarketplaceQuestion,
  listSupportTickets,
  createSupportTicket,
  replySupportTicket,
  updateSupportTicketStatus,
  recordOfferView,
  listOfferViewsSummary,
}
