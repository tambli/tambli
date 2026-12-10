export default async function handler(_req: unknown, res: { status(code: number): { json(body: unknown): unknown } }) {
  return res.status(410).json({
    error: 'Endpoint desativado permanentemente por segurança. Execute migrations via Supabase CLI.'
  })
}
