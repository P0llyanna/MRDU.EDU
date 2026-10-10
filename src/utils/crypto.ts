/**
 * Secure password hashing and verification using the standard Web Crypto API (SubtleCrypto).
 * Uses PBKDF2 with SHA-256 and 100,000 iterations with a cryptographically secure random 16-byte salt.
 * Ensures passwords are never stored, logged, or transmitted in plain text.
 */

function bufToHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function hexToBuf(hex: string): Uint8Array {
  const cleanHex = hex.trim()
  const bytes = new Uint8Array(cleanHex.length / 2)
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes[i / 2] = parseInt(cleanHex.substring(i, i + 2), 16)
  }
  return bytes
}

const ITERATIONS = 100000
const KEY_LENGTH_BITS = 256

/**
 * Hashes a plain-text password using PBKDF2-SHA256 with a unique random 16-byte salt.
 */
export async function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  if (!password || password.length < 6) {
    throw new Error('Password must be at least 6 characters long.')
  }

  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : window.crypto
  if (!cryptoObj || !cryptoObj.subtle) {
    throw new Error('Web Crypto API is not supported in this runtime environment.')
  }

  const saltBytes = cryptoObj.getRandomValues(new Uint8Array(16))
  const encoder = new TextEncoder()
  const passwordKey = await cryptoObj.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  )

  const derivedBits = await cryptoObj.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    passwordKey,
    KEY_LENGTH_BITS
  )

  return {
    hash: bufToHex(derivedBits),
    salt: bufToHex(saltBytes),
  }
}

/**
 * Verifies a plain-text password against a stored PBKDF2 hash and salt.
 */
export async function verifyPassword(
  password: string,
  storedHash: string,
  storedSalt: string
): Promise<boolean> {
  if (!password || !storedHash || !storedSalt) {
    return false
  }

  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : window.crypto
  if (!cryptoObj || !cryptoObj.subtle) {
    throw new Error('Web Crypto API is not supported in this runtime environment.')
  }

  try {
    const saltBytes = hexToBuf(storedSalt)
    const encoder = new TextEncoder()
    const passwordKey = await cryptoObj.subtle.importKey(
      'raw',
      encoder.encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    )

    const derivedBits = await cryptoObj.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes as Uint8Array<ArrayBuffer>,
        iterations: ITERATIONS,
        hash: 'SHA-256',
      },
      passwordKey,
      KEY_LENGTH_BITS
    )

    const derivedHex = bufToHex(derivedBits)
    // Constant time length check and character comparison
    if (derivedHex.length !== storedHash.length) {
      return false
    }

    let mismatch = 0
    for (let i = 0; i < derivedHex.length; i++) {
      mismatch |= derivedHex.charCodeAt(i) ^ storedHash.charCodeAt(i)
    }

    return mismatch === 0
  } catch (err) {
    console.error('Password verification error:', err)
    return false
  }
}
