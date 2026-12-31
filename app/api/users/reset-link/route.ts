import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import getDb from '@/lib/db'
import {
  createPasswordResetToken,
  RESET_TOKEN_TTL_MINUTES,
} from '@/lib/password'
import {
  getAppBaseUrl,
  sendPasswordResetWebhookNotification,
} from '@/lib/webhook'
import { recordAdminActivity } from '@/lib/audit'

function resolveBaseUrl(req: NextRequest): string {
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

// POST /api/users/reset-link — Admin Hard Reset: generate a one-time reset link (and optionally email it)
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  const uRole = (session?.user as any)?.role
  const uPerms = (session?.user as any)?.permissions
  if (!session || (uRole !== 'master' && uRole !== 'superadmin' && !uPerms?.canManageUsers)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 })
  }

  const { userId, sendEmail = false } = body || {}
  if (!userId) {
    return NextResponse.json({ error: 'Missing userId' }, { status: 400 })
  }

  const db = getDb()
  const user = db
    .prepare('SELECT id, username, display_name, email, lob, active FROM users WHERE id = ?')
    .get(userId) as
    | {
        id: number
        username: string
        display_name?: string | null
        email?: string | null
        lob?: string | null
        active: number
      }
    | undefined

  if (!user) {
    return NextResponse.json({ error: 'User not found.' }, { status: 404 })
  }

  if (user.active !== 1) {
    return NextResponse.json(
      { error: 'Cannot generate a reset link for an inactive user. Activate the user first.' },
      { status: 400 }
    )
  }

  const adminActor = session.user?.name || session.user?.email || 'Administrator'
  const { rawToken, expiresAt } = createPasswordResetToken(
    user.id,
    `admin:${adminActor}`,
    RESET_TOKEN_TTL_MINUTES
  )

  const baseUrl = resolveBaseUrl(req)
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`

  const userEmail =
    user.email && user.email.trim().includes('@')
      ? user.email.trim()
      : user.username.includes('@')
        ? user.username.trim()
        : null

  let emailSent = false
  let emailError: string | undefined

  if (sendEmail) {
    if (!userEmail) {
      emailError = 'User has no Work Email configured. Copy the link below and share it directly.'
    } else {
      const result = await sendPasswordResetWebhookNotification({
        displayName: user.display_name || user.username,
        username: user.username,
        email: userEmail,
        lob: user.lob || 'VA',
        resetUrl,
        expiresMinutes: RESET_TOKEN_TTL_MINUTES,
        initiatedBy: adminActor,
      })
      emailSent = result.success
      emailError = result.error
    }
  }

  recordAdminActivity({
    actorUsername: (session.user as any)?.email || session.user?.name || 'admin',
    actorName: adminActor,
    actorRole: uRole,
    action: sendEmail ? 'ADMIN_RESET_LINK_EMAILED' : 'ADMIN_RESET_LINK_GENERATED',
    category: 'SECURITY',
    targetType: 'user',
    targetId: user.username,
    details: `Generated 30-min one-time reset link for "${user.display_name || user.username}"${sendEmail ? ` (emailSent=${emailSent})` : ''}.`,
    severity: 'WARNING',
  })

  return NextResponse.json({
    success: true,
    resetUrl,
    expiresAt,
    expiresMinutes: RESET_TOKEN_TTL_MINUTES,
    userEmail,
    emailSent,
    emailError,
  })
}
