// Consulta cadastral pública de terceiros, atualizada em 28/10/2026:
// https://empresite.com/br/empresa/tambli-comercio
// Conferir com o comprovante oficial do CNPJ antes de liberar produção.
// Credenciais fiscais cadastradas no servidor têm precedência, exceto o endereço antigo identificado abaixo.
export const DEFAULT_FISCAL_EMITTER_ADDRESS = {
  logradouro: 'Alameda Rio Negro',
  numero: '1030',
  complemento: 'COND STADIUM ESCR 206',
  bairro: 'Alphaville Centro Industrial e Empresarial',
  municipio: 'Barueri',
  cMun: '3505708',
  cep: '06454000',
} as const

export function resolveFiscalEmitterAddress(credentials: Record<string, unknown>) {
  const street = String(credentials.logradouro || '').trim()
  const cep = String(credentials.cep || '').replace(/\D/g, '')
  const isLegacyAddress = /vitorino\s+calegare/i.test(street) || cep === '06412270'
  const source = isLegacyAddress ? {} : credentials

  return {
    logradouro: String(source.logradouro || DEFAULT_FISCAL_EMITTER_ADDRESS.logradouro),
    numero: String(source.numero || DEFAULT_FISCAL_EMITTER_ADDRESS.numero),
    complemento: String(source.complemento || DEFAULT_FISCAL_EMITTER_ADDRESS.complemento),
    bairro: String(source.bairro || DEFAULT_FISCAL_EMITTER_ADDRESS.bairro),
    municipio: String(source.municipio || DEFAULT_FISCAL_EMITTER_ADDRESS.municipio),
    cMun: String(source.cMun || DEFAULT_FISCAL_EMITTER_ADDRESS.cMun),
    cep: String(source.cep || DEFAULT_FISCAL_EMITTER_ADDRESS.cep),
  }
}
