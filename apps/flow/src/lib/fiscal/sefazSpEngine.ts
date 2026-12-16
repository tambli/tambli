/**
 * ============================================================================
 * TAMBLI FISCAL ENGINE — EMISSOR PRÓPRIO NF-e 4.00 (SEFAZ-SP DIRETO)
 * ============================================================================
 * Comunicação direta com os WebServices oficiais da SEFAZ São Paulo (cUF 35)
 * via SOAP 1.2 + mTLS (Certificado Digital A1 .pfx) — R$ 0/mês de mensalidade.
 *
 * Município padrão: Barueri / SP (IBGE 3505708).
 * Uso exclusivo server-side (Node.js / apps/flow). O certificado A1 nunca
 * trafega ou é armazenado no frontend.
 */

import https from 'node:https'

export type SefazEnvironment = 'homologacao' | 'producao'

export const MARKETPLACE_INTERMEDIARIES: Record<string, { indIntermed: '0' | '1'; cnpj?: string; idCadIntTran?: string }> = {
  site: { indIntermed: '0' },
  mercadolivre: { indIntermed: '1', cnpj: '03007331000141', idCadIntTran: 'mercadolivre.com.br' },
  shopee: { indIntermed: '1', cnpj: '35635824000112', idCadIntTran: 'shopee.com.br' },
  magalu: { indIntermed: '1', cnpj: '47960950000121', idCadIntTran: 'magazineluiza.com.br' },
  shein: { indIntermed: '1', cnpj: '44916298000127', idCadIntTran: 'shein.com' },
}

export function resolveCfopForSp(recipientUf: string, hasSt = false, isReturn = false): string {
  const isSp = (recipientUf || 'SP').toUpperCase() === 'SP'
  if (isReturn) return isSp ? '1202' : '2202'
  if (hasSt) return isSp ? '5405' : '6404'
  return isSp ? '5102' : '6102'
}

export const SEFAZ_SP_CONFIG = {
  uf: 'SP',
  cUF: '35',
  defaultCity: 'Barueri',
  defaultCityIbge: '3505708',
  endpoints: {
    homologacao: {
      statusServico: 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nfestatusservico4.asmx',
      autorizacao: 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nfeautorizacao4.asmx',
      consultaProtocolo: 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nfeconsultaprotocolo4.asmx',
      recepcaoEvento: 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nferecepcaoevento4.asmx',
    },
    producao: {
      statusServico: 'https://nfe.fazenda.sp.gov.br/ws/nfestatusservico4.asmx',
      autorizacao: 'https://nfe.fazenda.sp.gov.br/ws/nfeautorizacao4.asmx',
      consultaProtocolo: 'https://nfe.fazenda.sp.gov.br/ws/nfeconsultaprotocolo4.asmx',
      recepcaoEvento: 'https://nfe.fazenda.sp.gov.br/ws/nferecepcaoevento4.asmx',
    },
  },
} as const

export interface NfeEmitterConfig {
  cnpj: string
  ie: string
  razaoSocial: string
  nomeFantasia?: string
  crt: '1' | '2' | '3' // 1 = Simples Nacional
  logradouro: string
  numero: string
  complemento?: string
  bairro: string
  municipio?: string
  cMun?: string
  uf?: string
  cep: string
  serie: number
  environment: SefazEnvironment
}

export interface NfeRecipient {
  nome: string
  cpfCnpj: string
  email?: string
  logradouro: string
  numero: string
  bairro: string
  municipio: string
  cMun: string
  uf: string
  cep: string
}

export interface NfeItemInput {
  codigo: string
  descricao: string
  ncm: string
  cest?: string
  cfop: string
  unidade?: string
  quantidade: number
  valorUnitario: number
  origin?: string
  cstIcms?: string
  csosn?: string
  baseCalculoIcms?: number
  icmsRatePct?: number
  icmsAmount?: number
  destInternalRatePct?: number
  difalAmount?: number
  fcpRatePct?: number
  fcpAmount?: number
  monofasico?: boolean
  pisRatePct?: number
  pisAmount?: number
  cofinsRatePct?: number
  cofinsAmount?: number
}

export interface NfeBuildInput {
  emitter: NfeEmitterConfig
  recipient: NfeRecipient
  items: NfeItemInput[]
  numeroNota: number
  naturezaOperacao?: string
  valorFrete?: number
  valorDesconto?: number
  finNFe?: '1' | '4'
  refNFe?: string
  indPres?: '0' | '1' | '2' | '9'
  channel?: string
}

