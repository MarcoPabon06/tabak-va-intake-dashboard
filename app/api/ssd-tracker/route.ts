import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import getDb from '@/lib/db'
import { sanitizeCellText, maskSensitivePII, maskClientName } from '@/lib/security'
import { getBusinessTimestamp } from '@/lib/dateUtils'
import { SSD_STATUS_OPTIONS, SSD_CLAIM_TYPES, SSD_OUTCOME_REASONS } from '@/lib/ssdTrackerConstants'
import { recordAdminActivity } from '@/lib/audit'
export { SSD_STATUS_OPTIONS, SSD_CLAIM_TYPES, SSD_OUTCOME_REASONS }

export function isAuthorizedForSsdTracker(session: any): boolean {
  if (!session?.user) return false
  const userRole = (session.user as any)?.role || 'regular'
  const userLob = (session.user as any)?.lob || 'SSD'
  const perms = (session.user as any)?.permissions

  if (userRole === 'master' || userRole === 'superadmin' || userRole === 'qa') return true
  if (userRole === 'regular') return userLob === 'SSD'
  if (userRole === 'admin') {
    const allowedLobs: string[] = Array.isArray(perms?.allowedLobs) ? perms.allowedLobs : [userLob]
    return (
      userLob === 'SSD' ||
      allowedLobs.includes('SSD') ||
      allowedLobs.includes('All')
    )
  }
  return false
}

export function isAuthorizedSsdTeamLead(session: any): boolean {
  if (!session?.user) return false
  const userRole = (session.user as any)?.role || 'regular'
  const userLob = (session.user as any)?.lob || 'SSD'
  const perms = (session.user as any)?.permissions

  if (userRole === 'master' || userRole === 'superadmin') return true
  if (userRole === 'admin') {
    const allowedLobs: string[] = Array.isArray(perms?.allowedLobs) ? perms.allowedLobs : [userLob]
    return userLob === 'SSD' || allowedLobs.includes('SSD') || allowedLobs.includes('All')
  }
  return false
}

