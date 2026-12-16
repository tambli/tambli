'use server'

import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '@/lib/require-staff'

const ALLOWED_ROLES = ['MASTER', 'ADMIN', 'GERENTE', 'VENDEDOR', 'FINANCEIRO', 'ESTOQUE']

export async function createCollaborator(formData: FormData) {
  // Server Actions são endpoints POST públicos: sem esta checagem qualquer
  // pessoa criaria uma conta com papel arbitrário usando a service_role.
  const access = await requireAdmin()
  if ('response' in access) {
    return { error: 'Acesso não autorizado.' }
  }

  const email = String(formData.get('email') || '').trim()
  const name = String(formData.get('name') || '').trim()
  const role = String(formData.get('role') || '').toUpperCase()
  const password = String(formData.get('password') || '')

  if (!email || !name || !role || !password) {
    return { error: 'Todos os campos são obrigatórios' }
  }

  if (!ALLOWED_ROLES.includes(role)) {
    return { error: 'Cargo inválido' }
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!supabaseUrl || !serviceRoleKey) {
      return { error: 'Supabase não configurado no servidor' }
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey)

    // 1. Create User in Auth
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name }
    })

    if (authError) {
      return { error: authError.message }
    }

    if (authData?.user) {
      // 2. Create Profile
      const { error: profileError } = await supabase.from('profiles').upsert({
        id: authData.user.id,
        name,
        email,
        role,
        status: 'ACTIVE'
      })

      if (profileError) {
        return { error: profileError.message }
      }

      return { success: true }
    }

    return { error: 'Falha ao criar o usuário (retorno vazio)' }
  } catch (error: unknown) {
    return { error: error instanceof Error ? error.message : 'Erro interno' }
  }
}
