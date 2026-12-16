/**
 * ============================================================================
 * TAMBLI FISCAL KNOWLEDGE ENGINE — BASE ESTRUTURADA E VERSIONADA
 * ============================================================================
 * Centraliza regras fiscais oficiais com fonte legal, vigência, versão,
 * condições, exceções e status de aprovação contábil.
 * Nenhuma regra é aplicada em produção sem `accountantApproved === true`.
 */

export interface FiscalKnowledgeNcmEntry {
  ncm: string
  description: string
  keywords: string[]
  cest?: string
  hasStSp: boolean
  ipiRatePct: number
  monofasicoPisCofins: boolean
  ibsCbsCst2026: string
  ibsCbsClassTrib2026: string
  legalBasis: string
  source: string
  effectiveFrom: string
  version: string
  exceptions: string[]
  accountantApproved: boolean
}

export const KNOWLEDGE_BASE_VERSION = '2026.12.14-v1'
export const KNOWLEDGE_BASE_UPDATED_AT = '2026-12-14'

export const OFFICIAL_NCM_KNOWLEDGE: FiscalKnowledgeNcmEntry[] = [
  {
    ncm: '85181090',
    description: 'Microfones e seus suportes (outros, incluindo lapela sem fio / USB)',
    keywords: ['microfone', 'lapela', 'lavalier', 'condensador', 'mic', 'audio'],
    cest: '2105300',
    hasStSp: false,
    ipiRatePct: 0,
    monofasicoPisCofins: false,
    ibsCbsCst2026: '000',
    ibsCbsClassTrib2026: '000001',
    legalBasis: 'TIPI Decreto 11.158/2022 · Posição 8518.10.90 · NT 2025.002 (IBS/CBS)',
    source: 'Receita Federal / TIPI',
    effectiveFrom: '2026-01-01',
    version: KNOWLEDGE_BASE_VERSION,
    exceptions: ['Verificar convênio ICMS-ST por UF de destino em operações B2B para revenda.'],
    accountantApproved: false,
  },
  {
    ncm: '85183000',
    description: 'Fones de ouvido (auscultadores), mesmo combinados com microfone (headset)',
    keywords: ['fone', 'headset', 'earphone', 'earbud', 'bluetooth', 'auricular'],
    cest: '2105400',
    hasStSp: false,
    ipiRatePct: 0,
    monofasicoPisCofins: false,
    ibsCbsCst2026: '000',
    ibsCbsClassTrib2026: '000001',
    legalBasis: 'TIPI Decreto 11.158/2022 · Posição 8518.30.00',
    source: 'Receita Federal / TIPI',
    effectiveFrom: '2026-01-01',
    version: KNOWLEDGE_BASE_VERSION,
    exceptions: ['Confirmar CEST 21.054.00 se houver protocolo ST com a UF de destino.'],
    accountantApproved: false,
  },
  {
    ncm: '85444200',
    description: 'Condutores elétricos munidos de peças de conexão (cabos USB, HDMI, Type-C)',
    keywords: ['cabo', 'usb', 'type-c', 'lightning', 'hdmi', 'adaptador', 'extensao'],
    cest: '1200700',
    hasStSp: false,
    ipiRatePct: 0,
    monofasicoPisCofins: false,
    ibsCbsCst2026: '000',
    ibsCbsClassTrib2026: '000001',
    legalBasis: 'TIPI Decreto 11.158/2022 · Posição 8544.42.00',
    source: 'Receita Federal / TIPI',
    effectiveFrom: '2026-01-01',
    version: KNOWLEDGE_BASE_VERSION,
    exceptions: ['Cabos para tensão > 1000V possuem NCM distinto (8544.60.00).'],
    accountantApproved: false,
  },
  {
    ncm: '85044021',
    description: 'Conversores estáticos — Carregadores de acumuladores (fontes / carregadores)',
    keywords: ['carregador', 'fonte', 'powerbank', 'bateria', 'turbo', 'carregamento'],
    cest: '2104800',
    hasStSp: false,
    ipiRatePct: 0,
    monofasicoPisCofins: false,
    ibsCbsCst2026: '000',
    ibsCbsClassTrib2026: '000001',
    legalBasis: 'TIPI Decreto 11.158/2022 · Posição 8504.40.21',
    source: 'Receita Federal / TIPI',
    effectiveFrom: '2026-01-01',
    version: KNOWLEDGE_BASE_VERSION,
    exceptions: ['Power bank com célula de lítio pode enquadrar em 8507.60.00 conforme ficha técnica.'],
    accountantApproved: false,
  },
  {
    ncm: '96200000',
    description: 'Monopés, bipés, tripés e artigos semelhantes (suportes de câmera/celular)',
    keywords: ['tripe', 'tripé', 'suporte', 'monope', 'bastao', 'selfie', 'gimbal'],
    hasStSp: false,
    ipiRatePct: 0,
    monofasicoPisCofins: false,
    ibsCbsCst2026: '000',
    ibsCbsClassTrib2026: '000001',
    legalBasis: 'TIPI Decreto 11.158/2022 · Posição 9620.00.00',
    source: 'Receita Federal / TIPI',
    effectiveFrom: '2026-01-01',
    version: KNOWLEDGE_BASE_VERSION,
    exceptions: ['Suporte veicular plástico simples sem articulação de tripé pode ser 3926.90.90.'],
    accountantApproved: false,
  },
  {
    ncm: '94054200',
    description: 'Outras luminárias e aparelhos de iluminação projetados para LED (ring light, bastão LED)',
    keywords: ['led', 'ring light', 'iluminacao', 'iluminação', 'luminaria', 'softbox', 'luz'],
    cest: '2108800',
    hasStSp: false,
    ipiRatePct: 0,
    monofasicoPisCofins: false,
    ibsCbsCst2026: '000',
    ibsCbsClassTrib2026: '000001',
    legalBasis: 'TIPI Decreto 11.158/2022 · Posição 9405.42.00',
    source: 'Receita Federal / TIPI',
    effectiveFrom: '2026-01-01',
    version: KNOWLEDGE_BASE_VERSION,
    exceptions: ['Lâmpadas LED avulsas (bulbo/tubo) usam NCM 8539.52.00.'],
    accountantApproved: false,
  },
  {
    ncm: '84672100',
    description: 'Ferramentas eletromecânicas de uso manual — Furadeiras e parafusadeiras',
    keywords: ['furadeira', 'parafusadeira', 'ferramenta', 'broca', 'martelete'],
    cest: '0801000',
    hasStSp: false,
    ipiRatePct: 0,
    monofasicoPisCofins: false,
    ibsCbsCst2026: '000',
    ibsCbsClassTrib2026: '000001',
    legalBasis: 'TIPI Decreto 11.158/2022 · Posição 8467.21.00',
    source: 'Receita Federal / TIPI',
    effectiveFrom: '2026-01-01',
    version: KNOWLEDGE_BASE_VERSION,
    exceptions: ['Ferramentas manuais não elétricas pertencem ao Capítulo 82.'],
    accountantApproved: false,
  },
  {
    ncm: '39269090',
    description: 'Outras obras de plástico (capas, cases e acessórios plásticos para celular)',
    keywords: ['capa', 'case', 'pelicula', 'plastico', 'plástico', 'silicone', 'protetor'],
    hasStSp: false,
    ipiRatePct: 0,
    monofasicoPisCofins: false,
    ibsCbsCst2026: '000',
    ibsCbsClassTrib2026: '000001',
    legalBasis: 'TIPI Decreto 11.158/2022 · Posição 3926.90.90',
    source: 'Receita Federal / TIPI',
    effectiveFrom: '2026-01-01',
    version: KNOWLEDGE_BASE_VERSION,
    exceptions: ['Películas de vidro temperado pertencem ao Capítulo 70 (7007.19.00).'],
    accountantApproved: false,
  },
]

export function lookupNcmKnowledge(ncm: string): FiscalKnowledgeNcmEntry | undefined {
  const digits = String(ncm || '').replace(/\D/g, '')
  return OFFICIAL_NCM_KNOWLEDGE.find((e) => e.ncm === digits)
}

export function checkKnowledgeFreshness(referenceDate = new Date()): {
  version: string
  updatedAt: string
  daysSinceUpdate: number
  needsReview: boolean
} {
  const updated = new Date(`${KNOWLEDGE_BASE_UPDATED_AT}T00:00:00Z`)
  const daysSinceUpdate = Math.max(
    0,
    Math.floor((referenceDate.getTime() - updated.getTime()) / (1000 * 60 * 60 * 24))
  )
  return {
    version: KNOWLEDGE_BASE_VERSION,
    updatedAt: KNOWLEDGE_BASE_UPDATED_AT,
    daysSinceUpdate,
    needsReview: daysSinceUpdate > 30,
  }
}
