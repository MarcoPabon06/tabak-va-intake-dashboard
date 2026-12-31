import getDb from './db'

export type AuditCategory = 'SECURITY' | 'USER_MGMT' | 'DATA_DELETE' | 'DOCUMENTS' | 'BACKUP' | 'ADMIN'
export type AuditSeverity = 'INFO' | 'WARNING' | 'CRITICAL'

export interface AdminActivityParams {
  actorUsername: string
  actorName?: string | null
  actorRole?: string | null
  action: string
  category: AuditCategory
  targetType?: string | null
  targetId?: string | number | null
  details?: string | null
  severity?: AuditSeverity
}

/**
 * Records a sensitive administrative or security event into admin_activity_logs.
 * Never throws so auditing cannot disrupt primary user actions.
 */
export function recordAdminActivity(params: AdminActivityParams): void {
  try {
    const db = getDb()
    db.prepare(`
      INSERT INTO admin_activity_logs (
        actor_username, actor_name, actor_role, action, category, target_type, target_id, details, severity
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      params.actorUsername || 'system',
      params.actorName || null,
      params.actorRole || null,
      params.action,
      params.category || 'ADMIN',
      params.targetType || null,
      params.targetId !== undefined && params.targetId !== null ? String(params.targetId) : null,
      params.details || null,
      params.severity || 'INFO'
    )
  } catch (err: any) {
    console.warn('[audit] Failed to record admin activity:', err?.message)
  }
}

// ── Login Brute-Force Protection (Sliding Window Lockout) ──

interface AttemptBucket {
  timestamps: number[]
  lockedUntil: number
}

const LOGIN_WINDOW_MS = 15 * 60 * 1000 // 15 minutes
const LOCKOUT_DURATION_MS = 15 * 60 * 1000 // 15-minute cooldown
const MAX_USERNAME_ATTEMPTS = 8
const MAX_IP_ATTEMPTS = 20

const globalForLoginGuard = globalThis as unknown as {
  loginAttemptBuckets?: Map<string, AttemptBucket>
}

const attemptBuckets: Map<string, AttemptBucket> =
  globalForLoginGuard.loginAttemptBuckets ?? new Map<string, AttemptBucket>()

if (!globalForLoginGuard.loginAttemptBuckets) {
  globalForLoginGuard.loginAttemptBuckets = attemptBuckets
}

function pruneAndGet(key: string, now: number): AttemptBucket {
  const existing = attemptBuckets.get(key)
  if (!existing) {
    const fresh: AttemptBucket = { timestamps: [], lockedUntil: 0 }
    attemptBuckets.set(key, fresh)
    return fresh
  }
  const cutoff = now - LOGIN_WINDOW_MS
  existing.timestamps = existing.timestamps.filter((ts) => ts > cutoff)
  if (existing.lockedUntil <= now) {
    existing.lockedUntil = 0
  }
  return existing
}

export function checkLoginLockout(
  username: string,
  ip?: string
): { locked: boolean; remainingMinutes: number } {
  const now = Date.now()
  const normUser = username.trim().toLowerCase()
  const userBucket = pruneAndGet(`u:${normUser}`, now)

  if (userBucket.lockedUntil > now) {
    return {
      locked: true,
      remainingMinutes: Math.max(1, Math.ceil((userBucket.lockedUntil - now) / 60000)),
    }
  }

  if (ip && ip !== 'unknown') {
    const ipBucket = pruneAndGet(`ip:${ip}`, now)
    if (ipBucket.lockedUntil > now) {
      return {
        locked: true,
        remainingMinutes: Math.max(1, Math.ceil((ipBucket.lockedUntil - now) / 60000)),
      }
    }
  }

  return { locked: false, remainingMinutes: 0 }
}

export function recordFailedLogin(
  username: string,
  ip?: string
): { lockedNow: boolean; remainingMinutes: number; attempts: number } {
  const now = Date.now()
  const normUser = username.trim().toLowerCase()
  const userBucket = pruneAndGet(`u:${normUser}`, now)
  userBucket.timestamps.push(now)

  let lockedNow = false
  if (userBucket.timestamps.length >= MAX_USERNAME_ATTEMPTS && userBucket.lockedUntil <= now) {
    userBucket.lockedUntil = now + LOCKOUT_DURATION_MS
    lockedNow = true
    recordAdminActivity({
      actorUsername: normUser || 'unknown',
      actorRole: 'unauthenticated',
      action: 'LOGIN_LOCKOUT_TRIGGERED',
      category: 'SECURITY',
      targetType: 'user',
      targetId: normUser,
      details: `Account temporarily locked for 15 minutes after ${userBucket.timestamps.length} failed login attempts (IP: ${ip || 'unknown'}).`,
      severity: 'WARNING',
    })
  }

  if (ip && ip !== 'unknown') {
    const ipBucket = pruneAndGet(`ip:${ip}`, now)
    ipBucket.timestamps.push(now)
    if (ipBucket.timestamps.length >= MAX_IP_ATTEMPTS && ipBucket.lockedUntil <= now) {
      ipBucket.lockedUntil = now + LOCKOUT_DURATION_MS
      lockedNow = true
      recordAdminActivity({
        actorUsername: normUser || 'unknown',
        actorRole: 'unauthenticated',
        action: 'IP_LOGIN_LOCKOUT_TRIGGERED',
        category: 'SECURITY',
        targetType: 'ip',
        targetId: ip,
        details: `IP temporarily locked for 15 minutes after ${ipBucket.timestamps.length} failed login attempts.`,
        severity: 'CRITICAL',
      })
    }
  }

  // Keep memory bounded
  if (attemptBuckets.size > 1000) {
    const cutoff = now - LOGIN_WINDOW_MS
    for (const [k, b] of attemptBuckets.entries()) {
      if (b.lockedUntil <= now && b.timestamps.every((ts) => ts <= cutoff)) {
        attemptBuckets.delete(k)
      }
    }
  }

  return {
    lockedNow,
    remainingMinutes: lockedNow ? Math.ceil(LOCKOUT_DURATION_MS / 60000) : 0,
    attempts: userBucket.timestamps.length,
  }
}

export function clearLoginAttempts(username: string): void {
  const normUser = username.trim().toLowerCase()
  attemptBuckets.delete(`u:${normUser}`)
}