// GET /api/ssd-tracker — Fetch leads & metrics
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!isAuthorizedForSsdTracker(session)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const from = searchParams.get('from')
    const to = searchParams.get('to')
    const rep = searchParams.get('rep')
    const statusFilter = searchParams.get('status')
    const claimFilter = searchParams.get('claim_type')
    const reasonFilter = searchParams.get('reason')
    const search = searchParams.get('search')

    const db = getDb()
    const userRole = (session.user as any)?.role || 'regular'
    const userLob = (session.user as any)?.lob || 'SSD'
    const currentUsername = (session.user as any)?.email || (session.user as any)?.username || ''
    const currentDisplayName = session.user?.name || ''

    // Build query
    let query = `SELECT * FROM ssd_lead_records WHERE 1=1`
    const params: any[] = []

    // Scoping: regular SSD reps only see their own records
    if (userRole === 'regular' && userLob === 'SSD') {
      query += ` AND (rep_username = ? OR LOWER(rep_name) = LOWER(?))`
      params.push(currentUsername, currentDisplayName)
    } else if (rep && rep !== 'All') {
      query += ` AND (rep_username = ? OR LOWER(rep_name) = LOWER(?))`
      params.push(rep, rep)
    }

    if (from && to) {
      query += ` AND (
        (SUBSTR(date, 1, 10) >= ? AND SUBSTR(date, 1, 10) <= ?)
        OR (status = 'Signed E-Sign' AND COALESCE(NULLIF(SUBSTR(signed_at, 1, 10), ''), SUBSTR(date, 1, 10)) >= ? AND COALESCE(NULLIF(SUBSTR(signed_at, 1, 10), ''), SUBSTR(date, 1, 10)) <= ?)
      )`
      params.push(from, to, from, to)
    } else if (from) {
      query += ` AND (
        SUBSTR(date, 1, 10) >= ?
        OR (status = 'Signed E-Sign' AND COALESCE(NULLIF(SUBSTR(signed_at, 1, 10), ''), SUBSTR(date, 1, 10)) >= ?)
      )`
      params.push(from, from)
    } else if (to) {
      query += ` AND (
        SUBSTR(date, 1, 10) <= ?
        OR (status = 'Signed E-Sign' AND COALESCE(NULLIF(SUBSTR(signed_at, 1, 10), ''), SUBSTR(date, 1, 10)) <= ?)
      )`
      params.push(to, to)
    }

    if (statusFilter && statusFilter !== 'All') {
      if (statusFilter === 'Pending') {
        query += ` AND status IN ('Sent E-Sign', 'Paper Retainer Sent')`
      } else if (statusFilter === 'Refused/Rejected') {
        query += ` AND status IN ('Client Refused Help', 'Case Rejected')`
      } else if (statusFilter === 'Signed') {
        query += ` AND status = 'Signed E-Sign'`
      } else if (statusFilter === 'Pending Review') {
        query += ` AND status = 'Intake Complete - Pending Review'`
      } else if (statusFilter === 'Sent RFC') {
        query += ` AND status = 'Sent RFC'`
      } else if (statusFilter === 'Rescheduled') {
        query += ` AND status = 'Appointment Rescheduled'`
      } else {
        query += ` AND status = ?`
        params.push(statusFilter)
      }
    }

    if (claimFilter && claimFilter !== 'All') {
      query += ` AND claim_type = ?`
      params.push(claimFilter)
    }

    if (reasonFilter && reasonFilter !== 'All') {
      query += ` AND outcome_reason = ?`
      params.push(reasonFilter)
    }

    if (search && search.trim()) {
      const term = `%${search.trim().toLowerCase()}%`
      query += ` AND (LOWER(client_name) LIKE ? OR LOWER(lead_id) LIKE ? OR LOWER(other_reason_notes) LIKE ?)`
      params.push(term, term, term)
    }

    query += ` ORDER BY date DESC, id DESC`

    const entries = db.prepare(query).all(...params) as any[]

    // Fast SQL Aggregate Metrics Calculation
    let whereClause = ` WHERE 1=1`
    const metricsParams: any[] = []

    if (userRole === 'regular' && userLob === 'SSD') {
      whereClause += ` AND (rep_username = ? OR LOWER(rep_name) = LOWER(?))`
      metricsParams.push(currentUsername, currentDisplayName)
    } else if (rep && rep !== 'All') {
      whereClause += ` AND (rep_username = ? OR LOWER(rep_name) = LOWER(?))`
      metricsParams.push(rep, rep)
    }

    const effectiveFrom = from || '1970-01-01'
    const effectiveTo = to || '2099-12-31'

    const aggStats = db.prepare(`
      SELECT 
        COUNT(*) as total_leads,
        SUM(CASE WHEN status = 'Sent E-Sign' AND SUBSTR(date, 1, 10) >= ? AND SUBSTR(date, 1, 10) <= ? THEN 1 ELSE 0 END) as sent_esigns,
        SUM(CASE WHEN status = 'Paper Retainer Sent' AND SUBSTR(date, 1, 10) >= ? AND SUBSTR(date, 1, 10) <= ? THEN 1 ELSE 0 END) as paper_sent,
        SUM(CASE WHEN status = 'Signed E-Sign' AND COALESCE(NULLIF(SUBSTR(signed_at, 1, 10), ''), SUBSTR(date, 1, 10)) >= ? AND COALESCE(NULLIF(SUBSTR(signed_at, 1, 10), ''), SUBSTR(date, 1, 10)) <= ? THEN 1 ELSE 0 END) as signed_esigns,
        SUM(CASE WHEN status = 'Intake Complete - Pending Review' AND SUBSTR(date, 1, 10) >= ? AND SUBSTR(date, 1, 10) <= ? THEN 1 ELSE 0 END) as pending_review,
        SUM(CASE WHEN status = 'Sent RFC' AND SUBSTR(date, 1, 10) >= ? AND SUBSTR(date, 1, 10) <= ? THEN 1 ELSE 0 END) as sent_rfc,
        SUM(CASE WHEN status = 'Appointment Rescheduled' AND SUBSTR(date, 1, 10) >= ? AND SUBSTR(date, 1, 10) <= ? THEN 1 ELSE 0 END) as rescheduled,
        SUM(CASE WHEN status = 'Client Refused Help' AND SUBSTR(date, 1, 10) >= ? AND SUBSTR(date, 1, 10) <= ? THEN 1 ELSE 0 END) as crh_count,
        SUM(CASE WHEN status = 'Case Rejected' AND SUBSTR(date, 1, 10) >= ? AND SUBSTR(date, 1, 10) <= ? THEN 1 ELSE 0 END) as rejected_count
      FROM ssd_lead_records
      ${whereClause}
        AND (
          (SUBSTR(date, 1, 10) >= ? AND SUBSTR(date, 1, 10) <= ?)
          OR (status = 'Signed E-Sign' AND COALESCE(NULLIF(SUBSTR(signed_at, 1, 10), ''), SUBSTR(date, 1, 10)) >= ? AND COALESCE(NULLIF(SUBSTR(signed_at, 1, 10), ''), SUBSTR(date, 1, 10)) <= ?)
        )
    `).get(
      effectiveFrom, effectiveTo,
      effectiveFrom, effectiveTo,
      effectiveFrom, effectiveTo,
      effectiveFrom, effectiveTo,
      effectiveFrom, effectiveTo,
      effectiveFrom, effectiveTo,
      effectiveFrom, effectiveTo,
      effectiveFrom, effectiveTo,
      ...metricsParams,
      effectiveFrom, effectiveTo,
      effectiveFrom, effectiveTo
    ) as any || {}

    const totalLeads = aggStats.total_leads || 0
    const sentEsigns = aggStats.sent_esigns || 0
    const paperSent = aggStats.paper_sent || 0
    const pendingSignatures = sentEsigns + paperSent
    const signedEsigns = aggStats.signed_esigns || 0
    const pendingReview = aggStats.pending_review || 0
    const sentRfc = aggStats.sent_rfc || 0
    const rescheduled = aggStats.rescheduled || 0
    const crhCount = aggStats.crh_count || 0
    const rejectedCount = aggStats.rejected_count || 0

    const totalEsignPool = pendingSignatures + signedEsigns
    const signedSuccessRate = totalEsignPool > 0 ? ((signedEsigns / totalEsignPool) * 100).toFixed(1) : '0.0'

    // Fast Outcome Reasons Breakdown
    const reasonsBreakdown: Record<string, number> = {}
    for (const reason of SSD_OUTCOME_REASONS) {
      reasonsBreakdown[reason] = 0
    }
    const reasonRows = db.prepare(`
      SELECT outcome_reason, COUNT(*) as cnt
      FROM ssd_lead_records
      ${whereClause} AND outcome_reason IS NOT NULL AND outcome_reason != ''
      GROUP BY outcome_reason
    `).all(...metricsParams) as { outcome_reason: string; cnt: number }[]
    for (const r of reasonRows) {
      if (r.outcome_reason) reasonsBreakdown[r.outcome_reason] = r.cnt
    }

    // Fast Claim Types Breakdown
    const claimsBreakdown: Record<string, number> = {}
    for (const claim of SSD_CLAIM_TYPES) {
      claimsBreakdown[claim] = 0
    }
    const claimRows = db.prepare(`
      SELECT claim_type, COUNT(*) as cnt
      FROM ssd_lead_records
      ${whereClause} AND claim_type IS NOT NULL AND claim_type != ''
      GROUP BY claim_type
    `).all(...metricsParams) as { claim_type: string; cnt: number }[]
    for (const c of claimRows) {
      if (c.claim_type) claimsBreakdown[c.claim_type] = c.cnt
    }

    // Get all active SSD Intake Reps strictly from active users and active agents
    const ssdUsers = db.prepare(`
      SELECT username AS rep_username, display_name
      FROM users 
      WHERE lob = 'SSD' AND active = 1 AND role = 'regular'
    `).all() as { rep_username: string; display_name: string | null }[]

    const ssdAgents = db.prepare(`
      SELECT name 
      FROM agents 
      WHERE lob = 'SSD' AND active = 1
    `).all() as { name: string }[]

    const inactiveNames = new Set(
      (db.prepare("SELECT display_name, username FROM users WHERE active = 0").all() as { display_name: string | null; username: string }[])
        .flatMap(u => [u.display_name, u.username])
        .filter(Boolean)
        .map(n => (n as string).toLowerCase().trim())
    )

    const repsMap = new Map<string, { rep_name: string; rep_username: string }>()

    for (const u of ssdUsers) {
      const name = (u.display_name || u.rep_username || '').trim()
      if (name && !inactiveNames.has(name.toLowerCase()) && !inactiveNames.has(u.rep_username.toLowerCase())) {
        repsMap.set(name.toLowerCase(), {
          rep_name: name,
          rep_username: u.rep_username || name.toLowerCase().replace(/[^a-z0-9]/g, ''),
        })
      }
    }

    for (const a of ssdAgents) {
      const name = (a.name || '').trim()
      if (name && !inactiveNames.has(name.toLowerCase()) && !repsMap.has(name.toLowerCase())) {
        repsMap.set(name.toLowerCase(), {
          rep_name: name,
          rep_username: name.toLowerCase().replace(/[^a-z0-9]/g, ''),
        })
      }
    }

    const repsList = Array.from(repsMap.values()).sort((a, b) => a.rep_name.localeCompare(b.rep_name))

    const historicalReps = db.prepare(`
      SELECT DISTINCT rep_name, rep_username 
      FROM ssd_lead_records 
      WHERE rep_name IS NOT NULL AND rep_name != ''
    `).all() as { rep_name: string; rep_username: string }[]

    const historicalList = historicalReps
      .filter(h => h.rep_name && !repsMap.has(h.rep_name.toLowerCase()))
      .map(h => ({
        rep_name: h.rep_name,
        rep_username: h.rep_username || h.rep_name.toLowerCase().replace(/[^a-z0-9]/g, ''),
        is_historical: true,
      }))
      .sort((a, b) => a.rep_name.localeCompare(b.rep_name))

    return NextResponse.json({
      entries,
      summary: {
        total_leads: totalLeads,
        sent_esigns: sentEsigns,
        paper_sent: paperSent,
        pending_signatures: pendingSignatures,
        signed_esigns: signedEsigns,
        pending_review: pendingReview,
        sent_rfc: sentRfc,
        rescheduled: rescheduled,
        crh_count: crhCount,
        rejected_count: rejectedCount,
        signed_success_rate: Number(signedSuccessRate),
        reasons_breakdown: reasonsBreakdown,
        claims_breakdown: claimsBreakdown,
      },
      reps: repsList,
      active_reps: repsList,
      historical_reps: historicalList,
      is_personal_view: userRole === 'regular' && userLob === 'SSD',
    })
  } catch (err: any) {
    console.error('[ssd-tracker GET error]:', err)
    return NextResponse.json({ error: err.message || 'Failed to fetch SSD lead records' }, { status: 500 })
  }
}

