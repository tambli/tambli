import { NextRequest } from 'next/server'
import { syncMercadoLivreAccount } from '@/services/mercadolivre/syncCatalog'
import { syncFullCatalog } from '@/services/mercadolivre/productSync'
import { withApiHandler, flowSuccess, flowError, flowAccepted, HttpStatus, validateRequest, Rules, AsyncOperations } from '@/lib/api-handler'
import { requireStaff } from '@/lib/require-staff'

export const POST = withApiHandler(async (request: NextRequest, ctx) => {
  const access = await requireStaff()
  if ('response' in access) return access.response!

  let body: any
  try {
    body = await request.json()
  } catch {
    return flowError('Payload JSON inválido ou malformado', HttpStatus.BAD_REQUEST, ctx)
  }

  // 1. Validação Fail-Fast
  const validation = validateRequest(body, {
    sellerId: Rules.required('sellerId é obrigatório para sincronização'),
  })

  if (!validation.valid) {
    return flowError('sellerId é obrigatório', HttpStatus.UNPROCESSABLE_ENTITY, ctx, validation.errors)
  }

  const { sellerId, mode, async: isAsync } = body
  const seller = String(sellerId)

  // 2. Processamento Assíncrono com retorno 202 Accepted e operationId
  if (isAsync) {
    const op = AsyncOperations.create('sync_mercadolivre', `Iniciando sincronização para o vendedor ${seller}`)
    
    // Executa em background sem bloquear a resposta HTTP (< 50ms)
    ;(async () => {
      try {
        AsyncOperations.update(op.id, { status: 'processing', progress: 10, message: 'Processando catálogo e pedidos...' })
        const [catalogReport, orderResults] = await Promise.all([
          syncFullCatalog(seller),
          syncMercadoLivreAccount(seller, { syncCatalog: false, syncOrders: true }),
        ])
        AsyncOperations.complete(op.id, {
          ordersSynced: orderResults.ordersSynced,
          productsSynced: catalogReport.fullySynced,
          catalogReport,
        }, `Sincronização concluída: ${orderResults.ordersSynced} pedidos, ${catalogReport.fullySynced} produtos.`)
      } catch (err: any) {
        AsyncOperations.fail(op.id, err?.message || 'Falha durante a sincronização em segundo plano')
      }
    })()

    return flowAccepted(op.id, ctx, 'Sincronização iniciada em segundo plano.')
  }

  // 3. Processamento Síncrono Padrão
  if (mode === 'legacy') {
    const legacyResults = await syncMercadoLivreAccount(seller, { syncCatalog: true, syncOrders: true })
    return flowSuccess({
      message: `Sincronização concluída: ${legacyResults.productsSynced} anúncios e ${legacyResults.ordersSynced} pedidos sincronizados.`,
      ...legacyResults,
    }, ctx)
  }

  // Padrão: catálogo completo (marketplace_listings) + pedidos
  const syncResults = await syncMercadoLivreAccount(seller, { syncCatalog: true, syncOrders: true })

  return flowSuccess({
    message: `Sincronização concluída! ${syncResults.productsSynced} anúncio(s) e ${syncResults.ordersSynced} pedido(s) sincronizados.`,
    ordersSynced: syncResults.ordersSynced,
    productsSynced: syncResults.productsSynced,
    errors: syncResults.errors || []
  }, ctx)
})

