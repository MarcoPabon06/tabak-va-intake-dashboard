import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import getDb from '@/lib/db'

// GET /api/admin/activity-logs — Fetch paginated Admin Activity & Security Audit Logs
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const user = session.user as any
    const role = user?.role || 'regular'
    const perms = user?.permissions
    const isAuthorized =
      role === 'master' ||
      role === 'superadmin' ||
      (role === 'admin' && Boolean(perms?.canChangeSettings))

    if (!isAuthorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
    const limitParam = searchParams.get('limit') || '15'
    const category = searchParams.get('category') || 'ALL'
    const search = (searchParams.get('search') || '').trim()

    const db = getDb()
    let where = 'WHERE 1=1'
    const params: any[] = []

    if (category && category !== 'ALL') {
      where += ' AND category = ?'
      params.push(category)
    }

    if (search) {
      const term = `%${search.toLowerCase()}%`
      where += ` AND (LOWER(actor_username) LIKE ? OR LOWER(COALESCE(actor_name, '')) LIKE ? OR LOWER(action) LIKE ? OR LOWER(COALESCE(details, '')) LIKE ? OR LOWER(COALESCE(target_id, '')) LIKE ?)`
      params.push(term, term, term, term, term)
    }

    const totalRow = db
      .prepare(`SELECT COUNT(*) as total FROM admin_activity_logs ${where}`)
      .get(...params) as { total: number }
    const total = totalRow?.total || 0

    let logs: any[] = []
    let totalPages = 1

    if (limitParam === 'all') {
      logs = db
        .prepare(`SELECT * FROM admin_activity_logs ${where} ORDER BY created_at DESC, id DESC`)
        .all(...params)
    } else {
      const limit = Math.min(200, Math.max(1, parseInt(limitParam, 10) || 15))
      totalPages = Math.max(1, Math.ceil(total / limit))
      const offset = (page - 1) * limit
      logs = db
        .prepare(`SELECT * FROM admin_activity_logs ${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`)
        .all(...params, limit, offset)
    }

    return NextResponse.json({
      logs,
      total,
      totalPages,
      page,
    })
  } catch (err: any) {
    console.error('[admin/activity-logs GET error]:', err)
    return NextResponse.json({ error: err.message || 'Failed to load activity logs' }, { status: 500 })
  }
}
