import { NextRequest } from 'next/server'
import { updateListingPrice, updateSitePrice } from '@/services/catalog/priceService'
import { withApiHandler, flowSuccess, flowError, HttpStatus, validateRequest, Rules } from '@/lib/api-handler'
import { requireStaff } from '@/lib/require-staff'

export const POST = withApiHandler(async (request: NextRequest, ctx) => {
  const access = await requireStaff()
  if ('response' in access) return access.response!

  const productId = ctx.params?.id
  if (!productId) {
    return flowError('ID do produto não informado na rota', HttpStatus.NOT_FOUND, ctx)
  }

  let body: any
  try {
    body = await request.json()
  } catch {
    return flowError('Payload JSON inválido ou malformado', HttpStatus.BAD_REQUEST, ctx)
  }

  // 1. Validação Fail-Fast dos dados de entrada
  const validation = validateRequest(body, {
    newPrice: [Rules.required('Preço é obrigatório'), Rules.positiveNumber('O preço deve ser um valor numérico positivo')],
  })

  if (!validation.valid) {
    return flowError('Dados inválidos para atualização de preço', HttpStatus.UNPROCESSABLE_ENTITY, ctx, validation.errors)
  }

  const { listingId, isSitePrice, newPrice, reason } = body

  // 2. Processamento
  if (isSitePrice) {
    const result = await updateSitePrice({
      productId,
      newPrice,
      origin: 'SITE',
    })
    return flowSuccess({ result, message: 'Preço do site atualizado com sucesso' }, ctx)
  }

  if (!listingId) {
    return flowError('listingId é obrigatório para alteração de anúncio em marketplace', HttpStatus.UNPROCESSABLE_ENTITY, ctx, [
      { field: 'listingId', message: 'listingId é obrigatório quando isSitePrice não é true' }
    ])
  }

  const result = await updateListingPrice({
    listingId,
    newPrice,
    origin: 'FLOW',
    notes: reason || 'Ajuste individual de preço no anúncio'
  })

  return flowSuccess({ result, message: 'Preço do anúncio atualizado com sucesso' }, ctx)
})

