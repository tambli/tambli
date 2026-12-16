import { NextRequest, NextResponse } from 'next/server'
import { requireStaff } from '@/lib/require-staff'
import { executeUnifiedFiscalEmission, type UnifiedFiscalEmissionRequest } from '@/lib/fiscal/fiscalPipeline'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const body = await request.json().catch(() => null)
  if (!body || !body.recipient || !Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'Destinatário e pelo menos um item são obrigatórios.' },
      { status: 400 }
    )
  }

  const recipient = body.recipient as Record<string, unknown>
  const recipientDoc = String(recipient.cpfCnpj || '').replace(/\D/g, '')
  const recipientCep = String(recipient.cep || '').replace(/\D/g, '')
  const recipientCMun = String(recipient.cMun || '').replace(/\D/g, '')
  if (!String(recipient.name || '').trim() || ![11, 14].includes(recipientDoc.length) || !String(recipient.uf || '').trim() || !String(recipient.city || '').trim() || !/^\d{7}$/.test(recipientCMun) || !String(recipient.neighborhood || '').trim() || !String(recipient.street || '').trim() || !String(recipient.number || '').trim() || !/^\d{8}$/.test(recipientCep)) {
    return NextResponse.json(
      { ok: false, error: 'Informe os dados reais completos do destinatário: nome, CPF/CNPJ, UF, município e código IBGE, bairro, endereço, número e CEP.' },
      { status: 422 }
    )
  }
  if (body.items.some((item: Record<string, unknown> | null) => !item || !String(item.sku || item.codigo || '').trim() || !String(item.description || item.descricao || '').trim() || !/^\d{8}$/.test(String(item.ncm || '').replace(/\D/g, '')))) {
    return NextResponse.json(
      { ok: false, error: 'Informe SKU, descrição e NCM de 8 dígitos para cada item real da nota.' },
      { status: 422 }
    )
  }

  // Emissão manual e automática SEMPRE passam pelo pipeline único (FiscalGate + DB Accountant Lock)
  // Produção continua bloqueada até aprovação contábil formal no banco.
  const payload: UnifiedFiscalEmissionRequest = {
    environment: body.environment === 'producao' ? 'producao' : 'homologacao',
    channel: body.channel || 'presencial',
    orderId: body.orderId ? String(body.orderId) : undefined,
    naturezaOperacao: body.naturezaOperacao ? String(body.naturezaOperacao) : undefined,
    finNFe: body.finNFe === '4' ? '4' : '1',
    refNFe: body.refNFe ? String(body.refNFe) : undefined,
    indPres: ['0', '1', '2', '9'].includes(String(body.indPres)) ? body.indPres : undefined,
    emittedBy: 'manual_wizard',
    recipient: {
      name: String(recipient.name).trim(),
      cpfCnpj: recipientDoc,
      email: recipient.email ? String(recipient.email) : undefined,
      uf: String(recipient.uf).trim().toUpperCase(),
      city: String(recipient.city).trim(),
      cMun: recipientCMun,
      neighborhood: String(recipient.neighborhood).trim(),
      street: String(recipient.street).trim(),
      number: String(recipient.number).trim(),
      cep: recipientCep,
    },
    items: body.items.map((it: Record<string, unknown>, idx: number) => ({
      sku: String(it.sku || it.codigo || `ITEM-${idx + 1}`),
      description: String(it.description || it.descricao || ''),
      ncm: it.ncm ? String(it.ncm) : undefined,
      cest: it.cest ? String(it.cest) : undefined,
      origin: it.origin ? String(it.origin) : '0',
      unit: String(it.unit || it.unidade || 'UN'),
      quantity: Number(it.quantity ?? it.quantidade ?? 1),
      unitPrice: Number(it.unitPrice ?? it.valorUnitario ?? 0),
    })),
    freight: Number(body.freight || 0),
    discount: Number(body.discount || 0),
  }

  const result = await executeUnifiedFiscalEmission(payload)
  return NextResponse.json(result, { status: result.status || (result.ok ? 200 : 422) })
}
