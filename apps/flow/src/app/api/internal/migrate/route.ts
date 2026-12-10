import { NextResponse } from 'next/server'

// Migrations are applied only from the tracked SQL files. Keeping an HTTP
// endpoint capable of executing arbitrary SQL would bypass the security model.
export async function POST() {
  return NextResponse.json(
    { error: 'Esta rota foi desativada. Use as migrations versionadas do projeto.' },
    { status: 410 }
  )
}
