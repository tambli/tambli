import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireStaff } from '@/lib/require-staff'

function getAdminClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceRoleKey) throw new Error('Configuração segura do servidor ausente.')

  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ykgprfzfnffooqmfbeox.supabase.co',
    serviceRoleKey,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export async function GET() {
  try {
    const access = await requireStaff()
    if ('response' in access) return access.response

    const supabase = getAdminClient()
    const { data, error } = await supabase
      .from('products')
      .select('*, store_meta:product_store_metadata(*)')
      .order('name', { ascending: true })

    if (error) {
      console.error('[API /api/products] Error:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Normaliza os campos para consumo no FLOW e HUB
    const formatted = (data || []).map(p => {
      const meta = Array.isArray(p.store_meta) ? p.store_meta[0] : p.store_meta
      return {
        ...p,
        price: p.site_price || meta?.sale_price || p.cost_purchase || 0,
        is_site_published: p.is_site_published ?? meta?.published ?? false,
        store_meta: meta || null
      }
    })

    return NextResponse.json(formatted)
  } catch (err: any) {
    console.error('[API /api/products] Exception:', err)
    return NextResponse.json({ error: err.message || 'Erro ao carregar produtos' }, { status: 500 })
  }
}