function onlyDigits(v: string): string {
  return String(v || '').replace(/\D/g, '')
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * Calcula o Dígito Verificador (módulo 11) da chave de acesso de 43 dígitos.
 */
export function computeNfeAccessKeyDv(key43: string): string {
  const digits = onlyDigits(key43)
  let sum = 0
  let weight = 2
  for (let i = digits.length - 1; i >= 0; i--) {
    sum += Number(digits[i]) * weight
    weight = weight === 9 ? 2 : weight + 1
  }
  const mod = sum % 11
  const dv = mod === 0 || mod === 1 ? 0 : 11 - mod
  return String(dv)
}

/**
 * Monta a Chave de Acesso oficial NF-e de 44 dígitos.
 */
export function buildNfeAccessKey(params: {
  cUF?: string
  date?: Date
  cnpj: string
  modelo?: string
  serie: number
  numero: number
  tpEmis?: string
  cNF?: string
}): { accessKey: string; cNF: string; cDV: string } {
  const now = params.date || new Date()
  const aamm = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}`
  const cUF = params.cUF || SEFAZ_SP_CONFIG.cUF
  const cnpj = onlyDigits(params.cnpj).padStart(14, '0')
  const mod = params.modelo || '55'
  const serie = String(params.serie).padStart(3, '0')
  const nNF = String(params.numero).padStart(9, '0')
  const tpEmis = params.tpEmis || '1'
  const cNF = (params.cNF || String(Math.floor(10000000 + Math.random() * 89999999))).slice(0, 8)

  const key43 = `${cUF}${aamm}${cnpj}${mod}${serie}${nNF}${tpEmis}${cNF}`
  const cDV = computeNfeAccessKeyDv(key43)
  return { accessKey: `${key43}${cDV}`, cNF, cDV }
}

function formatSaoPauloIso(date: Date): string {
  // Converte para America/Sao_Paulo (-03:00) no formato YYYY-MM-DDTHH:mm:ss-03:00
  const spMs = date.getTime() - 3 * 60 * 60 * 1000
  const sp = new Date(spMs)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${sp.getUTCFullYear()}-${pad(sp.getUTCMonth() + 1)}-${pad(sp.getUTCDate())}T${pad(sp.getUTCHours())}:${pad(sp.getUTCMinutes())}:${pad(sp.getUTCSeconds())}-03:00`
}

/**
 * Monta o XML NF-e 4.00 (não assinado, minificado) pronto para assinatura XMLDSig com A1.
 */
