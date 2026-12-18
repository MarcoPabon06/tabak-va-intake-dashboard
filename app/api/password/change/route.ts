import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import bcrypt from 'bcryptjs'
import { authOptions } from '@/lib/auth'
import getDb from '@/lib/db'
import {
  invalidateUserResetTokens,
  validatePasswordStrength,
} from '@/lib/password'

// POST /api/password/change — logged-in user changes their own password (voluntary or forced)
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  const userId = (session?.user as any)?.id

  if (!session || !userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 })
  }

  const { currentPassword, newPassword } = body || {}

  if (!currentPassword || !newPassword) {
    return NextResponse.json(
      { error: 'Both your current password and new password are required.' },
      { status: 400 }
    )
  }

  const strengthError = validatePasswordStrength(newPassword)
  if (strengthError) {
    return NextResponse.json({ error: strengthError }, { status: 400 })
  }

  const db = getDb()
  const user = db
    .prepare('SELECT id, username, password_hash, must_change_password FROM users WHERE id = ? AND active = 1')
    .get(userId) as
    | { id: number; username: string; password_hash: string; must_change_password: number }
    | undefined

  if (!user) {
    return NextResponse.json({ error: 'Account not found or inactive.' }, { status: 404 })
  }

  const currentMatches = await bcrypt.compare(currentPassword, user.password_hash)
  if (!currentMatches) {
    return NextResponse.json(
      { error: 'Current password is incorrect.' },
      { status: 400 }
    )
  }

  const sameAsOld = await bcrypt.compare(newPassword, user.password_hash)
  if (sameAsOld) {
    return NextResponse.json(
      { error: 'Your new password must be different from your current password.' },
      { status: 400 }
    )
  }

  const newHash = await bcrypt.hash(newPassword, 10)
  db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?').run(
    newHash,
    user.id
  )

  invalidateUserResetTokens(user.id)

  return NextResponse.json({
    success: true,
    message: 'Your password has been updated successfully.',
  })
}