// POST /api/ssd-tracker — Log a new SSD lead record
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!isAuthorizedForSsdTracker(session)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    if ((session.user as any)?.role === 'qa') {
      return NextResponse.json({ error: 'Forbidden: Quality Analysts have read-only audit access to SSD leads' }, { status: 403 })
    }

    const body = await req.json()
    const {
      client_name,
      lead_id,
      date,
      status,
      claim_type,
      outcome_reason,
      other_reason_notes,
      rep_name: customRepName,
    } = body

    if (!client_name || !client_name.trim()) {
      return NextResponse.json({ error: "Lead/Client's Name is required" }, { status: 400 })
    }
    if (!date) {
      return NextResponse.json({ error: 'Date is required' }, { status: 400 })
    }
    if (!status || !SSD_STATUS_OPTIONS.includes(status)) {
      return NextResponse.json({ error: 'Valid status is required' }, { status: 400 })
    }

    const userRole = (session.user as any)?.role || 'regular'
    const sessionDisplayName = session.user?.name || 'SSD Specialist'
    const sessionUsername = (session.user as any)?.email || (session.user as any)?.username || 'ssd_user'

    const repName = (userRole === 'master' || userRole === 'superadmin' || userRole === 'admin') && customRepName
      ? customRepName.trim()
      : sessionDisplayName

    const repUsername = (userRole === 'master' || userRole === 'superadmin' || userRole === 'admin') && customRepName
      ? customRepName.toLowerCase().replace(/[^a-z0-9]/g, '')
      : sessionUsername

    const signedAt = status === 'Signed E-Sign'
      ? (body.signed_at ? body.signed_at.trim() : getBusinessTimestamp())
      : null
    const sanitizedLeadId = lead_id ? sanitizeCellText(lead_id.trim()) : null
    const sanitizedClientName = maskClientName(client_name, sanitizedLeadId)
    const sanitizedNotes = other_reason_notes ? maskSensitivePII(other_reason_notes.trim()) : null
    const cleanDate = date.trim().slice(0, 10)

    const db = getDb()
    const insert = db.prepare(`
      INSERT INTO ssd_lead_records (
        rep_name, rep_username, client_name, lead_id, date, status, claim_type, outcome_reason, other_reason_notes, signed_at, last_edited_by
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `)

    const result = insert.run(
      repName,
      repUsername,
      sanitizedClientName,
      sanitizedLeadId,
      cleanDate,
      status,
      claim_type || null,
      outcome_reason || null,
      sanitizedNotes,
      signedAt,
      sessionDisplayName
    )

    return NextResponse.json({ success: true, id: result.lastInsertRowid })
  } catch (err: any) {
    console.error('[ssd-tracker POST error]:', err)
    return NextResponse.json({ error: err.message || 'Failed to save SSD lead record' }, { status: 500 })
  }
}

