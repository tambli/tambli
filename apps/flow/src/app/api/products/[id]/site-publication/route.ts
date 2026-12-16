import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { requireStaff } from '@/lib/require-staff'

type PublicationPayload = {
  published?: unknown
  price?: unknown
  promotionalPrice?: unknown
  slug?: unknown
}

function normalizePrice(value: unknown) {
  const price = Number(value)
  return Number.isFinite(price) && price > 0 ? price : null
}

function normalizeSlug(value: unknown) {
  if (typeof value !== 'string') return null
  const slug = value.trim().toLowerCase()
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : null
}

/**
 * Canonical publication contract for the owned SITE channel.
 *
 * FLOW owns the operation. HUB consumes this route through its /api proxy.
 * External marketplace listings are deliberately untouched: hiding a product
 * from the site must never pause Mercado Livre, Shopee, Magalu, etc.
 */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  let body: PublicationPayload
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 })
  }

  if (typeof body.published !== 'boolean') {
    return NextResponse.json({ error: 'O campo published deve ser booleano.' }, { status: 422 })
  }

  const price = body.price === undefined ? null : normalizePrice(body.price)
  if (body.price !== undefined && price === null) {
    return NextResponse.json({ error: 'Informe um preço de site maior que zero.' }, { status: 422 })
  }

  const isPromotionClear = body.promotionalPrice === null || body.promotionalPrice === ''
  const promotionalPrice = body.promotionalPrice === undefined
    ? undefined
    : isPromotionClear
      ? null
      : normalizePrice(body.promotionalPrice)
  if (body.promotionalPrice !== undefined && !isPromotionClear && promotionalPrice === null) {
    return NextResponse.json({ error: 'Preço promocional inválido.' }, { status: 422 })
  }

  const slug = body.slug === undefined ? null : normalizeSlug(body.slug)
  if (body.slug !== undefined && slug === null) {
    return NextResponse.json({ error: 'Slug inválido para o produto.' }, { status: 422 })
  }

  const { id } = await context.params
  const supabase = createAdminClient()
  const { data: product, error: productError } = await supabase
    .from('products')
    .select('id, is_site_published, site_price')
    .eq('id', id)
    .maybeSingle()

  if (productError) return NextResponse.json({ error: productError.message }, { status: 500 })
  if (!product) return NextResponse.json({ error: 'Produto não encontrado.' }, { status: 404 })

  const now = new Date().toISOString()
  const productUpdate: Record<string, unknown> = { is_site_published: body.published, updated_at: now }
  if (price !== null) productUpdate.site_price = price

  const { error: updateProductError } = await supabase
    .from('products')
    .update(productUpdate)
    .eq('id', id)

  if (updateProductError) return NextResponse.json({ error: updateProductError.message }, { status: 500 })

  const { data: metadata, error: metadataFindError } = await supabase
    .from('product_store_metadata')
    .select('id, published, sale_price, slug')
    .eq('product_id', id)
    .maybeSingle()

  if (metadataFindError) {
    await supabase.from('products').update({
      is_site_published: product.is_site_published,
      site_price: product.site_price,
      updated_at: now,
    }).eq('id', id)
    return NextResponse.json({ error: metadataFindError.message }, { status: 500 })
  }

  const metadataUpdate: Record<string, unknown> = { published: body.published, updated_at: now }
  if (price !== null) metadataUpdate.sale_price = price
  if (promotionalPrice !== undefined) metadataUpdate.promotional_price = promotionalPrice
  if (slug !== null) metadataUpdate.slug = slug

  const metadataResult = metadata?.id
    ? await supabase.from('product_store_metadata').update(metadataUpdate).eq('id', metadata.id)
    : await supabase.from('product_store_metadata').insert({ product_id: id, ...metadataUpdate })

  if (metadataResult.error) {
    // The physical transaction belongs in a future database RPC. Until then,
    // compensate the first write so a failed metadata write never leaves two
    // conflicting publication states behind.
    await supabase.from('products').update({
      is_site_published: product.is_site_published,
      site_price: product.site_price,
      updated_at: now,
    }).eq('id', id)
    return NextResponse.json({ error: metadataResult.error.message }, { status: 500 })
  }

  return NextResponse.json({
    ok: true,
    productId: id,
    channel: 'site',
    published: body.published,
    price: price ?? product.site_price ?? metadata?.sale_price ?? null,
    slug: slug ?? metadata?.slug ?? null,
  })
}
