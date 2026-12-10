import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json(
    { error: 'Esta rota interna foi desativada.' },
    { status: 410 }
  )
}
