import crypto from 'crypto'
import getDb from './db'

export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 128
export const RESET_TOKEN_TTL_MINUTES = 30

/**
 * Validates password strength requirements.
 * Returns null if valid, or a user-facing error message if invalid.
 */
export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== 'string') {
    return 'Password is required.'
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Password must be at most ${PASSWORD_MAX_LENGTH} characters long.`
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one letter and one number.'
  }
  return null
}

/**
 * Computes SHA-256 hex hash of a raw reset token so raw tokens are never stored in SQLite.
 */
export function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex')
}

/**
 * Generates a cryptographically strong, easy-to-read temporary password (no ambiguous O/0/I/l/1).
 */
export function generateTemporaryPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnopqrstuvwxyz'
  const digits = '23456789'
  const symbols = '!@#$%&*'
  const all = upper + lower + digits

  const pick = (charset: string) => charset[crypto.randomInt(0, charset.length)]

  const chars = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(lower),
    pick(digits),
    pick(digits),
    pick(digits),
    pick(symbols),
    pick(all),
    pick(all),
    pick(all),
  ]

  // Fisher-Yates shuffle using crypto.randomInt
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }

  return chars.join('')
}

/**
 * Creates a single-use password reset token for the specified user,
 * invalidating any previous unused tokens for that user.
 */
export function createPasswordResetToken(
  userId: number,
  createdBy: string = 'self',
  ttlMinutes: number = RESET_TOKEN_TTL_MINUTES
): { rawToken: string; expiresAt: string } {
  const db = getDb()
  const rawToken = crypto.randomBytes(32).toString('hex')
  const tokenHash = hashResetToken(rawToken)
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString()

  // Invalidate any prior unused tokens for this user
  db.prepare(
    `UPDATE password_reset_tokens SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL`
  ).run(userId)

  // Insert new hashed token
  db.prepare(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_by) VALUES (?, ?, ?, ?)`
  ).run(userId, tokenHash, expiresAt, createdBy)

  return { rawToken, expiresAt }
}

export interface VerifiedResetToken {
  tokenId: number
  userId: number
  username: string
  displayName: string
  expiresAt: string
}

/**
 * Verifies a raw reset token against hashed, active, unexpired records in SQLite.
 */
export function verifyPasswordResetToken(rawToken: string): VerifiedResetToken | null {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.length < 32) {
    return null
  }

  const db = getDb()
  const tokenHash = hashResetToken(rawToken.trim())

  const row = db
    .prepare(
      `SELECT t.id AS tokenId, t.user_id AS userId, t.expires_at AS expiresAt,
              u.username, u.display_name AS displayName, u.active
       FROM password_reset_tokens t
       JOIN users u ON u.id = t.user_id
       WHERE t.token_hash = ? AND t.used_at IS NULL`
    )
    .get(tokenHash) as (VerifiedResetToken & { active: number }) | undefined

  if (!row || row.active !== 1) return null

  const expiresMs = Date.parse(row.expiresAt)
  if (Number.isNaN(expiresMs) || expiresMs <= Date.now()) {
    return null
  }

  return {
    tokenId: row.tokenId,
    userId: row.userId,
    username: row.username,
    displayName: row.displayName || row.username,
    expiresAt: row.expiresAt,
  }
}

/**
 * Marks all active reset tokens for a user as consumed.
 */
export function invalidateUserResetTokens(userId: number): void {
  const db = getDb()
  db.prepare(
    `UPDATE password_reset_tokens SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL`
  ).run(userId)
}

/**
 * Simple in-memory sliding-window rate limiter for public password reset endpoints.
 */
const rateLimitStore = new Map<string, number[]>()

export function checkPasswordResetRateLimit(
  key: string,
  maxRequests: number = 5,
  windowMs: number = 15 * 60 * 1000
): boolean {
  const now = Date.now()
  const cutoff = now - windowMs
  const timestamps = (rateLimitStore.get(key) || []).filter((ts) => ts > cutoff)

  if (timestamps.length >= maxRequests) {
    rateLimitStore.set(key, timestamps)
    return false
  }

  timestamps.push(now)
  rateLimitStore.set(key, timestamps)

  // Periodically prune stale keys so memory stays bounded
  if (rateLimitStore.size > 500) {
    for (const [k, vals] of rateLimitStore.entries()) {
      const fresh = vals.filter((ts) => ts > cutoff)
      if (fresh.length === 0) rateLimitStore.delete(k)
      else rateLimitStore.set(k, fresh)
    }
  }

  return true
}