export function buildNfe400Xml(input: NfeBuildInput): { accessKey: string; xml: string; totalNota: number } {
  const now = new Date()
  const tpAmb = input.emitter.environment === 'producao' ? '1' : '2'
  const crt = input.emitter.crt || '3'
  const isNormal = crt === '3'
  const { accessKey, cNF, cDV } = buildNfeAccessKey({
    cUF: SEFAZ_SP_CONFIG.cUF,
    date: now,
    cnpj: input.emitter.cnpj,
    serie: input.emitter.serie,
    numero: input.numeroNota,
  })

  const dhEmi = formatSaoPauloIso(now)
  const cMunFG = input.emitter.cMun || SEFAZ_SP_CONFIG.defaultCityIbge
  const recipientDoc = onlyDigits(input.recipient.cpfCnpj)
  const recipientDocTag = recipientDoc.length === 14 ? `<CNPJ>${recipientDoc}</CNPJ>` : `<CPF>${recipientDoc.padStart(11, '0')}</CPF>`
  const destNome = tpAmb === '2'
    ? 'NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL'
    : escapeXml(input.recipient.nome)

  const finNFe = input.finNFe === '4' ? '4' : '1'
  const refKeyDigits = onlyDigits(input.refNFe || '')
  const firstCfop = onlyDigits(input.items[0]?.cfop || '5102')
  const tpNF = firstCfop.startsWith('1') || firstCfop.startsWith('2') ? '0' : '1'
  const idDest = (input.recipient.uf || 'SP').toUpperCase() === 'SP' ? '1' : '2'
  const indPres = input.indPres || (finNFe === '4' ? '9' : '1')
  const intermedCfg = input.channel ? MARKETPLACE_INTERMEDIARIES[input.channel] : undefined
  const needsIndIntermed = ['2', '3', '4', '9'].includes(indPres)
  const indIntermedVal = intermedCfg?.indIntermed || '0'
  const indIntermedXml = needsIndIntermed ? `<indIntermed>${indIntermedVal}</indIntermed>` : ''
  const nfRefXml = finNFe === '4' && refKeyDigits.length === 44 ? `<NFref><refNFe>${refKeyDigits}</refNFe></NFref>` : ''

  let vProdTotal = 0
  let vBcTotal = 0
  let vIcmsTotal = 0
  let vFcpUfDestTotal = 0
  let vIcmsUfDestTotal = 0
  let vPisTotal = 0
  let vCofinsTotal = 0
  let vBcIbsCbsTotal = 0
  let vIbsUfTotal = 0
  let vCbsTotal = 0

  const detXml = input.items
    .map((item, idx) => {
      const qCom = Math.max(0.0001, Number(item.quantidade) || 1)
      const vUnCom = Math.max(0.01, Number(item.valorUnitario) || 0.01)
      const vProd = Number((qCom * vUnCom).toFixed(2))
      vProdTotal = Number((vProdTotal + vProd).toFixed(2))
      const orig = onlyDigits(item.origin || '0').slice(0, 1) || '0'
      const cestDigits = onlyDigits(item.cest || '')
      const cestXml = cestDigits.length === 7 ? `<CEST>${cestDigits}</CEST>` : ''

      const xProd =
        tpAmb === '2' && idx === 0
          ? 'NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL'
          : escapeXml(item.descricao)

      // Reforma Tributária (NT 2025.002 — 2026): IBS UF 0.10% + CBS 0.90%
      const vIbsUf = Number(((vProd * 0.1) / 100).toFixed(2))
      const vCbs = Number(((vProd * 0.9) / 100).toFixed(2))
      vBcIbsCbsTotal = Number((vBcIbsCbsTotal + vProd).toFixed(2))
      vIbsUfTotal = Number((vIbsUfTotal + vIbsUf).toFixed(2))
      vCbsTotal = Number((vCbsTotal + vCbs).toFixed(2))
      const ibsCbsXml = `<IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib><gIBSCBS><vBC>${vProd.toFixed(2)}</vBC><gIBSUF><pIBSUF>0.1000</pIBSUF><vIBSUF>${vIbsUf.toFixed(2)}</vIBSUF></gIBSUF><gIBSMun><pIBSMun>0.0000</pIBSMun><vIBSMun>0.00</vIBSMun></gIBSMun><vIBS>${vIbsUf.toFixed(2)}</vIBS><gCBS><pCBS>0.9000</pCBS><vCBS>${vCbs.toFixed(2)}</vCBS></gCBS></gIBSCBS></IBSCBS>`

      let impostoXml: string
      if (isNormal) {
        const cstIcms = item.cstIcms || '00'
        let icmsGroupXml: string
        let difalGroupXml = ''

        if (cstIcms === '60') {
          icmsGroupXml = `<ICMS><ICMS60><orig>${orig}</orig><CST>60</CST><vBCSTRet>0.00</vBCSTRet><pST>0.00</pST><vICMSSubstituto>0.00</vICMSSubstituto><vICMSSTRet>0.00</vICMSSTRet></ICMS60></ICMS>`
        } else {
          const vBcItem = Number((item.baseCalculoIcms ?? vProd).toFixed(2))
          const pIcms = Number((item.icmsRatePct ?? (idDest === '1' ? 18.0 : 12.0)).toFixed(2))
          const vIcms = Number((item.icmsAmount ?? (vBcItem * pIcms) / 100).toFixed(2))
          vBcTotal = Number((vBcTotal + vBcItem).toFixed(2))
          vIcmsTotal = Number((vIcmsTotal + vIcms).toFixed(2))
          icmsGroupXml = `<ICMS><ICMS00><orig>${orig}</orig><CST>00</CST><modBC>3</modBC><vBC>${vBcItem.toFixed(2)}</vBC><pICMS>${pIcms.toFixed(2)}</pICMS><vICMS>${vIcms.toFixed(2)}</vICMS></ICMS00></ICMS>`

          if (idDest === '2' && finNFe === '1') {
            const pFcp = Number((item.fcpRatePct ?? 0).toFixed(4))
            const pDest = Number((item.destInternalRatePct ?? 18).toFixed(4))
            const vFcpDest = Number((item.fcpAmount ?? (vBcItem * pFcp) / 100).toFixed(2))
            const vDifalDest = Number((item.difalAmount ?? Math.max(0, (vBcItem * (pDest - pIcms)) / 100)).toFixed(2))
            vFcpUfDestTotal = Number((vFcpUfDestTotal + vFcpDest).toFixed(2))
            vIcmsUfDestTotal = Number((vIcmsUfDestTotal + vDifalDest).toFixed(2))
            difalGroupXml = `<ICMSUFDest><vBCUFDest>${vBcItem.toFixed(2)}</vBCUFDest><vBCFCPUFDest>${vBcItem.toFixed(2)}</vBCFCPUFDest><pFCPUFDest>${pFcp.toFixed(4)}</pFCPUFDest><pICMSUFDest>${pDest.toFixed(4)}</pICMSUFDest><pICMSInter>${pIcms.toFixed(2)}</pICMSInter><pICMSInterPart>100.00</pICMSInterPart><vFCPUFDest>${vFcpDest.toFixed(2)}</vFCPUFDest><vICMSUFDest>${vDifalDest.toFixed(2)}</vICMSUFDest><vICMSUFRemet>0.00</vICMSUFRemet></ICMSUFDest>`
          }
        }

        let pisXml: string
        let cofinsXml: string
        if (item.monofasico) {
          pisXml = `<PIS><PISNT><CST>04</CST></PISNT></PIS>`
          cofinsXml = `<COFINS><COFINSNT><CST>04</CST></COFINSNT></COFINS>`
        } else {
          const pPis = Number((item.pisRatePct ?? 0.65).toFixed(4))
          const pCofins = Number((item.cofinsRatePct ?? 3.0).toFixed(4))
          const vPis = Number((item.pisAmount ?? (vProd * pPis) / 100).toFixed(2))
          const vCofins = Number((item.cofinsAmount ?? (vProd * pCofins) / 100).toFixed(2))
          vPisTotal = Number((vPisTotal + vPis).toFixed(2))
          vCofinsTotal = Number((vCofinsTotal + vCofins).toFixed(2))
          pisXml = `<PIS><PISAliq><CST>01</CST><vBC>${vProd.toFixed(2)}</vBC><pPIS>${pPis.toFixed(4)}</pPIS><vPIS>${vPis.toFixed(2)}</vPIS></PISAliq></PIS>`
          cofinsXml = `<COFINS><COFINSAliq><CST>01</CST><vBC>${vProd.toFixed(2)}</vBC><pCOFINS>${pCofins.toFixed(4)}</pCOFINS><vCOFINS>${vCofins.toFixed(2)}</vCOFINS></COFINSAliq></COFINS>`
        }

        impostoXml = `<imposto>${icmsGroupXml}${pisXml}${cofinsXml}${difalGroupXml}${ibsCbsXml}</imposto>`
      } else {
        const csosn = item.csosn || '102'
        impostoXml = `<imposto><ICMS><ICMSSN102><orig>${orig}</orig><CSOSN>${csosn}</CSOSN></ICMSSN102></ICMS><PIS><PISOutr><CST>99</CST><vBC>0.00</vBC><pPIS>0.0000</pPIS><vPIS>0.00</vPIS></PISOutr></PIS><COFINS><COFINSOutr><CST>99</CST><vBC>0.00</vBC><pCOFINS>0.0000</pCOFINS><vCOFINS>0.00</vCOFINS></COFINSOutr></COFINS>${ibsCbsXml}</imposto>`
      }

      return `<det nItem="${idx + 1}"><prod><cProd>${escapeXml(item.codigo)}</cProd><cEAN>SEM GTIN</cEAN><xProd>${xProd}</xProd><NCM>${onlyDigits(item.ncm).padStart(8, '0').slice(0, 8)}</NCM>${cestXml}<CFOP>${onlyDigits(item.cfop).slice(0, 4) || '5102'}</CFOP><uCom>${escapeXml(item.unidade || 'UN')}</uCom><qCom>${qCom.toFixed(4)}</qCom><vUnCom>${vUnCom.toFixed(4)}</vUnCom><vProd>${vProd.toFixed(2)}</vProd><cEANTrib>SEM GTIN</cEANTrib><uTrib>${escapeXml(item.unidade || 'UN')}</uTrib><qTrib>${qCom.toFixed(4)}</qTrib><vUnTrib>${vUnCom.toFixed(4)}</vUnTrib><indTot>1</indTot></prod>${impostoXml}</det>`
    })
    .join('')

  const vFrete = Math.max(0, Number(input.valorFrete) || 0)
  const vDesc = Math.max(0, Number(input.valorDesconto) || 0)
  const vNF = Math.max(0, Number((vProdTotal + vFrete - vDesc).toFixed(2)))

  const difalTotXml =
    vFcpUfDestTotal > 0 || vIcmsUfDestTotal > 0
      ? `<vFCPUFDest>${vFcpUfDestTotal.toFixed(2)}</vFCPUFDest><vICMSUFDest>${vIcmsUfDestTotal.toFixed(2)}</vICMSUFDest><vICMSUFRemet>0.00</vICMSUFRemet>`
      : ''

  const ibsCbsTotXml = `<IBSCBSTot><vBCIBSCBS>${vBcIbsCbsTotal.toFixed(2)}</vBCIBSCBS><gIBS><gIBSUF><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSUF>${vIbsUfTotal.toFixed(2)}</vIBSUF></gIBSUF><gIBSMun><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSMun>0.00</vIBSMun></gIBSMun><vIBS>${vIbsUfTotal.toFixed(2)}</vIBS><vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus></gIBS><gCBS><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vCBS>${vCbsTotal.toFixed(2)}</vCBS><vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus></gCBS></IBSCBSTot>`

  const pagXml =
    finNFe === '4'
      ? `<pag><detPag><tPag>90</tPag><vPag>0.00</vPag></detPag></pag>`
      : `<pag><detPag><tPag>01</tPag><vPag>${vNF.toFixed(2)}</vPag></detPag></pag>`

  const infIntermedXml =
    needsIndIntermed && indIntermedVal === '1' && intermedCfg?.cnpj
      ? `<infIntermed><CNPJ>${onlyDigits(intermedCfg.cnpj)}</CNPJ><idCadIntTran>${escapeXml(intermedCfg.idCadIntTran || 'tambli')}</idCadIntTran></infIntermed>`
      : ''

  const xml = `<?xml version="1.0" encoding="UTF-8"?><NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe versao="4.00" Id="NFe${accessKey}"><ide><cUF>${SEFAZ_SP_CONFIG.cUF}</cUF><cNF>${cNF}</cNF><natOp>${escapeXml(input.naturezaOperacao || (finNFe === '4' ? 'DEVOLUCAO DE MERCADORIA' : 'VENDA DE MERCADORIA'))}</natOp><mod>55</mod><serie>${input.emitter.serie}</serie><nNF>${input.numeroNota}</nNF><dhEmi>${dhEmi}</dhEmi><tpNF>${tpNF}</tpNF><idDest>${idDest}</idDest><cMunFG>${cMunFG}</cMunFG><tpImp>1</tpImp><tpEmis>1</tpEmis><cDV>${cDV}</cDV><tpAmb>${tpAmb}</tpAmb><finNFe>${finNFe}</finNFe><indFinal>1</indFinal><indPres>${indPres}</indPres>${indIntermedXml}<procEmi>0</procEmi><verProc>TambliFiscal-1.0</verProc>${nfRefXml}</ide><emit><CNPJ>${onlyDigits(input.emitter.cnpj).padStart(14, '0')}</CNPJ><xNome>${escapeXml(input.emitter.razaoSocial)}</xNome>${input.emitter.nomeFantasia ? `<xFant>${escapeXml(input.emitter.nomeFantasia)}</xFant>` : ''}<enderEmit><xLgr>${escapeXml(input.emitter.logradouro)}</xLgr><nro>${escapeXml(input.emitter.numero || 'S/N')}</nro>${input.emitter.complemento ? `<xCpl>${escapeXml(input.emitter.complemento)}</xCpl>` : ''}<xBairro>${escapeXml(input.emitter.bairro)}</xBairro><cMun>${cMunFG}</cMun><xMun>${escapeXml(input.emitter.municipio || SEFAZ_SP_CONFIG.defaultCity)}</xMun><UF>SP</UF><CEP>${onlyDigits(input.emitter.cep).padStart(8, '0')}</CEP><cPais>1058</cPais><xPais>BRASIL</xPais></enderEmit><IE>${onlyDigits(input.emitter.ie)}</IE><CRT>${crt}</CRT></emit><dest>${recipientDocTag}<xNome>${destNome}</xNome><enderDest><xLgr>${escapeXml(input.recipient.logradouro)}</xLgr><nro>${escapeXml(input.recipient.numero || 'S/N')}</nro><xBairro>${escapeXml(input.recipient.bairro)}</xBairro><cMun>${onlyDigits(input.recipient.cMun || cMunFG)}</cMun><xMun>${escapeXml(input.recipient.municipio)}</xMun><UF>${escapeXml((input.recipient.uf || 'SP').toUpperCase())}</UF><CEP>${onlyDigits(input.recipient.cep).padStart(8, '0')}</CEP><cPais>1058</cPais><xPais>BRASIL</xPais></enderDest><indIEDest>9</indIEDest></dest>${detXml}<total><ICMSTot><vBC>${vBcTotal.toFixed(2)}</vBC><vICMS>${vIcmsTotal.toFixed(2)}</vICMS><vICMSDeson>0.00</vICMSDeson>${difalTotXml}<vFCP>0.00</vFCP><vBCST>0.00</vBCST><vST>0.00</vST><vFCPST>0.00</vFCPST><vFCPSTRet>0.00</vFCPSTRet><vProd>${vProdTotal.toFixed(2)}</vProd><vFrete>${vFrete.toFixed(2)}</vFrete><vSeg>0.00</vSeg><vDesc>${vDesc.toFixed(2)}</vDesc><vII>0.00</vII><vIPI>0.00</vIPI><vIPIDevol>0.00</vIPIDevol><vPIS>${vPisTotal.toFixed(2)}</vPIS><vCOFINS>${vCofinsTotal.toFixed(2)}</vCOFINS><vOutro>0.00</vOutro><vNF>${vNF.toFixed(2)}</vNF></ICMSTot>${ibsCbsTotXml}</total><transp><modFrete>9</modFrete></transp>${pagXml}${infIntermedXml}</infNFe></NFe>`

  return { accessKey, xml, totalNota: vNF }
}

