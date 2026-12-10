import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { syncMercadoLivreAccount } from '@/services/mercadolivre/syncCatalog'
import { retryFailedStockPropagations } from '@/services/inventory/stockPropagationService'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  const authHeader = request.headers.get('authorization')
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const summary = {
    timestamp: new Date().toISOString(),
    accountsProcessed: 0,
    ordersReconciled: 0,
    productsSynced: 0,
    stockPropagationsRetried: 0,
    reservationsExpiredCleaned: 0,
    errors: [] as string[]
  }

  try {
    // 1. Limpeza de Reservas Expiradas (Checkout / Pix)
    try {
      const { data: cleanRes } = await supabase.rpc('cleanup_expired_stock_reservations')
      summary.reservationsExpiredCleaned = cleanRes?.expired_reservations_cleaned || 0
    } catch (cleanErr: any) {
      console.warn('[Cron Sync] Aviso ao limpar reservas expiradas:', cleanErr.message)
    }

    // 2. Fila de Retry de Propagações de Estoque que falharam temporariamente
    try {
      const retryStats = await retryFailedStockPropagations()
      summary.stockPropagationsRetried = retryStats.succeeded
    } catch (retryErr: any) {
      console.warn('[Cron Sync] Aviso no retry de propagações:', retryErr.message)
    }

    // 3. Fetch all active Mercado Livre connections
    const { data: mlConnections, error: mlErr } = await supabase
      .from('marketplace_connections')
      .select('seller_id, account_name, marketplace_id')
      .eq('marketplace_id', 'mercadolivre')
      .eq('is_active', true)

    if (mlErr) {
      console.error('[Cron Sync] Error loading connections:', mlErr)
    }

    const connectionsToSync = (mlConnections && mlConnections.length > 0)
      ? mlConnections
      : []

    for (const conn of connectionsToSync) {
      if (!conn.seller_id) continue
      try {
        console.log(`[Cron Sync] Reconciling account ${conn.account_name} (${conn.seller_id})...`)
        const res = await syncMercadoLivreAccount(conn.seller_id)
        summary.accountsProcessed++
        summary.ordersReconciled += res.ordersSynced
        summary.productsSynced += res.productsSynced
        if (res.errors.length) {
          summary.errors.push(...res.errors)
        }
      } catch (err: any) {
        console.error(`[Cron Sync] Account ${conn.seller_id} sync error:`, err)
        summary.errors.push(err.message)
      }
    }

    return NextResponse.json({
      success: true,
      message: `Reconciliação e retry automáticos concluídos! Processadas ${summary.accountsProcessed} conta(s), reconciliados ${summary.ordersReconciled} pedido(s), retries executados: ${summary.stockPropagationsRetried}.`,
      summary
    })
  } catch (error: any) {
    console.error('[Cron Sync Fatal Error]', error)
    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}