// PUT /api/ssd-tracker — Update existing lead record (e.g. mark Signed, Sent RFC, edit claim type)
export async function PUT(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!isAuthorizedForSsdTracker(session)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    if ((session.user as any)?.role === 'qa') {
      return NextResponse.json({ error: 'Forbidden: Quality Analysts have read-only audit access to SSD leads' }, { status: 403 })
    }

    const body = await req.json()
    const {
      id,
      client_name,
      lead_id,
      date,
      status,
      claim_type,
      outcome_reason,
      other_reason_notes,
      signed_at,
      is_converted,
      rep_name: customRepName,
    } = body

    if (!id) {
      return NextResponse.json({ error: 'Record ID is required' }, { status: 400 })
    }

    const db = getDb()
    const existing = db.prepare(`SELECT * FROM ssd_lead_records WHERE id = ?`).get(id) as any
    if (!existing) {
      return NextResponse.json({ error: 'Record not found' }, { status: 404 })
    }

    const userRole = (session.user as any)?.role || 'regular'
    const userLob = (session.user as any)?.lob || 'SSD'
    const sessionUsername = (session.user as any)?.email || (session.user as any)?.username || ''
    const sessionDisplayName = session.user?.name || ''

    const isOwner =
      (existing.rep_username || '').trim().toLowerCase() === sessionUsername.trim().toLowerCase() ||
      (existing.rep_name || '').trim().toLowerCase() === sessionDisplayName.trim().toLowerCase()
    if (userRole === 'regular' && userLob === 'SSD' && !isOwner) {
      return NextResponse.json({ error: 'Forbidden: You can only edit your own lead records' }, { status: 403 })
    }

    const newStatus = status || existing.status
    if (status && !SSD_STATUS_OPTIONS.includes(status)) {
      return NextResponse.json({ error: 'Valid status is required' }, { status: 400 })
    }
    let newSignedAt = existing.signed_at
    if (signed_at !== undefined) {
      newSignedAt = signed_at ? signed_at.trim() : null
    } else if (newStatus === 'Signed E-Sign' && existing.status !== 'Signed E-Sign') {
      newSignedAt = getBusinessTimestamp()
    } else if (newStatus !== 'Signed E-Sign' && existing.status === 'Signed E-Sign') {
      newSignedAt = null
    }

    const repName = customRepName ? customRepName.trim() : existing.rep_name
    const repUsername = customRepName ? customRepName.toLowerCase().replace(/[^a-z0-9]/g, '') : existing.rep_username

    const sanitizedLeadId = lead_id !== undefined ? (lead_id ? sanitizeCellText(lead_id.trim()) : null) : existing.lead_id
    const sanitizedClientName = client_name ? maskClientName(client_name, sanitizedLeadId) : maskClientName(existing.client_name, sanitizedLeadId)
    const sanitizedNotes = other_reason_notes !== undefined ? (other_reason_notes ? maskSensitivePII(other_reason_notes.trim()) : null) : existing.other_reason_notes
    const cleanDate = date ? date.trim().slice(0, 10) : existing.date
    const newConverted = is_converted !== undefined ? (is_converted ? 1 : 0) : existing.is_converted

    let convertedAt = existing.converted_at
    if (newConverted === 1 && existing.is_converted !== 1) {
      convertedAt = getBusinessTimestamp()
    } else if (newConverted === 0 && existing.is_converted === 1) {
      convertedAt = null
    }

    const update = db.prepare(`
      UPDATE ssd_lead_records SET
        rep_name = ?,
        rep_username = ?,
        client_name = ?,
        lead_id = ?,
        date = ?,
        status = ?,
        claim_type = ?,
        outcome_reason = ?,
        other_reason_notes = ?,
        signed_at = ?,
        is_converted = ?,
        converted_at = ?,
        updated_at = (datetime('now')),
        last_edited_by = ?
      WHERE id = ?
    `)

    update.run(
      repName,
      repUsername,
      sanitizedClientName,
      sanitizedLeadId,
      cleanDate,
      newStatus,
      claim_type !== undefined ? (claim_type || null) : existing.claim_type,
      outcome_reason !== undefined ? (outcome_reason || null) : existing.outcome_reason,
      sanitizedNotes,
      newSignedAt,
      newConverted,
      convertedAt,
      sessionDisplayName,
      id
    )

    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error('[ssd-tracker PUT error]:', err)
    return NextResponse.json({ error: err.message || 'Failed to update SSD lead record' }, { status: 500 })
  }
}

