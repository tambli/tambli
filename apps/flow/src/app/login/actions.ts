'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'

export async function login(formData: FormData) {
  const supabase = await createClient()

  const email = formData.get('email') as string
  const password = formData.get('password') as string

  const { data, error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    const message = 'Acesso não autorizado ou credenciais incorretas. O acesso é restrito a colaboradores cadastrados pelo administrador.'
    redirect(`/login?error=${encodeURIComponent(message)}`)
  }

  revalidatePath('/', 'layout')
  const firstName = String(data.user?.user_metadata?.name || email.split('@')[0])
    .split(/[._-]/)
    .filter(Boolean)[0] || 'bem-vindo'
  redirect(`/login/welcome?name=${encodeURIComponent(firstName)}`)
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/login')
}