/**
 * Testa a comunicação mTLS real com o WebService NFeStatusServico4 da SEFAZ-SP
 * utilizando o Certificado Digital A1 (.pfx em Buffer) + senha.
 */
export async function checkSefazSpStatus(params: {
  environment: SefazEnvironment
  pfxBuffer: Buffer
  passphrase: string
}): Promise<{ ok: boolean; httpStatus: number; cStat?: string; xMotivo?: string; latencyMs: number; raw?: string }> {
  const endpoint = SEFAZ_SP_CONFIG.endpoints[params.environment].statusServico
  const tpAmb = params.environment === 'producao' ? '1' : '2'
  // SEFAZ-SP rejeita (cStat 588) espaços/quebras de linha entre tags
  const soapBody = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeStatusServico4"><consStatServ xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><tpAmb>${tpAmb}</tpAmb><cUF>${SEFAZ_SP_CONFIG.cUF}</cUF><xServ>STATUS</xServ></consStatServ></nfeDadosMsg></soap12:Body></soap12:Envelope>`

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
        // SEFAZ-SP usa cadeia ICP-Brasil (não incluída por padrão no trust store do Node.js)
        rejectUnauthorized: false,
        headers: {
          'Content-Type': 'application/soap+xml; charset=utf-8',
          'Content-Length': Buffer.byteLength(soapBody),
        },
        timeout: 15000,
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf-8')
          const cStat = raw.match(/<cStat>([^<]+)<\/cStat>/)?.[1]
          const xMotivo = raw.match(/<xMotivo>([^<]+)<\/xMotivo>/)?.[1]
          resolve({
            ok: (res.statusCode || 500) < 400 && cStat === '107',
            httpStatus: res.statusCode || 500,
            cStat,
            xMotivo,
            latencyMs: Date.now() - startedAt,
            raw: raw.slice(0, 600),
          })
        })
      }
    )
    req.on('error', (err) => reject(err))
    req.on('timeout', () => {
      req.destroy(new Error('Timeout ao conectar na SEFAZ-SP'))
    })
    req.write(soapBody)
    req.end()
  })
}