// DELETE /api/ssd-tracker — Delete single or bulk SSD lead records
export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!isAuthorizedForSsdTracker(session)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    if ((session.user as any)?.role === 'qa') {
      return NextResponse.json({ error: 'Forbidden: Quality Analysts have read-only audit access to SSD leads' }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const singleId = searchParams.get('id')
    const queryIds = searchParams.get('ids')

    let targetIds: number[] = []
    if (singleId) {
      targetIds = [parseInt(singleId)].filter(n => !isNaN(n))
    } else if (queryIds) {
      targetIds = queryIds.split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n))
    } else {
      try {
        const body = await req.json()
        if (Array.isArray(body?.ids)) {
          targetIds = body.ids.map((n: any) => parseInt(n)).filter((n: any) => !isNaN(n))
        }
      } catch {
        // No JSON body
      }
    }

    if (targetIds.length === 0) {
      return NextResponse.json({ error: 'Missing lead record ID(s) to delete' }, { status: 400 })
    }

    const db = getDb()
    const userRole = (session.user as any)?.role || 'regular'
    const userLob = (session.user as any)?.lob || 'SSD'
    const sessionUsername = (session.user as any)?.email || (session.user as any)?.username || ''
    const sessionDisplayName = session.user?.name || ''
    const canManageAll = userRole === 'master' || userRole === 'superadmin' || userRole === 'admin'

    let deletedCount = 0
    let skippedForbidden = 0

    const deleteLeadStmt = db.prepare(`DELETE FROM ssd_lead_records WHERE id = ?`)

    const deleteTx = db.transaction(() => {
      for (const id of targetIds) {
        const existing = db.prepare(`SELECT * FROM ssd_lead_records WHERE id = ?`).get(id) as any
        if (!existing) continue

        if (!canManageAll && userRole === 'regular' && userLob === 'SSD') {
          const isOwner =
            (existing.rep_username || '').trim().toLowerCase() === sessionUsername.trim().toLowerCase() ||
            (existing.rep_name || '').trim().toLowerCase() === sessionDisplayName.trim().toLowerCase()
          if (!isOwner) {
            skippedForbidden++
            continue // Skip records regular user doesn't own
          }
        }

        deleteLeadStmt.run(id)
        deletedCount++
      }
    })

    deleteTx()

    if (deletedCount === 0 && skippedForbidden > 0) {
      return NextResponse.json({ error: 'Forbidden: You can only delete your own lead records' }, { status: 403 })
    }
    if (deletedCount === 0) {
      return NextResponse.json({ error: 'Lead record(s) not found or already deleted' }, { status: 404 })
    }

    if (deletedCount > 0 && (canManageAll || deletedCount > 1)) {
      recordAdminActivity({
        actorUsername: sessionUsername || sessionDisplayName,
        actorName: sessionDisplayName,
        actorRole: userRole,
        action: deletedCount > 1 ? 'SSD_LEADS_BULK_DELETED' : 'SSD_LEAD_DELETED',
        category: 'DATA_DELETE',
        targetType: 'ssd_lead_records',
        targetId: `${deletedCount} record(s)`,
        details: `Deleted ${deletedCount} SSD lead record${deletedCount === 1 ? '' : 's'}.`,
        severity: deletedCount > 1 ? 'WARNING' : 'INFO',
      })
    }

    return NextResponse.json({
      success: true,
      deletedCount,
      message: `Successfully deleted ${deletedCount} SSD lead record${deletedCount === 1 ? '' : 's'}.`,
    })
  } catch (err: any) {
    console.error('[ssd-tracker DELETE error]:', err)
    return NextResponse.json({ error: err.message || 'Failed to delete SSD lead record(s)' }, { status: 500 })
  }
}
