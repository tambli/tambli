/**
 * ============================================================================
 * TAMBLI FISCAL — CRIPTOGRAFIA EM NÍVEL DE APLICAÇÃO (AES-256-GCM) PARA A1
 * ============================================================================
 * Garante que o Certificado Digital A1 (.pfx) e sua senha sejam cifrados no
 * servidor antes de irem para o banco, usando chave exclusiva do ambiente
 * (ENCRYPTION_KEY), que nunca é armazenada no banco de dados.
 */

import crypto from 'node:crypto'

const ALGO = 'aes-256-gcm'
const PREFIX = 'enc:v1:'

function getMasterKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY || ''
  if (!raw || raw.length < 16) {
    throw new Error('ENCRYPTION_KEY não configurada no ambiente do servidor.')
  }
  return crypto.createHash('sha256').update(raw).digest()
}

export function isEncryptedSecret(value: string): boolean {
  return typeof value === 'string' && value.startsWith(PREFIX)
}

export function encryptFiscalSecret(plainText: string): string {
  if (!plainText) return ''
  const key = getMasterKey()
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv(ALGO, key, iv)
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`
}

export function decryptFiscalSecret(stored: string): string {
  if (!stored) return ''
  if (!isEncryptedSecret(stored)) {
    // Compatibilidade com segredo legado ainda não migrado
    return stored
  }
  const parts = stored.slice(PREFIX.length).split(':')
  if (parts.length !== 3) throw new Error('Formato de segredo fiscal inválido.')
  const [ivB64, tagB64, dataB64] = parts
  const key = getMasterKey()
  const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(ivB64, 'base64'))
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'))
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ])
  return decrypted.toString('utf8')
}
