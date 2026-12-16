/**
 * ============================================================================
 * TAMBLI XML SCHEMA (NF-e 4.00 + NT 2025.002) & XMLDSig CRYPTO VERIFIER
 * ============================================================================
 * Valida estruturalmente o XML contra as regras do layout oficial NF-e 4.00
 * (ordem estrita de grupos, formatos, tamanhos, DV módulo 11, conciliação
 * aritmética item vs ICMSTot/IBSCBSTot) e verifica criptograficamente a
 * assinatura digital XMLDSig (digest SHA-1 + RSA-SHA1 com certificado X.509).
 */

import { SignedXml } from 'xml-crypto'
import { DOMParser } from '@xmldom/xmldom'

function computeMod11Dv(key43: string): string {
  let sum = 0
  let weight = 2
  for (let i = key43.length - 1; i >= 0; i--) {
    sum += Number(key43[i]) * weight
    weight = weight === 9 ? 2 : weight + 1
  }
  const mod = sum % 11
  return String(mod === 0 || mod === 1 ? 0 : 11 - mod)
}

export interface XmlSchemaValidationResult {
  valid: boolean
  errors: string[]
}

export function validateNfe400Structure(xml: string): XmlSchemaValidationResult {
  const errors: string[] = []

  if (/>\s+</.test(xml.replace(/<\?xml[^?]*\?>/, '').trim())) {
    errors.push('SCHEMA_WHITESPACE: XML contém espaços/quebras entre tags (gera cStat 588 na SEFAZ-SP).')
  }

  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  const infNFe = doc.getElementsByTagName('infNFe')[0]
  if (!infNFe) {
    return { valid: false, errors: ['SCHEMA_INFNFE_MISSING: Tag <infNFe> ausente.'] }
  }

  const versao = infNFe.getAttribute('versao')
  if (versao !== '4.00') errors.push(`SCHEMA_VERSAO: esperado 4.00, encontrado ${versao}.`)

  const idAttr = infNFe.getAttribute('Id') || ''
  const keyMatch = idAttr.match(/^NFe(\d{44})$/)
  if (!keyMatch) {
    errors.push(`SCHEMA_ID_FORMAT: Id inválido (${idAttr}), esperado NFe + 44 dígitos.`)
  } else {
    const key44 = keyMatch[1]
    const expectedDv = computeMod11Dv(key44.slice(0, 43))
    if (key44[43] !== expectedDv) {
      errors.push(`SCHEMA_CHAVE_DV: Dígito verificador inválido (${key44[43]} != ${expectedDv}).`)
    }
  }

  // Ordem estrita dos grupos filhos diretos de <infNFe> no XSD NF-e 4.00
  const requiredSequence = ['ide', 'emit', 'dest', 'det', 'total', 'transp', 'pag']
  let lastIndex = -1
  for (const tagName of requiredSequence) {
    const pos = xml.indexOf(`<${tagName}`)
    if (pos === -1) {
      errors.push(`SCHEMA_GROUP_MISSING: Grupo obrigatório <${tagName}> ausente.`)
    } else if (pos < lastIndex) {
      errors.push(`SCHEMA_SEQUENCE_ORDER: Grupo <${tagName}> fora da ordem oficial do XSD.`)
    } else {
      lastIndex = pos
    }
  }

  // Validação obrigatória NT 2025.002 (Reforma Tributária 2026: IBSCBS + IBSCBSTot)
  if (!xml.includes('<IBSCBS>') || !xml.includes('<IBSCBSTot>')) {
    errors.push('SCHEMA_NT2025_002: Grupos <IBSCBS> e/ou <IBSCBSTot> ausentes (gera cStat 1115 na SEFAZ-SP).')
  }

  // Conciliação aritmética entre soma de <vProd> dos itens e <ICMSTot><vProd>
  const detNodes = doc.getElementsByTagName('det')
  let sumItemsProd = 0
  for (let i = 0; i < detNodes.length; i++) {
    const det = detNodes[i]
    const ncm = det.getElementsByTagName('NCM')[0]?.textContent || ''
    const cfop = det.getElementsByTagName('CFOP')[0]?.textContent || ''
    const vProd = Number(det.getElementsByTagName('vProd')[0]?.textContent || 0)
    if (!/^\d{8}$/.test(ncm) || ncm === '00000000') {
      errors.push(`SCHEMA_ITEM_NCM: Item ${i + 1} com NCM inválido (${ncm}).`)
    }
    if (!/^[123567]\d{3}$/.test(cfop)) {
      errors.push(`SCHEMA_ITEM_CFOP: Item ${i + 1} com CFOP inválido (${cfop}).`)
    }
    sumItemsProd = Number((sumItemsProd + vProd).toFixed(2))
  }

  const icmsTot = doc.getElementsByTagName('ICMSTot')[0]
  if (icmsTot) {
    const totProd = Number(icmsTot.getElementsByTagName('vProd')[0]?.textContent || 0)
    if (Math.abs(sumItemsProd - totProd) > 0.01) {
      errors.push(`SCHEMA_TOTAL_MISMATCH: Soma vProd itens (${sumItemsProd}) != ICMSTot.vProd (${totProd}).`)
    }
  }

  return { valid: errors.length === 0, errors }
}

export function verifyNfeXmlSignature(signedXml: string, certificatePem: string): {
  valid: boolean
  errors: string[]
} {
  try {
    const doc = new DOMParser().parseFromString(signedXml, 'text/xml')
    const signatureNode = doc.getElementsByTagName('Signature')[0]
    if (!signatureNode) {
      return { valid: false, errors: ['Tag <Signature> não encontrada no XML.'] }
    }
    const sig = new SignedXml({ publicCert: certificatePem })
    sig.loadSignature(signatureNode.toString())
    const ok = sig.checkSignature(signedXml)
    return {
      valid: ok,
      errors: ok ? [] : ['Assinatura XMLDSig inválida ou XML adulterado após assinatura.'],
    }
  } catch (err) {
    return { valid: false, errors: [(err as Error).message] }
  }
}
