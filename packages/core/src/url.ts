// Validation (SLUG_REGEX) accepts _ and - for user-provided slugs; generation (SLUG_ALPHABET) is base62-only.
const SLUG_REGEX = /^[0-9A-Za-z_-]{1,64}$/
const SLUG_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

export const SLUG_RESERVED = new Set(['favicon.ico', 'robots.txt', '_', ''])

export const generateSlug = (len = 6): string => {
  const bytes = new Uint8Array(len)
  crypto.getRandomValues(bytes)
  let out = ''
  for (let i = 0; i < len; i++) {
    out += SLUG_ALPHABET[bytes[i] % SLUG_ALPHABET.length]
  }
  return out
}

export const isValidSlug = (slug: string): boolean => {
  return SLUG_REGEX.test(slug)
}

export const isReservedSlug = (slug: string): boolean => {
  return SLUG_RESERVED.has(slug.toLowerCase())
}
