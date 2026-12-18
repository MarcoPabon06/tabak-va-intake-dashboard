import { NextRequest, NextResponse } from 'next/server'
import getDb from '@/lib/db'
import {
  checkPasswordResetRateLimit,
  createPasswordResetToken,
  RESET_TOKEN_TTL_MINUTES,
} from '@/lib/password'
import {
  getAppBaseUrl,
  sendPasswordResetWebhookNotification,
} from '@/lib/webhook'
import { sendNotification } from '@/lib/notifications'

const GENERIC_SUCCESS_MESSAGE =
  'If an active account matches that username or email, password reset instructions have been sent. If you do not receive an email within a few minutes, an administrator has been alerted to assist you.'

function resolveRequestBaseUrl(req: NextRequest): string {
  const configured = getAppBaseUrl()
  if (configured && !configured.includes('localhost')) {
    return configured
  }
  const forwardedHost = req.headers.get('x-forwarded-host')
  const forwardedProto = req.headers.get('x-forwarded-proto') || 'https'
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`
  }
  return req.nextUrl.origin || configured
}

function notifyAdminsOfManualResetNeeded(user: {
  username: string
  display_name?: string | null
  lob?: string | null
}, reason: string) {
  try {
    const db = getDb()
    const admins = db
      .prepare(
        `SELECT username, role, permissions FROM users
         WHERE active = 1 AND role IN ('master', 'superadmin', 'admin')`
      )
      .all() as { username: string; role: string; permissions?: string | null }[]

    const targetName = user.display_name || user.username
    for (const admin of admins) {
      let canManageUsers = admin.role === 'master' || admin.role === 'superadmin'
      if (!canManageUsers && admin.permissions) {
        try {
          canManageUsers = Boolean(JSON.parse(admin.permissions).canManageUsers)
        } catch {}
      }
      if (!canManageUsers) continue

      sendNotification({
        username: admin.username,
        title: `🔐 Password Reset Requested: ${targetName}`,
        message: `${targetName} (${user.username}) requested a password reset from the login screen (${reason}). Open User Management to send a one-time link or temporary password.`,
        link: '/users',
      })
    }
  } catch (err) {
    console.error('[password/forgot] Failed to alert admins:', err)
  }
}

// POST /api/password/forgot — public self-service password reset request
export async function POST(req: NextRequest) {
  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 })
  }

  const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : ''
  if (!identifier) {
    return NextResponse.json(
      { error: 'Please enter your username or work email address.' },
      { status: 400 }
    )
  }

  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown'

  const ipAllowed = checkPasswordResetRateLimit(`ip:${ip}`, 8, 15 * 60 * 1000)
  const idAllowed = checkPasswordResetRateLimit(
    `id:${identifier.toLowerCase()}`,
    4,
    15 * 60 * 1000
  )

  if (!ipAllowed || !idAllowed) {
    return NextResponse.json(
      { error: 'Too many reset requests. Please wait 15 minutes or contact your Team Lead.' },
      { status: 429 }
    )
  }

  const db = getDb()
  const user = db
    .prepare(
      `SELECT id, username, display_name, email, lob
       FROM users
       WHERE active = 1 AND (LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?))
       LIMIT 1`
    )
    .get(identifier, identifier) as
    | { id: number; username: string; display_name?: string | null; email?: string | null; lob?: string | null }
    | undefined

  // Always return a generic success response to prevent username/email enumeration
  if (!user) {
    return NextResponse.json({
      success: true,
      message: GENERIC_SUCCESS_MESSAGE,
    })
  }

  const userEmail =
    user.email && user.email.trim().includes('@')
      ? user.email.trim()
      : user.username.includes('@')
        ? user.username.trim()
        : null

  if (!userEmail) {
    notifyAdminsOfManualResetNeeded(user, 'no work email on file')
    return NextResponse.json({
      success: true,
      message: GENERIC_SUCCESS_MESSAGE,
    })
  }

  const { rawToken } = createPasswordResetToken(user.id, 'self', RESET_TOKEN_TTL_MINUTES)
  const baseUrl = resolveRequestBaseUrl(req)
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`

  const webhookResult = await sendPasswordResetWebhookNotification({
    displayName: user.display_name || user.username,
    username: user.username,
    email: userEmail,
    lob: user.lob || 'VA',
    resetUrl,
    expiresMinutes: RESET_TOKEN_TTL_MINUTES,
  })

  if (!webhookResult.success) {
    console.warn(
      `[password/forgot] Email delivery unavailable for ${user.username}: ${webhookResult.error}`
    )
    notifyAdminsOfManualResetNeeded(user, 'email delivery not configured or unavailable')
  }

  return NextResponse.json({
    success: true,
    message: GENERIC_SUCCESS_MESSAGE,
  })
}
