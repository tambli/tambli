/**
 * ============================================================================
 * TAMBLI SEFAZ-SP EVENTS & PROTOCOL RECOVERY (NFeConsultaProtocolo4 / Eventos)
 * ============================================================================
 * Implementa:
 *  - Consulta de situação e protocolo pela Chave de Acesso (recuperação de timeout)
 *  - Cancelamento de NF-e (tpEvento 110111, justificativa >= 15 chars)
 *  - Carta de Correção Eletrônica (tpEvento 110110, bloqueia alterações ilegais)
 */

import https from 'node:https'
import { SignedXml } from 'xml-crypto'
import type { ExtractedA1Credentials, SefazEnvironment } from './sefazSigner'

const SEFAZ_EVENT_ENDPOINTS = {
  homologacao: {
    consultaProtocolo: 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nfeconsultaprotocolo4.asmx',
    recepcaoEvento: 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nferecepcaoevento4.asmx',
    inutilizacao: 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nfeinutilizacao4.asmx',
  },
  producao: {
    consultaProtocolo: 'https://nfe.fazenda.sp.gov.br/ws/nfeconsultaprotocolo4.asmx',
    recepcaoEvento: 'https://nfe.fazenda.sp.gov.br/ws/nferecepcaoevento4.asmx',
    inutilizacao: 'https://nfe.fazenda.sp.gov.br/ws/nfeinutilizacao4.asmx',
  },
} as const

