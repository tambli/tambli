/**
 * ============================================================================
 * TAMBLI DANFE PDF GENERATOR (100% FIEL AO XML AUTORIZADO)
 * ============================================================================
 * Gera o DANFE em PDF lendo exclusivamente as tags do XML autorizado (nfeProc/NFe).
 * Nunca reconstrói valores a partir do pedido original para evitar divergências.
 */

import PDFDocument from 'pdfkit'
import JsBarcode from 'jsbarcode'

function tag(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${name}[^>]*>([^<]*)</${name}>`))
  return m?.[1]?.trim() || ''
}

function block(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))
  return m?.[1] || ''
}

function formatKey(key: string): string {
  return key.replace(/\D/g, '').replace(/(.{4})/g, '$1 ').trim()
}

function formatMoney(v: string | number): string {
  if (v === '' || v === null || v === undefined) return ''
  const n = Number(v || 0)
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export interface ParsedDanfeData {
  tpAmb: string
  tpNF: string
  nNF: string
  serie: string
  dhEmi: string
  natOp: string
  accessKey: string
  protocolNumber: string
  dhRecbto: string
  emit: { nome: string; cnpj: string; ie: string; crt: string; endereco: string }
  dest: { nome: string; doc: string; endereco: string; bairro: string; cep: string; municipio: string; uf: string; ie: string }
  totals: {
    vBC: string; vICMS: string; vBCST: string; vST: string; vProd: string
    vFrete: string; vDesc: string; vIPI: string; vPIS: string; vCOFINS: string
    vIBS: string; vIBSUF: string; vIBSMun: string; vCBS: string; vIS: string; vNF: string
    vIBSMono: string; vCBSMono: string; vIBSMonoReten: string; vCBSMonoReten: string
  }
  transport: { modFrete: string; nome: string; placa: string; uf: string; doc: string; volumes: string; pesoBruto: string; pesoLiquido: string }
  payments: Array<{ type: string; value: string }>
  infCpl: string
  infAdFisco: string
  items: Array<{
    cProd: string; xProd: string; ncm: string; cst: string; cfop: string
    uCom: string; qCom: string; vUnCom: string; vProd: string
    cClassTrib: string; vBCIBSCBS: string; pIBSUF: string; vIBSUF: string
    pIBSMun: string; vIBSMun: string; pCBS: string; vCBS: string
    vBCIS: string; pIS: string; vIS: string
  }>
}

export function parseNfeXmlForDanfe(xml: string): ParsedDanfeData {
  const ide = block(xml, 'ide')
  const emit = block(xml, 'emit')
  const enderEmit = block(emit, 'enderEmit')
  const dest = block(xml, 'dest')
  const enderDest = block(dest, 'enderDest')
  const icmsTot = block(xml, 'ICMSTot')
  const ibsCbsTot = block(xml, 'IBSCBSTot')
  const infProt = block(xml, 'infProt')

  const idAttr = xml.match(/<infNFe[^>]+Id="NFe(\d{44})"/)?.[1] || tag(infProt, 'chNFe')

  const items: ParsedDanfeData['items'] = []
  const detMatches = xml.matchAll(/<det[^>]*>([\s\S]*?)<\/det>/g)
  for (const m of detMatches) {
    const det = m[1]
    const prod = block(det, 'prod')
    const icms = block(det, 'ICMS')
    const ibsCbs = block(det, 'IBSCBS')
    const gIbsCbs = block(ibsCbs, 'gIBSCBS')
    const is = block(det, 'IS')
    const cst = tag(icms, 'CST') || tag(icms, 'CSOSN') || '-'
    items.push({
      cProd: tag(prod, 'cProd'),
      xProd: tag(prod, 'xProd'),
      ncm: tag(prod, 'NCM'),
      cst,
      cfop: tag(prod, 'CFOP'),
      uCom: tag(prod, 'uCom'),
      qCom: tag(prod, 'qCom'),
      vUnCom: tag(prod, 'vUnCom'),
      vProd: tag(prod, 'vProd'),
      cClassTrib: tag(ibsCbs, 'cClassTrib'),
      vBCIBSCBS: tag(gIbsCbs, 'vBC'),
      pIBSUF: tag(block(block(gIbsCbs, 'gIBSUF'), 'gRed'), 'pAliqEfet') || tag(block(gIbsCbs, 'gIBSUF'), 'pIBSUF'),
      vIBSUF: tag(block(gIbsCbs, 'gIBSUF'), 'vIBSUF'),
      pIBSMun: tag(block(block(gIbsCbs, 'gIBSMun'), 'gRed'), 'pAliqEfet') || tag(block(gIbsCbs, 'gIBSMun'), 'pIBSMun'),
      vIBSMun: tag(block(gIbsCbs, 'gIBSMun'), 'vIBSMun'),
      pCBS: tag(block(block(gIbsCbs, 'gCBS'), 'gRed'), 'pAliqEfet') || tag(block(gIbsCbs, 'gCBS'), 'pCBS'),
      vCBS: tag(block(gIbsCbs, 'gCBS'), 'vCBS'),
      vBCIS: tag(is, 'vBCIS'),
      pIS: tag(is, 'pIS'),
      vIS: tag(is, 'vIS'),
    })
  }

  return {
    tpAmb: tag(ide, 'tpAmb') || '2',
    tpNF: tag(ide, 'tpNF'),
    nNF: tag(ide, 'nNF'),
    serie: tag(ide, 'serie'),
    dhEmi: tag(ide, 'dhEmi'),
    natOp: tag(ide, 'natOp'),
    accessKey: idAttr,
    protocolNumber: tag(infProt, 'nProt'),
    dhRecbto: tag(infProt, 'dhRecbto'),
    emit: {
      nome: tag(emit, 'xNome'),
      cnpj: tag(emit, 'CNPJ'),
      ie: tag(emit, 'IE'),
      crt: tag(emit, 'CRT'),
      endereco: `${tag(enderEmit, 'xLgr')}, ${tag(enderEmit, 'nro')}${tag(enderEmit, 'xCpl') ? ` - ${tag(enderEmit, 'xCpl')}` : ''} - ${tag(enderEmit, 'xBairro')} - ${tag(enderEmit, 'xMun')}/${tag(enderEmit, 'UF')} CEP ${tag(enderEmit, 'CEP')}`,
    },
    dest: {
      nome: tag(dest, 'xNome'),
      doc: tag(dest, 'CPF') || tag(dest, 'CNPJ'),
      endereco: `${tag(enderDest, 'xLgr')}, ${tag(enderDest, 'nro')} - ${tag(enderDest, 'xBairro')} - ${tag(enderDest, 'xMun')}/${tag(enderDest, 'UF')}`,
      bairro: tag(enderDest, 'xBairro'),
      cep: tag(enderDest, 'CEP'),
      municipio: tag(enderDest, 'xMun'),
      uf: tag(enderDest, 'UF'),
      ie: tag(dest, 'IE'),
    },
    totals: {
      vBC: tag(icmsTot, 'vBC'),
      vICMS: tag(icmsTot, 'vICMS'),
      vBCST: tag(icmsTot, 'vBCST'),
      vST: tag(icmsTot, 'vST'),
      vProd: tag(icmsTot, 'vProd'),
      vFrete: tag(icmsTot, 'vFrete'),
      vDesc: tag(icmsTot, 'vDesc'),
      vIPI: tag(icmsTot, 'vIPI'),
      vPIS: tag(icmsTot, 'vPIS'),
      vCOFINS: tag(icmsTot, 'vCOFINS'),
      vIBS: tag(ibsCbsTot, 'vIBS'),
      vIBSUF: tag(ibsCbsTot, 'vIBSUF'),
      vIBSMun: tag(ibsCbsTot, 'vIBSMun'),
      vCBS: tag(ibsCbsTot, 'vCBS'),
      vIS: tag(block(xml, 'ISTot'), 'vIS'),
      vIBSMono: tag(ibsCbsTot, 'vIBSMono'),
      vCBSMono: tag(ibsCbsTot, 'vCBSMono'),
      vIBSMonoReten: tag(ibsCbsTot, 'vIBSMonoReten'),
      vCBSMonoReten: tag(ibsCbsTot, 'vCBSMonoReten'),
      vNF: tag(icmsTot, 'vNF'),
    },
    transport: {
      modFrete: tag(block(xml, 'transp'), 'modFrete'),
      nome: tag(block(block(xml, 'transp'), 'transporta'), 'xNome'),
      placa: tag(block(block(xml, 'transp'), 'veicTransp'), 'placa'),
      uf: tag(block(block(xml, 'transp'), 'veicTransp'), 'UF'),
      doc: tag(block(block(xml, 'transp'), 'transporta'), 'CNPJ') || tag(block(block(xml, 'transp'), 'transporta'), 'CPF'),
      volumes: tag(block(block(xml, 'transp'), 'vol'), 'qVol'),
      pesoBruto: tag(block(block(xml, 'transp'), 'vol'), 'pesoB'),
      pesoLiquido: tag(block(block(xml, 'transp'), 'vol'), 'pesoL'),
    },
    payments: Array.from(xml.matchAll(/<detPag[^>]*>([\s\S]*?)<\/detPag>/g), (match) => ({
      type: tag(match[1], 'tPag'),
      value: tag(match[1], 'vPag'),
    })),
    infCpl: tag(block(xml, 'infAdic'), 'infCpl'),
    infAdFisco: tag(block(xml, 'infAdic'), 'infAdFisco'),
    items,
  }
}

export async function generateDanfePdfBuffer(authorizedXml: string): Promise<Buffer> {
  const data = parseNfeXmlForDanfe(authorizedXml)
  const isHomologacao = data.tpAmb === '2'

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 0, bufferPages: true })
    const chunks: Buffer[] = []
    doc.on('data', (c) => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    const ink = '#111827'
    const line = '#4b5563'
    const left = 28
    const width = 539
    const field = (x: number, y: number, w: number, h: number, label: string, value: string, valueSize = 8) => {
      doc.lineWidth(0.55).rect(x, y, w, h).stroke(line)
      doc.fillColor(ink).font('Helvetica-Bold').fontSize(6.4).text(label, x + 4, y + 3, { width: w - 8, height: 9 })
      doc.font('Helvetica').fontSize(valueSize).text(value || ' ', x + 4, y + 13, { width: w - 8, height: h - 15, ellipsis: true })
    }
    const title = (label: string, y: number) => doc.fillColor(ink).font('Helvetica-Bold').fontSize(7.5).text(label, left, y, { width })
    const watermark = () => {
      if (!isHomologacao) return
      doc.save().rotate(-30, { origin: [300, 420] })
      doc.fillColor('#e4e7eb').font('Helvetica-Bold').fontSize(33)
        .text('SEM VALOR FISCAL - HOMOLOGAÇÃO', 36, 395, { width: 530, align: 'center' })
      doc.restore()
    }
    const drawBarcode = (key: string, x: number, y: number, w: number, h: number) => {
      if (!/^\d{44}$/.test(key)) return
      const target: { encodings?: Array<{ data: string }> } = {}
      JsBarcode(target, key, { format: 'CODE128', displayValue: false })
      const bits = target.encodings?.map((e) => e.data).join('') || ''
      const bar = w / bits.length
      doc.fillColor('#111827')
      for (let i = 0; i < bits.length; i++) if (bits[i] === '1') doc.rect(x + i * bar, y, bar + 0.1, h).fill()
    }
    const drawIdentity = (first: boolean) => {
      if (first) {
        field(left, 28, 420, 34, 'RECEBEMOS DE ' + data.emit.nome + ' OS PRODUTOS/SERVIÇOS CONSTANTES DA NF-e INDICADA AO LADO', 'DATA DO RECEBIMENTO: ____________________    ASSINATURA DO RECEBEDOR: ____________________', 6.5)
        field(448, 28, 119, 34, 'NF-e', `Nº ${data.nNF}   SÉRIE ${data.serie}`, 8)
      }
      const top = first ? 70 : 28
      field(left, top, 254, 101, 'IDENTIFICAÇÃO DO EMITENTE', `${data.emit.nome}\n${data.emit.endereco}`, 9)
      field(282, top, 109, 101, 'DANFE', `Documento Auxiliar da Nota Fiscal Eletrônica\n\n${data.tpNF === '0' ? '0 - ENTRADA' : '1 - SAÍDA'}\nNº ${data.nNF}  SÉRIE ${data.serie}`, 8)
      field(391, top, 176, 101, 'CHAVE DE ACESSO', formatKey(data.accessKey), 7.5)
      drawBarcode(data.accessKey, 403, top + 48, 152, 28)
      doc.fillColor(ink).font('Helvetica').fontSize(6.2).text('Consulta de autenticidade: www.nfe.fazenda.gov.br/portal', 398, top + 81, { width: 162, align: 'center' })
      field(left, top + 101, 270, 30, 'NATUREZA DA OPERAÇÃO', data.natOp)
      field(298, top + 101, 269, 30, 'PROTOCOLO DE AUTORIZAÇÃO DE USO', `${data.protocolNumber} ${data.dhRecbto}`)
      field(left, top + 131, 180, 27, 'INSCRIÇÃO ESTADUAL', data.emit.ie)
      field(208, top + 131, 179, 27, 'CNPJ', data.emit.cnpj)
      field(387, top + 131, 180, 27, 'CÓDIGO DO REGIME TRIBUTÁRIO', data.emit.crt)
      return top + 166
    }

    watermark()
    let y = drawIdentity(true)
    title('DESTINATÁRIO / REMETENTE', y)
    y += 12
    field(left, y, 310, 31, 'NOME / RAZÃO SOCIAL', data.dest.nome)
    field(338, y, 115, 31, 'CNPJ / CPF', data.dest.doc)
    field(453, y, 114, 31, 'DATA DE EMISSÃO', data.dhEmi)
    y += 31
    field(left, y, 310, 36, 'ENDEREÇO', data.dest.endereco, 7.5)
    field(338, y, 115, 36, 'CEP', data.dest.cep)
    field(453, y, 114, 36, 'UF / INSCRIÇÃO ESTADUAL', `${data.dest.uf}  ${data.dest.ie}`)
    y += 43
    title('CÁLCULO DO IMPOSTO', y)
    y += 12
    const taxFields = [
      ['BASE CÁLC. ICMS', data.totals.vBC], ['VALOR ICMS', data.totals.vICMS], ['BASE CÁLC. ICMS ST', data.totals.vBCST], ['VALOR ICMS ST', data.totals.vST],
      ['VALOR DOS PRODUTOS', data.totals.vProd], ['VALOR DO FRETE', data.totals.vFrete], ['DESCONTO', data.totals.vDesc], ['VALOR DO IPI', data.totals.vIPI],
      ['VALOR PIS', data.totals.vPIS], ['VALOR COFINS', data.totals.vCOFINS], ['VALOR TOTAL DA NOTA', data.totals.vNF],
    ]
    const taxW = width / 4
    taxFields.forEach(([label, value], i) => field(left + (i % 4) * taxW, y + Math.floor(i / 4) * 27, taxW, 27, label, formatMoney(value)))
    y += 86
    const hasNewTaxes = /<(IBSCBSTot|ISTot)[ >]/.test(authorizedXml)
    if (hasNewTaxes) {
      title('TOTAL DO IBS / CBS / IS', y)
      y += 12
      const reform = [
        ['VALOR DA CBS', data.totals.vCBS], ['VALOR DO IBS UF', data.totals.vIBSUF],
        ['VALOR DO IBS MUNICÍPIO', data.totals.vIBSMun], ['VALOR DO IS', data.totals.vIS],
        ['IBS MONOFÁSICO', data.totals.vIBSMono], ['CBS MONOFÁSICA', data.totals.vCBSMono],
        ['IBS MONO. RETENÇÃO', data.totals.vIBSMonoReten], ['CBS MONO. RETENÇÃO', data.totals.vCBSMonoReten],
      ]
      reform.forEach(([label, value], i) => field(left + (i % 4) * taxW, y + Math.floor(i / 4) * 27, taxW, 27, label, formatMoney(value)))
      y += 61
    }
    title('TRANSPORTADOR / VOLUMES TRANSPORTADOS', y)
    y += 12
    field(left, y, 250, 28, 'RAZÃO SOCIAL', data.transport.nome)
    field(278, y, 94, 28, 'FRETE POR CONTA', data.transport.modFrete)
    field(372, y, 90, 28, 'PLACA / UF', `${data.transport.placa} ${data.transport.uf}`)
    field(462, y, 105, 28, 'CNPJ / CPF', data.transport.doc)
    y += 28
    field(left, y, 180, 27, 'QUANTIDADE DE VOLUMES', data.transport.volumes)
    field(208, y, 179, 27, 'PESO BRUTO', data.transport.pesoBruto)
    field(387, y, 180, 27, 'PESO LÍQUIDO', data.transport.pesoLiquido)
    y += 36

    const itemHeader = () => {
      title('DADOS DOS PRODUTOS / SERVIÇOS', y)
      y += 12
      const headers = ['CÓD.', 'DESCRIÇÃO', 'NCM', 'CST', 'CFOP', 'UN', 'QTD', 'V. UNIT.', 'V. TOTAL']
      const x = [left, 80, 280, 326, 354, 387, 414, 452, 509]
      const w = [52, 200, 46, 28, 33, 27, 38, 57, 58]
      headers.forEach((header, i) => field(x[i], y, w[i], 19, header, ''))
      y += 19
    }
    itemHeader()
    for (const item of data.items) {
      const hasItemReformTaxes = Boolean(item.cClassTrib || item.vIS)
      if (y + (hasItemReformTaxes ? 62 : 26) > 744) {
        doc.addPage()
        watermark()
        y = drawIdentity(false) + 12
        itemHeader()
      }
      const cells = [item.cProd, item.xProd, item.ncm, item.cst, item.cfop, item.uCom, item.qCom, formatMoney(item.vUnCom), formatMoney(item.vProd)]
      const x = [left, 80, 280, 326, 354, 387, 414, 452, 509]
      const w = [52, 200, 46, 28, 33, 27, 38, 57, 58]
      cells.forEach((value, i) => {
        doc.lineWidth(0.4).rect(x[i], y, w[i], 26).stroke(line)
        doc.fillColor(ink).font('Helvetica').fontSize(7).text(value, x[i] + 3, y + 4, { width: w[i] - 6, height: 19, ellipsis: true })
      })
      y += 26
      if (hasItemReformTaxes) {
        doc.lineWidth(0.4).rect(left, y, width, item.vIS ? 36 : 20).stroke(line)
        doc.fillColor(ink).font('Helvetica').fontSize(6.4).text(
          `IBS/CBS · Class. ${item.cClassTrib} · BC ${formatMoney(item.vBCIBSCBS)} · IBS UF ${item.pIBSUF}% / ${formatMoney(item.vIBSUF)} · IBS Mun. ${item.pIBSMun}% / ${formatMoney(item.vIBSMun)} · CBS ${item.pCBS}% / ${formatMoney(item.vCBS)}`,
          left + 4, y + 6, { width: width - 8, height: 12, ellipsis: true }
        )
        if (item.vIS) {
          doc.font('Helvetica').fontSize(6.4).text(
            `IS · BC ${formatMoney(item.vBCIS)} · Alíquota ${item.pIS}% · Valor ${formatMoney(item.vIS)}`,
            left + 4, y + 22, { width: width - 8, height: 12, ellipsis: true }
          )
        }
        y += item.vIS ? 36 : 20
      }
    }
    if (y > 700) {
      doc.addPage()
      watermark()
      y = drawIdentity(false) + 14
    }
    if (data.payments.length) {
      title('PAGAMENTO', y + 8)
      y += 20
      const paymentText = data.payments.map((payment) => `Meio ${payment.type}: R$ ${formatMoney(payment.value)}`).join('   ·   ')
      field(left, y, width, 28, 'FORMAS DE PAGAMENTO INFORMADAS NO XML', paymentText)
      y += 35
    }
    if (y > 714) {
      doc.addPage()
      watermark()
      y = drawIdentity(false) + 14
    }
    title('DADOS ADICIONAIS', y + 8)
    y += 20
    field(left, y, width, Math.min(78, 786 - y), 'INFORMAÇÕES COMPLEMENTARES / RESERVADO AO FISCO', [data.infCpl, data.infAdFisco].filter(Boolean).join(' | '), 7.5)

    const pages = doc.bufferedPageRange().count
    for (let page = 0; page < pages; page++) {
      doc.switchToPage(page)
      const top = page === 0 ? 70 : 28
      doc.fillColor(ink).font('Helvetica-Bold').fontSize(7).text(`FOLHA ${page + 1}/${pages}`, 292, top + 84, { width: 90, align: 'center' })
      doc.font('Helvetica').fontSize(6.5).text('DANFE gerado a partir do XML autorizado', left, 804, { width, align: 'center' })
    }

    doc.end()
  })
}
