import { randomBytes, pbkdf2Sync, timingSafeEqual } from 'node:crypto'

/**
 * Validate that a passkey consists strictly of 4 to 6 numeric digits (0-9).
 */
export const validatePasskeyFormat = (passkey: unknown): boolean => {
  if (typeof passkey !== 'string' && typeof passkey !== 'number') return false
  const str = String(passkey).trim()
  return /^\d{4,6}$/.test(str)
}

/**
 * Securely hash a numeric passkey using PBKDF2 with a random salt.
 */
export const hashPasskey = (passkey: string): string => {
  const cleanPasskey = String(passkey).trim()
  const salt = randomBytes(16).toString('hex')
  const iterations = 10000
  const keyLength = 32
  const digest = 'sha256'
  const derivedKey = pbkdf2Sync(cleanPasskey, salt, iterations, keyLength, digest)
  return `pbkdf2:${iterations}:${salt}:${derivedKey.toString('hex')}`
}

/**
 * Verify a submitted passkey against a stored passkey representation.
 * Supports both PBKDF2-hashed passkeys and legacy/direct matches.
 */
export const verifyPasskey = (passkey: string, storedHash: string | null | undefined): boolean => {
  if (!storedHash || typeof storedHash !== 'string') return false
  const cleanPasskey = String(passkey).trim()

  if (storedHash.startsWith('pbkdf2:')) {
    const parts = storedHash.split(':')
    if (parts.length !== 4) return false
    const iterations = parseInt(parts[1], 10)
    const salt = parts[2]
    const expectedHex = parts[3]
    if (!iterations || !salt || !expectedHex) return false

    const derivedKey = pbkdf2Sync(cleanPasskey, salt, iterations, 32, 'sha256')
    const expectedBuf = Buffer.from(expectedHex, 'hex')
    if (derivedKey.length !== expectedBuf.length) return false
    return timingSafeEqual(derivedKey, expectedBuf)
  }

  // Graceful fallback for direct/plain comparison in test fixtures
  const expectedBuf = Buffer.from(storedHash)
  const actualBuf = Buffer.from(cleanPasskey)
  if (expectedBuf.length !== actualBuf.length) return false
  return timingSafeEqual(expectedBuf, actualBuf)
}
