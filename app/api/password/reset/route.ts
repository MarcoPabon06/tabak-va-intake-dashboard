import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import getDb from '@/lib/db'
import {
  invalidateUserResetTokens,
  validatePasswordStrength,
  verifyPasswordResetToken,
} from '@/lib/password'

// GET /api/password/reset?token=... — verify whether a reset link is still valid
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token') || ''
  const verified = verifyPasswordResetToken(token)

  if (!verified) {
    return NextResponse.json(
      {
        valid: false,
        error: 'This password reset link is invalid or has expired. Please request a new one.',
      },
      { status: 400 }
    )
  }

  return NextResponse.json({
    valid: true,
    username: verified.username,
    displayName: verified.displayName,
    expiresAt: verified.expiresAt,
  })
}

// POST /api/password/reset — redeem a single-use reset token and set a new password
export async function POST(req: NextRequest) {
  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 })
  }

  const { token, newPassword } = body || {}
  const verified = verifyPasswordResetToken(token)

  if (!verified) {
    return NextResponse.json(
      { error: 'This password reset link is invalid or has expired. Please request a new one.' },
      { status: 400 }
    )
  }

  const strengthError = validatePasswordStrength(newPassword)
  if (strengthError) {
    return NextResponse.json({ error: strengthError }, { status: 400 })
  }

  const newHash = await bcrypt.hash(newPassword, 10)
  const db = getDb()

  const applyReset = db.transaction(() => {
    const consume = db
      .prepare(
        `UPDATE password_reset_tokens
         SET used_at = datetime('now')
         WHERE id = ? AND used_at IS NULL`
      )
      .run(verified.tokenId)

    if (consume.changes === 0) {
      throw new Error('TOKEN_ALREADY_USED')
    }

    db.prepare(
      'UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?'
    ).run(newHash, verified.userId)
  })

  try {
    applyReset()
    invalidateUserResetTokens(verified.userId)
  } catch (err: any) {
    if (err.message === 'TOKEN_ALREADY_USED') {
      return NextResponse.json(
        { error: 'This password reset link has already been used. Please request a new one.' },
        { status: 400 }
      )
    }
    throw err
  }

  return NextResponse.json({
    success: true,
    message: 'Password reset successfully. You can now sign in with your new password.',
  })
}
