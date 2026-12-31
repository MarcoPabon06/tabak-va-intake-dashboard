import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import getDb from '@/lib/db'
import { recordAdminActivity } from '@/lib/audit'
import fs from 'fs'
import os from 'os'
import path from 'path'

// GET /api/admin/backup — Super Admin–only safe online SQLite snapshot download
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const user = session.user as any
  const role = user?.role || 'regular'
  if (role !== 'master' && role !== 'superadmin') {
    return NextResponse.json(
      { error: 'Forbidden: Only Super Admins can download database backups.' },
      { status: 403 }
    )
  }

  const now = new Date()
  const stamp = now.toISOString().replace(/[:T]/g, '-').slice(0, 16)
  const downloadFilename = `tabak-law-backup-${stamp}.db`
  const tempPath = path.join(os.tmpdir(), `tabak-backup-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.db`)

  try {
    const db = getDb()
    // SQLite online backup API: produces a consistent snapshot safely under WAL mode and live traffic
    await db.backup(tempPath)

    const fileBuffer = fs.readFileSync(tempPath)

    recordAdminActivity({
      actorUsername: user.email || user.username || 'superadmin',
      actorName: user.name || 'Super Admin',
      actorRole: role,
      action: 'DATABASE_BACKUP_DOWNLOADED',
      category: 'BACKUP',
      targetType: 'database',
      targetId: downloadFilename,
      details: `Downloaded safe online SQLite backup (${(fileBuffer.length / 1024).toFixed(1)} KB).`,
      severity: 'INFO',
    })

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${downloadFilename}"`,
        'Content-Length': String(fileBuffer.length),
        'Cache-Control': 'no-store',
      },
    })
  } catch (err: any) {
    console.error('[admin/backup GET error]:', err)
    return NextResponse.json(
      { error: err.message || 'Failed to generate database backup' },
      { status: 500 }
    )
  } finally {
    try {
      if (fs.existsSync(tempPath)) {
        fs.unlinkSync(tempPath)
      }
    } catch {}
  }
}
