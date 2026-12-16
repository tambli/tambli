import { NextResponse } from 'next/server'
import { requireStaff } from '@/lib/require-staff'

export async function GET() {
  const access = await requireStaff()
  if ('response' in access) return access.response

  return NextResponse.json(
    { error: 'Esta rota interna foi desativada.' },
    { status: 410 }
  )
}
