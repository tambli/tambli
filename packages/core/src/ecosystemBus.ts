/**
 * ==========================================================================
 * TAMBLI ECOSYSTEM BUS — MOTOR CENTRAL DE DISTRIBUIÇÃO EM TEMPO REAL
 * ==========================================================================
 * Conecta Flow (3000), Hub (5174), Site (5173) e Play (5176) através de um
 * único canal Supabase Realtime Broadcast (`tambli:ecosystem`), sem duplicar
 * lógica nem exigir novas tabelas.
 */

export type TambliAppSource = 'flow' | 'hub' | 'site' | 'play'

export type TambliEcosystemEventType =
  | 'ORDER_CREATED'
  | 'ORDER_PAID'
  | 'PAYMENT_CONFIRMED'
  | 'STOCK_UPDATED'
  | 'PRODUCT_PUBLISHED'
  | 'PRODUCT_UPDATED'
  | 'MARKETPLACE_SYNC'
  | 'SYSTEM_PING'

export interface TambliEcosystemEvent<T = Record<string, unknown>> {
  id: string
  type: TambliEcosystemEventType
  source: TambliAppSource
  timestamp: string
  payload: T
}

export type TambliEventHandler = (event: TambliEcosystemEvent) => void

const CHANNEL_NAME = 'tambli:ecosystem'

interface MinimalSupabaseClient {
  channel: (name: string, opts?: any) => any
  removeChannel?: (ch: any) => any
}

export class TambliEcosystemBus {
  private supabase: MinimalSupabaseClient
  private source: TambliAppSource
  private channel: any = null
  private handlers = new Set<TambliEventHandler>()
  private connected = false

  constructor(supabase: MinimalSupabaseClient, source: TambliAppSource) {
    this.supabase = supabase
    this.source = source
  }

  connect(): this {
    if (this.channel) return this

    try {
      this.channel = this.supabase
        .channel(CHANNEL_NAME, { config: { broadcast: { self: false } } })
        .on('broadcast', { event: 'ecosystem_event' }, ({ payload }: { payload: TambliEcosystemEvent }) => {
          if (!payload || payload.source === this.source) return
          for (const handler of this.handlers) {
            try {
              handler(payload)
            } catch (err) {
              console.warn(`[EcosystemBus:${this.source}] Handler error:`, err)
            }
          }
        })
        .subscribe((status: string) => {
          this.connected = status === 'SUBSCRIBED'
        })
    } catch (err) {
      console.warn(`[EcosystemBus:${this.source}] Failed to connect:`, err)
    }

    return this
  }

  subscribe(handler: TambliEventHandler): () => void {
    this.connect()
    this.handlers.add(handler)
    return () => {
      this.handlers.delete(handler)
    }
  }

  async emit<T = Record<string, unknown>>(
    type: TambliEcosystemEventType,
    payload: T
  ): Promise<TambliEcosystemEvent<T>> {
    this.connect()

    const event: TambliEcosystemEvent<T> = {
      id: `${this.source}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type,
      source: this.source,
      timestamp: new Date().toISOString(),
      payload,
    }

    try {
      await this.channel?.send({
        type: 'broadcast',
        event: 'ecosystem_event',
        payload: event,
      })
    } catch (err) {
      console.warn(`[EcosystemBus:${this.source}] Emit error (${type}):`, err)
    }

    return event
  }

  isConnected(): boolean {
    return this.connected
  }

  disconnect(): void {
    if (this.channel && this.supabase.removeChannel) {
      this.supabase.removeChannel(this.channel)
    }
    this.channel = null
    this.connected = false
  }
}

const busRegistry = new Map<TambliAppSource, TambliEcosystemBus>()

export function getEcosystemBus(
  supabase: MinimalSupabaseClient,
  source: TambliAppSource
): TambliEcosystemBus {
  const existing = busRegistry.get(source)
  if (existing) return existing
  const bus = new TambliEcosystemBus(supabase, source)
  busRegistry.set(source, bus)
  return bus
}
