import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { nagadConfig } from './config'

/**
 * Saved Nagad tokens are encrypted at rest with AES-256-GCM. The key is derived from
 * NAGAD_TOKEN_ENCRYPTION_KEY and the purpose below, so a database copy alone cannot charge anyone.
 * Keep that secret stable: tokens saved with one key cannot be read with another.
 */
const PURPOSE = 'Quizard.NagadToken.v1'
const VERSION = 'v1'

const derivedKey = (secret = nagadConfig().tokenEncryptionKey) => {
  if (secret.length < 32) throw new Error('NAGAD_TOKEN_ENCRYPTION_KEY must be set to a random string of at least 32 characters.')
  return createHash('sha256').update(`${PURPOSE}\u0000${secret}`).digest()
}

export const protectToken = (plain: string, secret?: string) => {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', derivedKey(secret), iv)
  cipher.setAAD(Buffer.from(PURPOSE))
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return [VERSION, iv.toString('base64'), cipher.getAuthTag().toString('base64'), body.toString('base64')].join('.')
}

export const unprotectToken = (protectedToken: string, secret?: string) => {
  const [version, iv, tag, body] = String(protectedToken).split('.')
  if (version !== VERSION || !iv || !tag || !body) throw new Error('Saved Nagad token has an unknown format.')
  const decipher = createDecipheriv('aes-256-gcm', derivedKey(secret), Buffer.from(iv, 'base64'))
  decipher.setAAD(Buffer.from(PURPOSE))
  decipher.setAuthTag(Buffer.from(tag, 'base64'))
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8')
}
