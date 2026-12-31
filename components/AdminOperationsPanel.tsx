'use client'

import { useState, useEffect, useCallback } from 'react'
import { useSession } from 'next-auth/react'

interface AdminActivityRow {
  id: number
  actor_username: string
  actor_name?: string | null
  actor_role?: string | null
  action: string
  category: string
  target_type?: string | null
  target_id?: string | null
  details?: string | null
  severity?: string | null
  created_at: string
}

export default function AdminOperationsPanel() {
  const { data: session } = useSession()
  const role = (session?.user as any)?.role || 'regular'
  const isSuper = role === 'master' || role === 'superadmin'

  // Backup state
  const [backingUp, setBackingUp] = useState(false)
  const [backupMsg, setBackupMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Activity log state
  const [logs, setLogs] = useState<AdminActivityRow[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [exporting, setExporting] = useState(false)

  const fetchLogs = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set('page', String(page))
      params.set('limit', '15')
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter)
      if (searchQuery.trim()) params.set('search', searchQuery.trim())

      const res = await fetch(`/api/admin/activity-logs?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setLogs(data.logs || [])
        setTotal(data.total || 0)
        setTotalPages(data.totalPages || 1)
      } else {
        setLogs([])
      }
    } catch {
      setLogs([])
    } finally {
      setLoading(false)
    }
  }, [page, categoryFilter, searchQuery])

  useEffect(() => {
    fetchLogs()
  }, [fetchLogs])

  async function handleDownloadBackup() {
    setBackingUp(true)
    setBackupMsg(null)
    try {
      const res = await fetch('/api/admin/backup')
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.error || 'Failed to generate database backup.')
      }

      const blob = await res.blob()
      const disposition = res.headers.get('Content-Disposition') || ''
      const match = disposition.match(/filename="([^"]+)"/)
      const filename = match?.[1] || `tabak-law-backup-${new Date().toISOString().slice(0, 10)}.db`

      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)

      setBackupMsg({
        type: 'success',
        text: `Downloaded consistent SQLite backup "${filename}" (${(blob.size / 1024).toFixed(1)} KB).`,
      })
      fetchLogs()
    } catch (err: any) {
      setBackupMsg({ type: 'error', text: err.message || 'Backup failed.' })
    } finally {
      setBackingUp(false)
    }
  }

  async function handleExportActivity(formatType: 'log' | 'csv') {
    setExporting(true)
    try {
      const params = new URLSearchParams()
      params.set('limit', 'all')
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter)
      if (searchQuery.trim()) params.set('search', searchQuery.trim())

      const res = await fetch(`/api/admin/activity-logs?${params.toString()}`)
      const data = res.ok ? await res.json() : { logs }
      const rows: AdminActivityRow[] = data.logs || logs || []
      const nowIso = new Date().toISOString()
      const dateStamp = nowIso.slice(0, 10)

      let content = ''
      let mimeType = 'text/plain;charset=utf-8'
      const filename = `tabak-law-admin-activity-${dateStamp}.${formatType}`

      if (formatType === 'log') {
        const header = [
          '========================================================================================',
          'TABAK LAW, LLC — ADMIN ACTIVITY & SECURITY AUDIT LOG',
          `Generated At (UTC): ${nowIso}`,
          `Total Events Exported: ${rows.length}`,
          '========================================================================================',
          '',
        ]
        const lines = rows.map(
          (r) =>
            `[${r.created_at} UTC] SEVERITY=${r.severity || 'INFO'} | CATEGORY=${r.category} | ACTION=${r.action} | ACTOR="${r.actor_name || r.actor_username}" (${r.actor_username}, ${r.actor_role || 'unknown'}) | TARGET=${r.target_type || '-'}:${r.target_id || '-'} | DETAILS=${r.details || ''}`
        )
        content = [...header, ...(lines.length ? lines : ['[NO ADMIN ACTIVITY EVENTS RECORDED]']), ''].join('\n')
      } else {
        mimeType = 'text/csv;charset=utf-8'
        const headers = ['ID', 'Timestamp_UTC', 'Severity', 'Category', 'Action', 'Actor_Name', 'Actor_Username', 'Actor_Role', 'Target_Type', 'Target_ID', 'Details']
        const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`
        const csvRows = rows.map((r) =>
          [
            r.id,
            r.created_at,
            r.severity || 'INFO',
            r.category,
            r.action,
            r.actor_name || '',
            r.actor_username,
            r.actor_role || '',
            r.target_type || '',
            r.target_id || '',
            r.details || '',
          ]
            .map(esc)
            .join(',')
        )
        content = [headers.join(','), ...csvRows].join('\n')
      }

      const blob = new Blob([content], { type: mimeType })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } finally {
      setExporting(false)
    }
  }

  function renderSeverityBadge(sev?: string | null) {
    if (sev === 'CRITICAL') {
      return (
        <span style={{ padding: '2px 7px', borderRadius: 6, fontSize: 10, fontWeight: 700, background: 'rgba(239,68,68,0.18)', color: '#f87171', border: '1px solid rgba(239,68,68,0.35)' }}>
          🚨 CRITICAL
        </span>
      )
    }
    if (sev === 'WARNING') {
      return (
        <span style={{ padding: '2px 7px', borderRadius: 6, fontSize: 10, fontWeight: 700, background: 'rgba(245,158,11,0.16)', color: '#fbbf24', border: '1px solid rgba(245,158,11,0.35)' }}>
          ⚠️ WARNING
        </span>
      )
    }
    return (
      <span style={{ padding: '2px 7px', borderRadius: 6, fontSize: 10, fontWeight: 700, background: 'rgba(16,185,129,0.14)', color: '#34d399', border: '1px solid rgba(16,185,129,0.3)' }}>
        ℹ️ INFO
      </span>
    )
  }

  return (
    <>
      {/* 1-Click Safe Online SQLite Backup Card (Super Admin Only) */}
      {isSuper && (
        <div
          className="glass-card"
          style={{
            padding: 24,
            marginTop: 24,
            borderColor: 'rgba(16,185,129,0.35)',
            background: 'linear-gradient(135deg, rgba(16,185,129,0.06), rgba(6,182,212,0.04))',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
            <div style={{ maxWidth: 620 }}>
              <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0, color: '#34d399', display: 'flex', alignItems: 'center', gap: 8 }}>
                💾 Safe Online Database Backup (Disaster Recovery)
              </h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '6px 0 0', lineHeight: 1.5 }}>
                Download an atomic, live-safe SQLite snapshot (<code style={{ fontSize: 11 }}>.db</code>) of all VA/SSD metrics, QA scorecards, coaching logs, PIPs, and settings using SQLite&apos;s native online backup API—zero downtime, zero corruption risk, and all client names remain masked (<code style={{ fontSize: 11 }}>J*** S***</code>).
              </p>
            </div>

            <button
              type="button"
              id="btn-download-db-backup"
              disabled={backingUp}
              onClick={handleDownloadBackup}
              className="btn-primary"
              style={{
                padding: '10px 18px',
                fontSize: 13,
                fontWeight: 700,
                background: 'linear-gradient(135deg, #059669, #0d9488)',
                border: 'none',
                flexShrink: 0,
              }}
            >
              {backingUp ? '⏳ Creating Snapshot…' : '💾 Download Snapshot Backup (.db)'}
            </button>
          </div>

          {backupMsg && (
            <div
              style={{
                marginTop: 14,
                padding: '10px 14px',
                borderRadius: 8,
                fontSize: 12.5,
                fontWeight: 600,
                background: backupMsg.type === 'success' ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
                border: `1px solid ${backupMsg.type === 'success' ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'}`,
                color: backupMsg.type === 'success' ? '#34d399' : '#f87171',
              }}
            >
              {backupMsg.type === 'success' ? '✅ ' : '❌ '}
              {backupMsg.text}
            </div>
          )}
        </div>
      )}

      {/* Admin Activity & Security Audit Log Card */}
      <div className="glass-card" style={{ padding: 24, marginTop: 24, borderColor: 'rgba(168,85,247,0.3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0, color: '#c084fc', display: 'flex', alignItems: 'center', gap: 8 }}>
              🔐 Admin Activity &amp; Security Audit Log
            </h3>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '4px 0 0' }}>
              Tracks password hard resets, brute-force login lockouts, role &amp; permission changes, bulk lead deletions, voided communications, and database backups.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={exporting}
              onClick={() => handleExportActivity('log')}
              className="btn-secondary"
              style={{
                padding: '7px 13px',
                fontSize: 12,
                fontWeight: 700,
                color: '#c084fc',
                borderColor: 'rgba(168,85,247,0.35)',
                background: 'rgba(168,85,247,0.1)',
              }}
            >
              📥 {exporting ? 'Exporting…' : 'Export Activity Log (.LOG)'}
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => handleExportActivity('csv')}
              className="btn-secondary"
              style={{ padding: '7px 13px', fontSize: 12, fontWeight: 700 }}
            >
              📊 Export CSV
            </button>
          </div>
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Total recorded events: <strong style={{ color: '#fff' }}>{total}</strong>
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="text"
              placeholder="🔍 Search actor, action, details..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              className="input-field"
              style={{ fontSize: 11.5, padding: '5px 10px', margin: 0, width: 200, background: 'rgba(255,255,255,0.05)' }}
            />
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value)
                setPage(1)
              }}
              className="input-field"
              style={{ fontSize: 11.5, padding: '5px 10px', margin: 0, background: '#0a1628', color: '#fff', width: 155 }}
            >
              <option value="ALL">All Categories</option>
              <option value="SECURITY">🔐 Security &amp; Resets</option>
              <option value="USER_MGMT">👥 User Management</option>
              <option value="DATA_DELETE">🗑️ Data Deletions</option>
              <option value="DOCUMENTS">📜 Documents</option>
              <option value="BACKUP">💾 Backups</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div style={{ fontSize: 12, color: '#94a3b8', textAlign: 'center', padding: 28 }}>
            ⏳ Loading admin activity trail…
          </div>
        ) : logs.length === 0 ? (
          <div style={{ fontSize: 12.5, color: '#94a3b8', textAlign: 'center', padding: 28, background: 'rgba(255,255,255,0.02)', borderRadius: 8 }}>
            No administrative or security events recorded yet matching this filter.
          </div>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', color: '#94a3b8', textAlign: 'left' }}>
                    <th style={{ padding: '8px 10px' }}>Timestamp (UTC)</th>
                    <th style={{ padding: '8px 10px' }}>Severity</th>
                    <th style={{ padding: '8px 10px' }}>Action</th>
                    <th style={{ padding: '8px 10px' }}>Actor</th>
                    <th style={{ padding: '8px 10px' }}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((row) => (
                    <tr key={row.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                      <td style={{ padding: '9px 10px', whiteSpace: 'nowrap', color: '#94a3b8', fontFamily: 'monospace' }}>
                        {row.created_at}
                      </td>
                      <td style={{ padding: '9px 10px', whiteSpace: 'nowrap' }}>
                        {renderSeverityBadge(row.severity)}
                      </td>
                      <td style={{ padding: '9px 10px', fontWeight: 700, color: '#e2e8f0', whiteSpace: 'nowrap' }}>
                        <div style={{ fontSize: 11 }}>{row.action}</div>
                        <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600 }}>{row.category}</div>
                      </td>
                      <td style={{ padding: '9px 10px', whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 600, color: '#fff' }}>{row.actor_name || row.actor_username}</div>
                        <div style={{ fontSize: 10, color: '#94a3b8' }}>{row.actor_role || 'user'}</div>
                      </td>
                      <td style={{ padding: '9px 10px', color: '#cbd5e1', maxWidth: 380 }}>
                        {row.details || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 12 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '4px 10px', fontSize: 11, opacity: page === 1 ? 0.4 : 1 }}
                  disabled={page === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  ◀ Prev
                </button>
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  Page <strong>{page}</strong> of <strong>{totalPages}</strong>
                </span>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '4px 10px', fontSize: 11, opacity: page === totalPages ? 0.4 : 1 }}
                  disabled={page === totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next ▶
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  )
}
