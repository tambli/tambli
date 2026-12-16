/**
 * ============================================================================
 * TAMBLI FISCAL SIGNER & TRANSMITTER — XMLDSig + NFeAutorizacao4 (SEFAZ-SP)
 * ============================================================================
 * Extrai chave privada e certificado X.509 do .pfx (A1), assina <infNFe>
 * conforme Manual de Orientação do Contribuinte (MOC NF-e 4.00) e transmite
 * via SOAP 1.2 + mTLS para NFeAutorizacao4 (indSinc=1).
 */

import https from 'node:https'
import forge from 'node-forge'
import { SignedXml } from 'xml-crypto'

export type SefazEnvironment = 'homologacao' | 'producao'

const SEFAZ_SP_AUTORIZACAO_ENDPOINTS: Record<SefazEnvironment, string> = {
  homologacao: 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nfeautorizacao4.asmx',
  producao: 'https://nfe.fazenda.sp.gov.br/ws/nfeautorizacao4.asmx',
}

export interface ExtractedA1Credentials {
  privateKeyPem: string
  certificatePem: string
  certificateBase64Clean: string
  subjectCn?: string
  validTo?: string
}

/**
 * Extrai chave privada PEM e certificado X.509 de um arquivo .pfx (PKCS#12).
 */
export function extractA1FromPfx(pfxBuffer: Buffer, passphrase: string): ExtractedA1Credentials {
  const p12Der = forge.util.createBuffer(pfxBuffer.toString('binary'))
  const p12Asn1 = forge.asn1.fromDer(p12Der)
  const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, passphrase)

  const keyBags = p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })
  const keyBag =
    keyBags[forge.pki.oids.pkcs8ShroudedKeyBag]?.[0] ||
    p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag]?.[0]

  if (!keyBag?.key) {
    throw new Error('Chave privada não encontrada no certificado A1 (.pfx).')
  }

  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })
  const certBag = certBags[forge.pki.oids.certBag]?.[0]
  if (!certBag?.cert) {
    throw new Error('Certificado X.509 não encontrado no arquivo .pfx.')
  }

  const privateKeyPem = forge.pki.privateKeyToPem(keyBag.key)
  const certificatePem = forge.pki.certificateToPem(certBag.cert)
  const certificateBase64Clean = certificatePem
    .replace(/-----BEGIN CERTIFICATE-----/g, '')
    .replace(/-----END CERTIFICATE-----/g, '')
    .replace(/\s+/g, '')

  const cnAttr = certBag.cert.subject.getField('CN')
  return {
    privateKeyPem,
    certificatePem,
    certificateBase64Clean,
    subjectCn: cnAttr?.value ? String(cnAttr.value) : undefined,
    validTo: certBag.cert.validity?.notAfter?.toISOString(),
  }
}

/**
 * Remove espaços e quebras de linha entre tags (exigência SEFAZ-SP: evita cStat 588).
 */
export function minifyXml(xml: string): string {
  return xml
    .replace(/<\?xml[^?]*\?>/g, '')
    .replace(/>\s+</g, '><')
    .trim()
}

/**
 * Assina a tag <infNFe> com XMLDSig (RSA-SHA1 + Enveloped + C14N) exigida pela SEFAZ.
 */
export function signNfeXml(unsignedNfeXml: string, creds: ExtractedA1Credentials): string {
  const cleanXml = minifyXml(unsignedNfeXml)
  const idMatch = cleanXml.match(/<infNFe[^>]+Id="([^"]+)"/)
  if (!idMatch?.[1]) {
    throw new Error('Atributo Id não encontrado na tag <infNFe>.')
  }
  const infNfeId = idMatch[1]

  const sig = new SignedXml({
    privateKey: creds.privateKeyPem,
    publicCert: creds.certificatePem,
    signatureAlgorithm: 'http://www.w3.org/2000/09/xmldsig#rsa-sha1',
    canonicalizationAlgorithm: 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    getKeyInfoContent: () =>
      `<X509Data><X509Certificate>${creds.certificateBase64Clean}</X509Certificate></X509Data>`,
  })

  sig.addReference({
    xpath: `//*[local-name(.)='infNFe']`,
    transforms: [
      'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
      'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    ],
    digestAlgorithm: 'http://www.w3.org/2000/09/xmldsig#sha1',
    uri: `#${infNfeId}`,
  })

  sig.computeSignature(cleanXml, {
    location: { reference: `//*[local-name(.)='infNFe']`, action: 'after' },
  })

  return minifyXml(sig.getSignedXml())
}

export interface SefazAuthorizationResponse {
  ok: boolean
  httpStatus: number
  cStat?: string
  xMotivo?: string
  protocolNumber?: string
  dhRecbto?: string
  digVal?: string
  protNFeXml?: string
  nfeProcXml?: string
  latencyMs: number
  raw?: string
}

/**
 * Transmite uma NF-e assinada para NFeAutorizacao4 (SEFAZ-SP, indSinc=1) via SOAP 1.2 + mTLS.
 */
export async function transmitNfeAutorizacao4(params: {
  environment: SefazEnvironment
  signedNfeXml: string
  pfxBuffer: Buffer
  passphrase: string
  idLote?: string
}): Promise<SefazAuthorizationResponse> {
  const endpoint = SEFAZ_SP_AUTORIZACAO_ENDPOINTS[params.environment]
  const idLote = (params.idLote || String(Date.now()).slice(-15)).replace(/\D/g, '')
  const cleanSignedNfe = minifyXml(params.signedNfeXml)

  const soapBody = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeAutorizacao4"><enviNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><idLote>${idLote}</idLote><indSinc>1</indSinc>${cleanSignedNfe}</enviNFe></nfeDadosMsg></soap12:Body></soap12:Envelope>`

  const startedAt = Date.now()
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint)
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
          'Content-Length': Buffer.byteLength(soapBody),
        },
        timeout: 25000,
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf-8')
          const protMatch = raw.match(/<protNFe[\s\S]*?<\/protNFe>/)
          const protNFeXml = protMatch?.[0]

          // Se houver protNFe, prioriza o cStat/xMotivo do protocolo (ex: 100 Autorizado)
          const targetXml = protNFeXml || raw
          const cStat = targetXml.match(/<cStat>([^<]+)<\/cStat>/)?.[1]
          const xMotivo = targetXml.match(/<xMotivo>([^<]+)<\/xMotivo>/)?.[1]
          const protocolNumber = protNFeXml?.match(/<nProt>([^<]+)<\/nProt>/)?.[1]
          const dhRecbto = protNFeXml?.match(/<dhRecbto>([^<]+)<\/dhRecbto>/)?.[1]
          const digVal = protNFeXml?.match(/<digVal>([^<]+)<\/digVal>/)?.[1]

          const authorized = (res.statusCode || 500) < 400 && cStat === '100' && Boolean(protocolNumber)
          const nfeProcXml =
            authorized && protNFeXml
              ? `<?xml version="1.0" encoding="UTF-8"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">${cleanSignedNfe}${protNFeXml}</nfeProc>`
              : undefined

          resolve({
            ok: authorized,
            httpStatus: res.statusCode || 500,
            cStat,
            xMotivo,
            protocolNumber,
            dhRecbto,
            digVal,
            protNFeXml,
            nfeProcXml,
            latencyMs: Date.now() - startedAt,
            raw: raw.slice(0, 1200),
          })
        })
      }
    )
    req.on('error', (err) => reject(err))
    req.on('timeout', () => req.destroy(new Error('Timeout na transmissão NFeAutorizacao4 (SEFAZ-SP)')))
    req.write(soapBody)
    req.end()
  })
}