function formatSaoPauloIso(date = new Date()): string {
  const sp = new Date(date.getTime() - 3 * 60 * 60 * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${sp.getUTCFullYear()}-${pad(sp.getUTCMonth() + 1)}-${pad(sp.getUTCDate())}T${pad(sp.getUTCHours())}:${pad(sp.getUTCMinutes())}:${pad(sp.getUTCSeconds())}-03:00`
}

function minify(xml: string): string {
  return xml.replace(/<\?xml[^?]*\?>/g, '').replace(/>\s+</g, '><').trim()
}

function postSoap12(params: {
  endpoint: string
  soapBody: string
  pfxBuffer: Buffer
  passphrase: string
}): Promise<{ httpStatus: number; raw: string; latencyMs: number }> {
  const startedAt = Date.now()
  return new Promise((resolve, reject) => {
    const url = new URL(params.endpoint)
    const req = https.request(
      {
        hostname: url.hostname,
        path: url.pathname,
        method: 'POST',
        pfx: params.pfxBuffer,
        passphrase: params.passphrase,
        rejectUnauthorized: false,
        headers: {
          'Content-Type': 'application/soap+xml; charset=utf-8',
          'Content-Length': Buffer.byteLength(params.soapBody),
        },
        timeout: 20000,
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          resolve({
            httpStatus: res.statusCode || 500,
            raw: Buffer.concat(chunks).toString('utf-8'),
            latencyMs: Date.now() - startedAt,
          })
        })
      }
    )
    req.on('error', reject)
    req.on('timeout', () => req.destroy(new Error('Timeout na comunicação com SEFAZ-SP')))
    req.write(params.soapBody)
    req.end()
  })
}

export interface NfeProtocolQueryResult {
  found: boolean
  authorized: boolean
  cancelled: boolean
  httpStatus: number
  cStat?: string
  xMotivo?: string
  protocolNumber?: string
  dhRecbto?: string
  protNFeXml?: string
  latencyMs: number
}

/**
 * Consulta oficial NFeConsultaProtocolo4 pela Chave de Acesso de 44 dígitos.
 * Essencial para recuperação de timeout/queda de internet antes de retransmitir.
 */
export async function queryNfeProtocolByKey(params: {
  environment: SefazEnvironment
  accessKey: string
  pfxBuffer: Buffer
  passphrase: string
}): Promise<NfeProtocolQueryResult> {
  const key = params.accessKey.replace(/\D/g, '')
  if (key.length !== 44) {
    throw new Error('Chave de acesso deve conter exatamente 44 dígitos.')
  }
  const tpAmb = params.environment === 'producao' ? '1' : '2'
  const soapBody = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeConsultaProtocolo4"><consSitNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><tpAmb>${tpAmb}</tpAmb><xServ>CONSULTAR</xServ><chNFe>${key}</chNFe></consSitNFe></nfeDadosMsg></soap12:Body></soap12:Envelope>`

  const res = await postSoap12({
    endpoint: SEFAZ_EVENT_ENDPOINTS[params.environment].consultaProtocolo,
    soapBody,
    pfxBuffer: params.pfxBuffer,
    passphrase: params.passphrase,
  })

  const protMatch = res.raw.match(/<protNFe[\s\S]*?<\/protNFe>/)
  const protNFeXml = protMatch?.[0]
  const cStat = res.raw.match(/<cStat>([^<]+)<\/cStat>/)?.[1]
  const xMotivo = res.raw.match(/<xMotivo>([^<]+)<\/xMotivo>/)?.[1]
  const protocolNumber = protNFeXml?.match(/<nProt>([^<]+)<\/nProt>/)?.[1]
  const dhRecbto = protNFeXml?.match(/<dhRecbto>([^<]+)<\/dhRecbto>/)?.[1]

  return {
    found: cStat === '100' || cStat === '101' || cStat === '150' || cStat === '151',
    authorized: cStat === '100' || cStat === '150',
    cancelled: cStat === '101' || cStat === '151',
    httpStatus: res.httpStatus,
    cStat,
    xMotivo,
    protocolNumber,
    dhRecbto,
    protNFeXml,
    latencyMs: res.latencyMs,
  }
}

/**
 * Validação legal obrigatória da Carta de Correção Eletrônica (Ajuste SINIEF 07/05):
 * CC-e NÃO pode alterar valores, alíquotas, base de cálculo, destinatário ou data de emissão.
 */
export function validateCartaCorrecaoText(texto: string): { valid: boolean; reason?: string } {
  const clean = (texto || '').trim()
  if (clean.length < 15 || clean.length > 1000) {
    return { valid: false, reason: 'Texto da Carta de Correção deve ter entre 15 e 1000 caracteres.' }
  }
  const forbiddenPatterns = [
    /\b(valor\s+da\s+nota|valor\s+total|al[ií]quota|base\s+de\s+c[aá]lculo|alterar\s+pre[çc]o|mudar\s+cnpj|mudar\s+cpf|alterar\s+destinat[aá]rio|data\s+de\s+emiss[aã]o)\b/i,
  ]
  for (const re of forbiddenPatterns) {
    if (re.test(clean)) {
      return {
        valid: false,
        reason: 'Carta de Correção proibida por lei (Ajuste SINIEF 07/05): não pode alterar valores, alíquotas, base de cálculo, destinatário ou data de emissão.',
      }
    }
  }
  return { valid: true }
}

function signEventoXml(eventoXml: string, creds: ExtractedA1Credentials): string {
  const clean = minify(eventoXml)
  const idMatch = clean.match(/<infEvento[^>]+Id="([^"]+)"/)
  if (!idMatch?.[1]) throw new Error('Atributo Id não encontrado em <infEvento>.')

  const sig = new SignedXml({
    privateKey: creds.privateKeyPem,
    publicCert: creds.certificatePem,
    signatureAlgorithm: 'http://www.w3.org/2000/09/xmldsig#rsa-sha1',
    canonicalizationAlgorithm: 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    getKeyInfoContent: () =>
      `<X509Data><X509Certificate>${creds.certificateBase64Clean}</X509Certificate></X509Data>`,
  })

  sig.addReference({
    xpath: `//*[local-name(.)='infEvento']`,
    transforms: [
      'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
      'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    ],
    digestAlgorithm: 'http://www.w3.org/2000/09/xmldsig#sha1',
    uri: `#${idMatch[1]}`,
  })

  sig.computeSignature(clean, {
    location: { reference: `//*[local-name(.)='infEvento']`, action: 'after' },
  })
  return minify(sig.getSignedXml())
}

export async function sendCancelamentoNfe(params: {
  environment: SefazEnvironment
  emitterCnpj: string
  accessKey: string
  protocolNumber: string
  justificativa: string
  pfxBuffer: Buffer
  passphrase: string
  a1: ExtractedA1Credentials
}) {
  const just = (params.justificativa || '').trim()
  if (just.length < 15) {
    throw new Error('Justificativa de cancelamento deve ter no mínimo 15 caracteres.')
  }
  const tpAmb = params.environment === 'producao' ? '1' : '2'
  const cnpj = params.emitterCnpj.replace(/\D/g, '').padStart(14, '0')
  const key = params.accessKey.replace(/\D/g, '')
  const eventId = `ID110111${key}01`
  const dhEvento = formatSaoPauloIso()

  const unsignedEvento = `<evento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><infEvento Id="${eventId}"><cOrgao>35</cOrgao><tpAmb>${tpAmb}</tpAmb><CNPJ>${cnpj}</CNPJ><chNFe>${key}</chNFe><dhEvento>${dhEvento}</dhEvento><tpEvento>110111</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>Cancelamento</descEvento><nProt>${params.protocolNumber}</nProt><xJust>${just}</xJust></detEvento></infEvento></evento>`
  const signedEvento = signEventoXml(unsignedEvento, params.a1)
  const soapBody = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4"><envEvento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><idLote>1</idLote>${signedEvento}</envEvento></nfeDadosMsg></soap12:Body></soap12:Envelope>`

  const res = await postSoap12({
    endpoint: SEFAZ_EVENT_ENDPOINTS[params.environment].recepcaoEvento,
    soapBody,
    pfxBuffer: params.pfxBuffer,
    passphrase: params.passphrase,
  })

  const retEvento = res.raw.match(/<retEvento[\s\S]*?<\/retEvento>/)?.[0] || res.raw
  const cStat = retEvento.match(/<cStat>([^<]+)<\/cStat>/)?.[1]
  const xMotivo = retEvento.match(/<xMotivo>([^<]+)<\/xMotivo>/)?.[1]
  const nProt = retEvento.match(/<nProt>([^<]+)<\/nProt>/)?.[1]

  return {
    ok: cStat === '135' || cStat === '155',
    cStat,
    xMotivo,
    protocolNumber: nProt,
    latencyMs: res.latencyMs,
    raw: res.raw.slice(0, 800),
  }
}

function signTagXml(xml: string, tagName: string, creds: ExtractedA1Credentials): string {
  const clean = minify(xml)
  const idMatch = clean.match(new RegExp(`<${tagName}[^>]+Id="([^"]+)"`))
  if (!idMatch?.[1]) throw new Error(`Atributo Id ausente em <${tagName}>.`)

  const sig = new SignedXml({
    privateKey: creds.privateKeyPem,
    publicCert: creds.certificatePem,
    signatureAlgorithm: 'http://www.w3.org/2000/09/xmldsig#rsa-sha1',
    canonicalizationAlgorithm: 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    getKeyInfoContent: () =>
      `<X509Data><X509Certificate>${creds.certificateBase64Clean}</X509Certificate></X509Data>`,
  })

  sig.addReference({
    xpath: `//*[local-name(.)='${tagName}']`,
    transforms: [
      'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
      'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    ],
    digestAlgorithm: 'http://www.w3.org/2000/09/xmldsig#sha1',
    uri: `#${idMatch[1]}`,
  })

  sig.computeSignature(clean, {
    location: { reference: `//*[local-name(.)='${tagName}']`, action: 'after' },
  })
  return minify(sig.getSignedXml())
}

export type InutilizacaoResolution =
  | 'sefaz_homologated_102'
  | 'service_disabled_998_dispensed_sinief_40_2026'
  | 'sefaz_rejected'

/**
 * Inutilização de faixa de numeração NF-e (NFeInutilizacao4).
 *
 * FUNDAMENTAÇÃO LEGAL ATUALIZADA (SEFAZ-SP):
 *  - Ajuste SINIEF 40/2026 (NF-e, modelo 55)
 *  - Ajuste SINIEF 38/2026 (NFC-e, modelo 65)
 *  - Nota Técnica 2023.002 v1.02
 *
 * Desde 01/11/2026, a SEFAZ-SP dispensou o pedido de inutilização de numeração
 * e o WebService NFeInutilizacao4 retorna `cStat 998 — Rejeição: Serviço Desativado`.
 *
 * REGRA ESTRITA DE GOVERNANÇA:
 *  - `cStat 998` NUNCA é registrado como inutilização autorizada pela SEFAZ (`sefazAuthorized: false`).
 *  - Apenas `cStat 102` com `nProt` representa homologação oficial pela SEFAZ.
 *  - Quebras de sequência sob dispensa legal (Ajuste SINIEF 40/2026) são rastreadas
 *    separadamente no log de auditoria interna (`sequence_gap_dispensed_sp`), sem protocolo fictício.
 */
export async function sendInutilizacaoNfe(params: {
  environment: SefazEnvironment
  emitterCnpj: string
  ano2Digitos?: string
  serie: number
  numeroInicial: number
  numeroFinal: number
  justificativa: string
  pfxBuffer: Buffer
  passphrase: string
  a1: ExtractedA1Credentials
}) {
  const just = (params.justificativa || '').trim()
  if (just.length < 15) {
    throw new Error('Justificativa de inutilização deve ter no mínimo 15 caracteres.')
  }
  const tpAmb = params.environment === 'producao' ? '1' : '2'
  const cnpj = params.emitterCnpj.replace(/\D/g, '').padStart(14, '0')
  const ano = (params.ano2Digitos || String(new Date().getFullYear()).slice(-2)).padStart(2, '0')
  const seriePad = String(params.serie).padStart(3, '0')
  const nIniPad = String(params.numeroInicial).padStart(9, '0')
  const nFinPad = String(params.numeroFinal).padStart(9, '0')
  const inutId = `ID35${ano}${cnpj}55${seriePad}${nIniPad}${nFinPad}`

  const nfeNs = 'http://www.portalfiscal.inf.br/nfe'
  const wsdlNs = `${nfeNs}/wsdl/NFeInutilizacao4`
  const unsignedInut = `<inutNFe xmlns="${nfeNs}" versao="4.00"><infInut Id="${inutId}"><tpAmb>${tpAmb}</tpAmb><xServ>INUTILIZAR</xServ><cUF>35</cUF><ano>${ano}</ano><CNPJ>${cnpj}</CNPJ><mod>55</mod><serie>${params.serie}</serie><nNFIni>${params.numeroInicial}</nNFIni><nNFFin>${params.numeroFinal}</nNFFin><xJust>${just}</xJust></infInut></inutNFe>`
  const signedInut = signTagXml(unsignedInut, 'infInut', params.a1)
  const soapEnv = 'http://www.w3.org/2003/05/soap-envelope'
  const soapBody = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="${soapEnv}"><soap12:Body><nfeDadosMsg xmlns="${wsdlNs}">${signedInut}</nfeDadosMsg></soap12:Body></soap12:Envelope>`

  const res = await postSoap12({
    endpoint: SEFAZ_EVENT_ENDPOINTS[params.environment].inutilizacao,
    soapBody,
    pfxBuffer: params.pfxBuffer,
    passphrase: params.passphrase,
  })

  const cStat = res.raw.match(/<cStat>([^<]+)<\/cStat>/)?.[1]
  const xMotivo = res.raw.match(/<xMotivo>([^<]+)<\/xMotivo>/)?.[1]
  const nProt = res.raw.match(/<nProt>([^<]+)<\/nProt>/)?.[1]

  const sefazAuthorized = cStat === '102' && Boolean(nProt)
  const resolution: InutilizacaoResolution = sefazAuthorized
    ? 'sefaz_homologated_102'
    : cStat === '998'
      ? 'service_disabled_998_dispensed_sinief_40_2026'
      : 'sefaz_rejected'

  return {
    ok: sefazAuthorized,
    sefazAuthorized,
    resolution,
    legalBasis: 'Ajuste SINIEF 40/2026 (NF-e) · Ajuste SINIEF 38/2026 (NFC-e) · NT 2023.002 v1.02',
    cStat,
    xMotivo,
    protocolNumber: sefazAuthorized ? nProt : undefined,
    latencyMs: res.latencyMs,
    raw: res.raw.slice(0, 800),
  }
}
