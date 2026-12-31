'use client'

import { useState, useEffect, useMemo } from 'react'
import { useSession } from 'next-auth/react'
import Navigation from '@/components/Navigation'
import * as XLSX from 'xlsx'
import {
  CoachingSession,
  PipPlan,
  AgentOption,
  EvaluationOption,
  LogCoachingModal,
  InitiatePipModal,
  RequestCoachingModal,
  EditCoachingModal,
  CompleteFollowUpModal,
  DeclineRequestModal,
} from '@/components/CoachingModals'

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const DARK_OPTION_STYLE = { background: '#0a1628', color: '#fff' }

export default function CoachingPage() {
  const { data: session } = useSession()
  const [hubTab, setHubTab] = useState<'coaching' | 'pip' | 'requests'>('coaching')
  const [sessions, setSessions] = useState<CoachingSession[]>([])
  const [pipPlans, setPipPlans] = useState<PipPlan[]>([])
  const [requests, setRequests] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [pipLoading, setPipLoading] = useState(true)
  const [requestsLoading, setRequestsLoading] = useState(true)
  const [agents, setAgents] = useState<AgentOption[]>([])
  const [evals, setEvals] = useState<EvaluationOption[]>([])

  // Toast feedback
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ type, text })
    setTimeout(() => setToast(null), 4000)
  }

  // Modal states
  const [showLogModal, setShowLogModal] = useState(false)
  const [logPrefill, setLogPrefill] = useState<{
    agent_name?: string
    session_date?: string
    linked_evaluation_id?: string
    discussion_notes?: string
    coaching_request_id?: number | null
  } | null>(null)
  const [showPipModal, setShowPipModal] = useState(false)
  const [showRequestModal, setShowRequestModal] = useState(false)
  const [editingSession, setEditingSession] = useState<CoachingSession | null>(null)
  const [completingFollowUpSession, setCompletingFollowUpSession] = useState<CoachingSession | null>(null)
  const [declineRequestId, setDeclineRequestId] = useState<number | null>(null)

  // Coaching Feed Filters & Pagination
  const [searchQuery, setSearchQuery] = useState('')
  const [lobFilter, setLobFilter] = useState<'ALL' | 'VA' | 'SSD'>('ALL')
  const [agentFilter, setAgentFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'OVERDUE' | 'COMPLETED'>('ALL')
  const [currentPage, setCurrentPage] = useState(1)
  const PAGE_SIZE = 10

  // Card expand/collapse state (stores manual overrides by session ID)
  const [expandedCards, setExpandedCards] = useState<Record<number, boolean>>({})

  // PIP Filter state
  const [pipStatusFilter, setPipStatusFilter] = useState<'ALL' | 'Active' | 'Successful' | 'Unsuccessful'>('ALL')

  // Calendar state
  const [calendarDate, setCalendarDate] = useState(new Date())
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null)

  const userRole = (session?.user as any)?.role || 'regular'
  const userPerms = (session?.user as any)?.permissions
  const isMaster =
    userRole === 'master' ||
    userRole === 'superadmin' ||
    userRole === 'qa' ||
    (userRole === 'admin' && Boolean(userPerms?.canManageCoaching))
  const userName = session?.user?.name || ''

  const todayIso = new Date().toISOString().slice(0, 10)

  const fetchSessions = () => {
    const url = isMaster ? '/api/coaching' : `/api/coaching?agent=${encodeURIComponent(userName)}`
    fetch(url)
      .then((r) => r.json())
      .then((data) => setSessions(Array.isArray(data) ? data : []))
      .catch(() => setSessions([]))
      .finally(() => setLoading(false))
  }

  const fetchPipPlans = () => {
    const url = isMaster ? '/api/pip' : `/api/pip?agent=${encodeURIComponent(userName)}`
    fetch(url)
      .then((r) => r.json())
      .then((data) => setPipPlans(Array.isArray(data) ? data : []))
      .catch(() => setPipPlans([]))
      .finally(() => setPipLoading(false))
  }

  const fetchRequests = () => {
    fetch('/api/coaching/requests')
      .then((r) => r.json())
      .then((data) => setRequests(Array.isArray(data) ? data : []))
      .catch(() => setRequests([]))
      .finally(() => setRequestsLoading(false))
  }

  useEffect(() => {
    if (session) {
      fetchSessions()
      fetchPipPlans()
      fetchRequests()

      if (isMaster) {
        fetch('/api/agents')
          .then((r) => r.json())
          .then((data) => setAgents(Array.isArray(data) ? data.filter((a: AgentOption) => a.active === 1) : []))
          .catch(() => {})

        fetch('/api/qa')
          .then((r) => r.json())
          .then((data) => setEvals(Array.isArray(data) ? data : []))
          .catch(() => {})
      } else {
        fetch(`/api/qa?agent=${encodeURIComponent(userName)}`)
          .then((r) => r.json())
          .then((data) => setEvals(Array.isArray(data) ? data : []))
          .catch(() => {})
      }
    }
  }, [session, isMaster, userName])

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, lobFilter, agentFilter, statusFilter, selectedCalendarDate])

  // Follow-up status helpers
  const isSessionOverdue = (s: CoachingSession) =>
    Boolean(s.follow_up_date && s.follow_up_status !== 'Completed' && s.follow_up_date < todayIso)
  const isSessionDueToday = (s: CoachingSession) =>
    Boolean(s.follow_up_date && s.follow_up_status !== 'Completed' && s.follow_up_date === todayIso)
  const isSessionOpenFollowUp = (s: CoachingSession) =>
    Boolean(s.follow_up_date && s.follow_up_status !== 'Completed')

  // Summary Metrics
  const overdueFollowUpsCount = sessions.filter(isSessionOverdue).length
  const dueTodayFollowUpsCount = sessions.filter(isSessionDueToday).length
  const openFollowUpsCount = sessions.filter(isSessionOpenFollowUp).length
  const completedFollowUpsCount = sessions.filter((s) => s.follow_up_status === 'Completed').length
  const activePipsCount = pipPlans.filter((p) => p.status === 'Active').length
  const pendingRequestsCount = requests.filter((r) => r.status === 'Pending').length

  // Unique specialists present in sessions for filter dropdown
  const sessionSpecialists = useMemo(() => {
    const names = Array.from(new Set(sessions.map((s) => s.agent_name).filter(Boolean)))
    return names.sort((a, b) => a.localeCompare(b))
  }, [sessions])

  // Filtered sessions for the Coaching Feed
  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (selectedCalendarDate && s.follow_up_date !== selectedCalendarDate) return false
      if (lobFilter !== 'ALL' && (s.agent_lob || 'VA') !== lobFilter) return false
      if (agentFilter !== 'ALL' && s.agent_name !== agentFilter) return false

      if (statusFilter === 'OVERDUE' && !(isSessionOverdue(s) || isSessionDueToday(s))) return false
      if (statusFilter === 'OPEN' && !isSessionOpenFollowUp(s)) return false
      if (statusFilter === 'COMPLETED' && s.follow_up_status !== 'Completed') return false

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const haystack = [
          s.agent_name,
          s.coach_name,
          s.focus_areas,
          s.discussion_notes || '',
          s.commitments_agent || '',
          s.commitments_coach || '',
          s.follow_up_notes || '',
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    })
  }, [sessions, selectedCalendarDate, lobFilter, agentFilter, statusFilter, searchQuery, todayIso])

  const totalPages = Math.max(1, Math.ceil(filteredSessions.length / PAGE_SIZE))
  const paginatedSessions = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return filteredSessions.slice(start, start + PAGE_SIZE)
  }, [filteredSessions, currentPage])

  // Open Follow-ups for the right sidebar (FIXED: strictly open/pending, Overdue -> Due Today -> Upcoming)
  const openUpcomingFollowUps = useMemo(() => {
    return sessions
      .filter((s) => s.follow_up_date && s.follow_up_status !== 'Completed')
      .sort((a, b) => (a.follow_up_date || '').localeCompare(b.follow_up_date || ''))
      .slice(0, 6)
  }, [sessions])

  // Filtered PIP plans
  const filteredPipPlans = useMemo(() => {
    return pipPlans.filter((p) => {
      if (pipStatusFilter === 'ALL') return true
      if (pipStatusFilter === 'Active') return p.status === 'Active'
      if (pipStatusFilter === 'Successful') return p.status.includes('Successful')
      if (pipStatusFilter === 'Unsuccessful') return p.status.includes('Unsuccessful')
      return true
    })
  }, [pipPlans, pipStatusFilter])

  // Card expand/collapse logic: pending/overdue open by default, completed collapsed by default
  const isCardExpanded = (s: CoachingSession) => {
    if (expandedCards[s.id] !== undefined) return expandedCards[s.id]
    return s.follow_up_status !== 'Completed'
  }
  const toggleCardExpanded = (s: CoachingSession) => {
    const currently = isCardExpanded(s)
    setExpandedCards((prev) => ({ ...prev, [s.id]: !currently }))
  }
  const setAllCardsExpanded = (expanded: boolean) => {
    const next: Record<number, boolean> = {}
    paginatedSessions.forEach((s) => {
      next[s.id] = expanded
    })
    setExpandedCards((prev) => ({ ...prev, ...next }))
  }

  // Copy Coaching Summary to Clipboard (Outlook / Teams friendly)
  const handleCopySummary = async (s: CoachingSession) => {
    const summaryLines = [
      `Tabak Law, LLC — Coaching Session Summary`,
      `Specialist: ${s.agent_name}${s.agent_lob ? ` (${s.agent_lob})` : ''}`,
      `Coach: ${s.coach_name} | Date: ${s.session_date}`,
      `Focus Areas: ${s.focus_areas}`,
      s.linked_eval_score != null
        ? `Linked QA Call: ${s.linked_eval_score}% (${s.linked_eval_date}${s.linked_eval_call_id ? `, Call: ${s.linked_eval_call_id}` : ''})`
        : null,
      '',
      s.discussion_notes ? `Discussion Summary:\n${s.discussion_notes}` : null,
      s.commitments_agent ? `\nSpecialist Commitments:\n${s.commitments_agent}` : null,
      s.commitments_coach ? `\nCoach Commitments:\n${s.commitments_coach}` : null,
      s.follow_up_date
        ? `\nFollow-Up: ${s.follow_up_date} (${s.follow_up_status || 'Pending'})`
        : null,
      s.follow_up_notes ? `Follow-Up Outcome:\n${s.follow_up_notes}` : null,
    ].filter((l) => l !== null)

    try {
      await navigator.clipboard.writeText(summaryLines.join('\n'))
      showToast(`Copied coaching summary for ${s.agent_name} to clipboard!`)
    } catch {
      showToast('Could not copy automatically.', 'error')
    }
  }

  // Export filtered coaching sessions to Excel
  const handleExportXlsx = () => {
    if (filteredSessions.length === 0) {
      showToast('No coaching sessions match the current filters to export.', 'error')
      return
    }
    const rows = filteredSessions.map((s) => ({
      'Session Date': s.session_date,
      Specialist: s.agent_name,
      Division: s.agent_lob || 'VA',
      Coach: s.coach_name,
      'Focus Areas': s.focus_areas,
      'Linked QA Score': s.linked_eval_score != null ? `${s.linked_eval_score}%` : '',
      'Discussion Notes': s.discussion_notes || '',
      'Specialist Commitments': s.commitments_agent || '',
      'Coach Commitments': s.commitments_coach || '',
      'Follow-Up Date': s.follow_up_date || '',
      'Follow-Up Status': s.follow_up_status || (s.follow_up_date ? 'Pending' : 'None'),
      'Follow-Up Notes': s.follow_up_notes || '',
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Coaching Logs')
    XLSX.writeFile(wb, `Tabak_Law_Coaching_Logs_${todayIso}.xlsx`)
    showToast(`Exported ${rows.length} coaching session${rows.length === 1 ? '' : 's'} to Excel.`)
  }

  const handleDeleteSession = async (id: number) => {
    if (!confirm('Are you sure you want to delete this coaching log?')) return
    try {
      const res = await fetch(`/api/coaching?id=${id}`, { method: 'DELETE' })
      if (res.ok) {
        showToast('Coaching session deleted.')
        fetchSessions()
      } else {
        showToast('Failed to delete coaching session.', 'error')
      }
    } catch {
      showToast('Network error deleting session.', 'error')
    }
  }

  const handleUpdatePipStatus = async (id: number, status: string) => {
    try {
      const res = await fetch('/api/pip', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      })
      if (res.ok) {
        showToast(`PIP status updated to "${status}".`)
        fetchPipPlans()
      } else {
        showToast('Failed to update PIP status.', 'error')
      }
    } catch {
      showToast('Network error updating PIP.', 'error')
    }
  }

  const handleDeletePip = async (id: number) => {
    if (!confirm('Are you sure you want to delete this PIP plan?')) return
    try {
      const res = await fetch(`/api/pip?id=${id}`, { method: 'DELETE' })
      if (res.ok) {
        showToast('PIP plan deleted.')
        fetchPipPlans()
      } else {
        showToast('Failed to delete PIP plan.', 'error')
      }
    } catch {
      showToast('Network error deleting PIP.', 'error')
    }
  }

  const handleScheduleRequestClick = (request: any) => {
    setLogPrefill({
      agent_name: request.agent_name,
      session_date: request.preferred_date || todayIso,
      linked_evaluation_id: request.linked_evaluation_id ? String(request.linked_evaluation_id) : '',
      discussion_notes: `Feedback request session. Specialist notes: "${request.agent_notes}"`,
      coaching_request_id: request.id,
    })
    setShowLogModal(true)
  }

  // Follow-up status pill helper
  const getFollowUpStatusBadge = (sessionItem: CoachingSession) => {
    const { follow_up_date: dateStr, follow_up_status: status, follow_up_completed_at: completedAt } = sessionItem
    if (!dateStr && !completedAt) return null

    if (status === 'Completed') {
      return (
        <span style={{ fontSize: 10.5, fontWeight: 700, color: '#34d399', background: 'rgba(16,185,129,0.14)', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(16,185,129,0.3)' }}>
          ✅ Completed {completedAt ? `(${completedAt.slice(0, 10)})` : ''}
        </span>
      )
    }
    if (!dateStr) return null

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const targetDate = new Date(`${dateStr}T00:00:00`)
    const diffDays = Math.ceil((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))

    if (diffDays > 0) {
      return (
        <span style={{ fontSize: 10.5, fontWeight: 700, color: '#60a5fa', background: 'rgba(59,130,246,0.14)', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(59,130,246,0.3)' }}>
          🗓️ In {diffDays}d ({dateStr})
        </span>
      )
    }
    if (diffDays === 0) {
      return (
        <span style={{ fontSize: 10.5, fontWeight: 700, color: '#fbbf24', background: 'rgba(245,158,11,0.14)', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(245,158,11,0.35)' }}>
          ⏰ Due Today ({dateStr})
        </span>
      )
    }
    const absDays = Math.abs(diffDays)
    return (
      <span style={{ fontSize: 10.5, fontWeight: 700, color: '#f87171', background: 'rgba(239,68,68,0.15)', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(239,68,68,0.35)' }}>
        🚨 Overdue {absDays}d ({dateStr})
      </span>
    )
  }

  const getLobBadge = (lob?: string | null) => {
    const clean = (lob || 'VA').toUpperCase()
    const isSsd = clean === 'SSD'
    return (
      <span
        style={{
          fontSize: 10,
          fontWeight: 800,
          padding: '2px 7px',
          borderRadius: 6,
          background: isSsd ? 'rgba(56,189,248,0.14)' : 'rgba(184,33,5,0.18)',
          color: isSsd ? '#38bdf8' : '#fca5a5',
          border: `1px solid ${isSsd ? 'rgba(56,189,248,0.35)' : 'rgba(184,33,5,0.4)'}`,
        }}
      >
        {clean}
      </span>
    )
  }

  // PIP time progress stats
  const getPipTimeStats = (startStr: string, endStr: string) => {
    const start = new Date(`${startStr}T00:00:00`)
    const end = new Date(`${endStr}T00:00:00`)
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const totalDuration = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)))
    const elapsed = Math.ceil((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
    const clampedElapsed = Math.max(0, Math.min(totalDuration, elapsed))
    const pct = Math.round((clampedElapsed / totalDuration) * 100)
    return { total: totalDuration, elapsed: clampedElapsed, pct }
  }

  // Calendar math
  const year = calendarDate.getFullYear()
  const month = calendarDate.getMonth()
  const firstDay = new Date(year, month, 1)
  const startDay = firstDay.getDay()
  const totalDays = new Date(year, month + 1, 0).getDate()
  const prevMonthTotalDays = new Date(year, month, 0).getDate()

  const getCellDateString = (day: number) =>
    `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`

  const followUpSessionsMap: Record<string, CoachingSession[]> = {}
  sessions.forEach((s) => {
    if (s.follow_up_date) {
      if (!followUpSessionsMap[s.follow_up_date]) followUpSessionsMap[s.follow_up_date] = []
      followUpSessionsMap[s.follow_up_date].push(s)
    }
  })

  const pendingRequestsMap: Record<string, any[]> = {}
  requests.forEach((r) => {
    if (r.status === 'Pending' && r.preferred_date) {
      if (!pendingRequestsMap[r.preferred_date]) pendingRequestsMap[r.preferred_date] = []
      pendingRequestsMap[r.preferred_date].push(r)
    }
  })

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    lobFilter !== 'ALL' ||
    agentFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    Boolean(selectedCalendarDate)

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Navigation />

      <main style={{ flex: 1, marginLeft: 'var(--sidebar-width)', padding: '32px 32px', maxWidth: 1320 }}>
        {/* 1. Proper Page Header + Role-Aware Actions */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 22, flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <span style={{ fontSize: 26 }}>🎯</span>
              <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em', margin: 0 }}>
                Coaching &amp; PIP Hub
              </h1>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, margin: 0 }}>
              {isMaster
                ? 'Log 1-on-1 coaching check-ins, track follow-up commitments, manage specialist feedback requests, and oversee PIP milestones across VA & SSD.'
                : 'Review your coaching takeaways, track commitments and PIP goals, or request a 1-on-1 coaching session anytime.'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            {isMaster ? (
              <>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '8px 14px', fontSize: 12.5, fontWeight: 700 }}
                  onClick={handleExportXlsx}
                >
                  📤 Export XLSX
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{
                    padding: '8px 15px',
                    fontSize: 12.5,
                    fontWeight: 700,
                    background: 'rgba(236,72,153,0.12)',
                    borderColor: 'rgba(236,72,153,0.35)',
                    color: '#f472b6',
                  }}
                  onClick={() => setShowPipModal(true)}
                >
                  📈 Initiate PIP Plan
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ padding: '8px 16px', fontSize: 12.5, fontWeight: 700 }}
                  onClick={() => {
                    setLogPrefill(null)
                    setShowLogModal(true)
                  }}
                >
                  ✏️ Log Coaching Check-in
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '9px 18px', fontSize: 13, fontWeight: 700 }}
                onClick={() => setShowRequestModal(true)}
              >
                🙋‍♂️ Request 1-on-1 Coaching
              </button>
            )}
          </div>
        </div>

        {/* Toast Feedback Banner */}
        {toast && (
          <div
            className="fade-in"
            style={{
              background: toast.type === 'success' ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
              border: `1px solid ${toast.type === 'success' ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'}`,
              color: toast.type === 'success' ? '#34d399' : '#f87171',
              borderRadius: 10,
              padding: '11px 16px',
              marginBottom: 18,
              fontSize: 13,
              fontWeight: 600,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>{toast.type === 'success' ? '✅ ' : '❌ '}{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 700 }}>
              ✕
            </button>
          </div>
        )}

        {/* 2. 4-Card KPI Summary Strip */}
        <div className="responsive-grid-4" style={{ marginBottom: 22 }}>
          <div
            className="glass-card"
            onClick={() => { setHubTab('coaching'); setStatusFilter('ALL'); setSelectedCalendarDate(null) }}
            style={{ padding: '16px 20px', borderLeft: '4px solid #b82105', cursor: 'pointer' }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              📝 Coaching Sessions
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#fff', margin: '4px 0 2px' }}>
              {sessions.length}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              {completedFollowUpsCount} follow-up{completedFollowUpsCount === 1 ? '' : 's'} closed
            </div>
          </div>

          <div
            className="glass-card"
            onClick={() => { setHubTab('coaching'); setStatusFilter('OPEN'); setSelectedCalendarDate(null) }}
            style={{ padding: '16px 20px', borderLeft: '4px solid #3b82f6', cursor: 'pointer' }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              🗓️ Open Follow-Ups
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#60a5fa', margin: '4px 0 2px' }}>
              {openFollowUpsCount}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              {dueTodayFollowUpsCount > 0 ? `${dueTodayFollowUpsCount} due today` : 'Click to filter open items'}
            </div>
          </div>

          <div
            className="glass-card"
            onClick={() => { setHubTab('coaching'); setStatusFilter('OVERDUE'); setSelectedCalendarDate(null) }}
            style={{
              padding: '16px 20px',
              borderLeft: `4px solid ${overdueFollowUpsCount > 0 ? '#ef4444' : '#10b981'}`,
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              🚨 Overdue Reviews
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: overdueFollowUpsCount > 0 ? '#f87171' : '#34d399', margin: '4px 0 2px' }}>
              {overdueFollowUpsCount}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              {overdueFollowUpsCount > 0 ? 'Requires immediate check-in' : 'All follow-ups on track'}
            </div>
          </div>

          <div
            className="glass-card"
            onClick={() => setHubTab(pendingRequestsCount > 0 ? 'requests' : 'pip')}
            style={{ padding: '16px 20px', borderLeft: '4px solid #ec4899', cursor: 'pointer' }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              📈 Active PIPs &amp; Requests
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#f472b6', margin: '4px 0 2px' }}>
              {activePipsCount} <span style={{ fontSize: 14, fontWeight: 600, color: '#fbbf24' }}>· {pendingRequestsCount} req</span>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              {activePipsCount} active PIP{activePipsCount === 1 ? '' : 's'} · {pendingRequestsCount} pending request{pendingRequestsCount === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        {/* 3. Hub Navigation Tabs */}
        <div
          className="glass-card"
          style={{
            padding: '6px 10px',
            display: 'inline-flex',
            gap: 6,
            marginBottom: 20,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            onClick={() => setHubTab('coaching')}
            style={{
              background: hubTab === 'coaching' ? '#b82105' : 'transparent',
              color: hubTab === 'coaching' ? '#fff' : '#94a3b8',
              border: 'none',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 700,
              padding: '8px 16px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
            }}
          >
            <span>🎯 Coaching Tracker</span>
            {overdueFollowUpsCount > 0 && (
              <span style={{ background: '#ef4444', color: '#fff', fontSize: 10, fontWeight: 800, borderRadius: 999, padding: '1px 6px' }}>
                {overdueFollowUpsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setHubTab('pip')}
            style={{
              background: hubTab === 'pip' ? '#be185d' : 'transparent',
              color: hubTab === 'pip' ? '#fff' : '#94a3b8',
              border: 'none',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 700,
              padding: '8px 16px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
            }}
          >
            <span>📈 PIP Plans ({pipPlans.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setHubTab('requests')}
            style={{
              background: hubTab === 'requests' ? '#d97706' : 'transparent',
              color: hubTab === 'requests' ? '#fff' : '#94a3b8',
              border: 'none',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 700,
              padding: '8px 16px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
            }}
          >
            <span>🙋‍♂️ {isMaster ? 'Feedback Requests' : 'My Coaching Requests'}</span>
            {pendingRequestsCount > 0 && (
              <span style={{ background: '#f59e0b', color: '#000', fontSize: 10, fontWeight: 800, borderRadius: 999, padding: '1px 6px' }}>
                {pendingRequestsCount}
              </span>
            )}
          </button>
        </div>

        {/* ═══════════════════════════════════════════════ */}
        {/* VIEW 1: COACHING TRACKER                        */}
        {/* ═══════════════════════════════════════════════ */}
        {hubTab === 'coaching' && (
          <>
            {/* Overdue & Due-Today Alert Banner */}
            {(overdueFollowUpsCount > 0 || dueTodayFollowUpsCount > 0) && (
              <div
                className="glass-card fade-in"
                style={{
                  padding: '13px 18px',
                  marginBottom: 18,
                  background: overdueFollowUpsCount > 0 ? 'rgba(239,68,68,0.1)' : 'rgba(245,158,11,0.1)',
                  border: `1px solid ${overdueFollowUpsCount > 0 ? 'rgba(239,68,68,0.35)' : 'rgba(245,158,11,0.35)'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                  <span style={{ fontSize: 18 }}>{overdueFollowUpsCount > 0 ? '🚨' : '⏰'}</span>
                  <div>
                    <strong style={{ color: overdueFollowUpsCount > 0 ? '#f87171' : '#fbbf24' }}>
                      Coaching Follow-Up Aging Alert:
                    </strong>{' '}
                    <span style={{ color: '#e2e8f0' }}>
                      {overdueFollowUpsCount > 0 && (
                        <><strong>{overdueFollowUpsCount}</strong> overdue follow-up{overdueFollowUpsCount === 1 ? '' : 's'}</>
                      )}
                      {overdueFollowUpsCount > 0 && dueTodayFollowUpsCount > 0 && ' and '}
                      {dueTodayFollowUpsCount > 0 && (
                        <><strong>{dueTodayFollowUpsCount}</strong> due today</>
                      )}.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter((prev) => (prev === 'OVERDUE' ? 'ALL' : 'OVERDUE'))
                    setSelectedCalendarDate(null)
                  }}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: statusFilter === 'OVERDUE' ? 'rgba(255,255,255,0.12)' : (overdueFollowUpsCount > 0 ? '#ef4444' : '#f59e0b'),
                    color: '#fff',
                    border: 'none',
                  }}
                >
                  {statusFilter === 'OVERDUE' ? '✕ Show All Sessions' : '🔍 Filter Overdue & Due Today'}
                </button>
              </div>
            )}

            {/* Main 2-Column Split: Coaching Feed (Left) + Calendar & Open Follow-ups (Right) */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 22, alignItems: 'start' }}>
              {/* LEFT: Filter Bar + Scannable Session Cards */}
              <div>
                {/* Search & Filter Toolbar */}
                <div className="glass-card" style={{ padding: '14px 16px', marginBottom: 16 }}>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
                    <input
                      type="text"
                      className="input-field"
                      placeholder="🔍 Search specialist, focus area, notes..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      style={{ flex: 1, minWidth: 190, margin: 0, fontSize: 12.5, padding: '7px 12px' }}
                    />

                    {isMaster && (
                      <>
                        <select
                          value={lobFilter}
                          onChange={(e) => setLobFilter(e.target.value as any)}
                          className="input-field"
                          style={{ width: 130, margin: 0, fontSize: 12.5, padding: '7px 10px', background: 'rgba(255,255,255,0.05)', color: '#fff' }}
                        >
                          <option value="ALL" style={DARK_OPTION_STYLE}>All Teams</option>
                          <option value="VA" style={DARK_OPTION_STYLE}>VA Intake</option>
                          <option value="SSD" style={DARK_OPTION_STYLE}>SSD Intake</option>
                        </select>

                        <select
                          value={agentFilter}
                          onChange={(e) => setAgentFilter(e.target.value)}
                          className="input-field"
                          style={{ width: 170, margin: 0, fontSize: 12.5, padding: '7px 10px', background: 'rgba(255,255,255,0.05)', color: '#fff' }}
                        >
                          <option value="ALL" style={DARK_OPTION_STYLE}>All Specialists</option>
                          {sessionSpecialists.map((name) => (
                            <option key={name} value={name} style={DARK_OPTION_STYLE}>{name}</option>
                          ))}
                        </select>
                      </>
                    )}
                  </div>

                  {/* Status Pills + Expand/Collapse Controls */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {([
                        { id: 'ALL', label: `All (${sessions.length})` },
                        { id: 'OPEN', label: `Open (${openFollowUpsCount})` },
                        { id: 'OVERDUE', label: `Overdue (${overdueFollowUpsCount + dueTodayFollowUpsCount})` },
                        { id: 'COMPLETED', label: `Completed (${completedFollowUpsCount})` },
                      ] as const).map((pill) => (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setStatusFilter(pill.id)}
                          style={{
                            padding: '4px 10px',
                            borderRadius: 999,
                            fontSize: 11.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                            background: statusFilter === pill.id ? 'rgba(184,33,5,0.22)' : 'rgba(255,255,255,0.04)',
                            color: statusFilter === pill.id ? '#fca5a5' : '#94a3b8',
                            border: statusFilter === pill.id ? '1px solid rgba(239,68,68,0.45)' : '1px solid rgba(255,255,255,0.08)',
                          }}
                        >
                          {pill.label}
                        </button>
                      ))}
                    </div>

                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 11.5 }}>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('')
                            setLobFilter('ALL')
                            setAgentFilter('ALL')
                            setStatusFilter('ALL')
                            setSelectedCalendarDate(null)
                          }}
                          style={{ background: 'none', border: 'none', color: '#f87171', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                        >
                          ✕ Reset Filters
                        </button>
                      )}
                      {paginatedSessions.length > 0 && (
                        <div style={{ display: 'flex', gap: 8, color: '#94a3b8' }}>
                          <button type="button" onClick={() => setAllCardsExpanded(true)} style={{ background: 'none', border: 'none', color: '#60a5fa', cursor: 'pointer', fontSize: 11, fontWeight: 600, padding: 0 }}>
                            Expand All
                          </button>
                          <span>·</span>
                          <button type="button" onClick={() => setAllCardsExpanded(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 11, fontWeight: 600, padding: 0 }}>
                            Collapse All
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Calendar Date Context Callout (if selected) */}
                {selectedCalendarDate && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, padding: '8px 14px', borderRadius: 8, background: 'rgba(184,33,5,0.12)', border: '1px solid rgba(184,33,5,0.3)', fontSize: 12.5 }}>
                    <span>📅 Showing sessions scheduled for <strong>{selectedCalendarDate}</strong></span>
                    <button
                      type="button"
                      onClick={() => setSelectedCalendarDate(null)}
                      style={{ background: 'none', border: 'none', color: '#fca5a5', fontWeight: 700, cursor: 'pointer', fontSize: 11.5 }}
                    >
                      ✕ Clear Date
                    </button>
                  </div>
                )}

                {selectedCalendarDate && pendingRequestsMap[selectedCalendarDate]?.length > 0 && (
                  <div className="glass-card fade-in" style={{ padding: '16px 20px', marginBottom: 16, borderColor: 'rgba(245, 158, 11, 0.35)', background: 'rgba(245, 158, 11, 0.04)' }}>
                    <h4 style={{ fontSize: 13, fontWeight: 700, color: '#fbbf24', margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>🙋‍♂️ Feedback Requests Preferred on {selectedCalendarDate}</span>
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {pendingRequestsMap[selectedCalendarDate].map((req: any) => (
                        <div key={req.id} style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.06)', padding: 12, borderRadius: 10 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <span style={{ fontWeight: 700, color: '#fff', fontSize: 13 }}>{req.agent_name}</span>
                            {req.linked_eval_score != null && (
                              <span style={{ fontSize: 11, color: '#a78bfa', background: 'rgba(167,139,250,0.12)', padding: '2px 7px', borderRadius: 5 }}>
                                QA Score: {req.linked_eval_score}%
                              </span>
                            )}
                          </div>
                          <p style={{ color: '#94a3b8', fontSize: 12, margin: '0 0 8px', fontStyle: 'italic' }}>
                            &quot;{req.agent_notes}&quot;
                          </p>
                          {isMaster && (
                            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                              <button type="button" className="btn-secondary" style={{ padding: '4px 10px', fontSize: 11, color: '#f87171', borderColor: 'rgba(239,68,68,0.35)' }} onClick={() => setDeclineRequestId(req.id)}>
                                Decline
                              </button>
                              <button type="button" className="btn-primary" style={{ padding: '4px 12px', fontSize: 11 }} onClick={() => handleScheduleRequestClick(req)}>
                                📅 Schedule Session
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Sessions Feed */}
                {loading ? (
                  <div className="glass-card" style={{ textAlign: 'center', padding: 50, color: '#94a3b8', fontSize: 13 }}>
                    ⏳ Loading coaching sessions…
                  </div>
                ) : paginatedSessions.length === 0 ? (
                  <div className="glass-card" style={{ textAlign: 'center', padding: 50, color: '#94a3b8' }}>
                    <span style={{ fontSize: 34 }}>🎯</span>
                    <p style={{ marginTop: 10, fontSize: 13.5, fontWeight: 600 }}>
                      {hasActiveFilters ? 'No coaching sessions match your filters.' : 'No coaching check-ins logged yet.'}
                    </p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {paginatedSessions.map((s) => {
                      const overdue = isSessionOverdue(s)
                      const dueToday = isSessionDueToday(s)
                      const expanded = isCardExpanded(s)

                      return (
                        <div
                          key={s.id}
                          className="glass-card fade-in"
                          style={{
                            padding: '16px 20px',
                            borderLeft: overdue
                              ? '4px solid #ef4444'
                              : dueToday
                                ? '4px solid #f59e0b'
                                : s.follow_up_status === 'Completed'
                                  ? '4px solid #10b981'
                                  : '4px solid #b82105',
                            background: overdue ? 'rgba(239,68,68,0.04)' : undefined,
                          }}
                        >
                          {/* Scannable Header Row (click to expand/collapse) */}
                          <div
                            onClick={() => toggleCardExpanded(s)}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 12,
                              cursor: 'pointer',
                              flexWrap: 'wrap',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flexWrap: 'wrap' }}>
                              {/* Agent Avatar */}
                              <div
                                style={{
                                  width: 34,
                                  height: 34,
                                  borderRadius: '50%',
                                  background: (s.agent_lob || 'VA') === 'SSD'
                                    ? 'linear-gradient(135deg, #0284c7, #2563eb)'
                                    : 'linear-gradient(135deg, #b82105, #dc2626)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: 13,
                                  fontWeight: 800,
                                  color: '#fff',
                                  flexShrink: 0,
                                }}
                              >
                                {s.agent_name.charAt(0).toUpperCase()}
                              </div>

                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: 14.5, fontWeight: 800, color: '#fff' }}>{s.agent_name}</span>
                                  {getLobBadge(s.agent_lob)}
                                  {s.linked_eval_score != null && (
                                    <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 6, background: 'rgba(167,139,250,0.14)', color: '#c4b5fd', border: '1px solid rgba(167,139,250,0.3)' }}>
                                      📋 QA {s.linked_eval_score}%
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
                                  Coach: <strong style={{ color: '#cbd5e1' }}>{s.coach_name}</strong> · Logged {s.session_date}
                                </div>
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              {getFollowUpStatusBadge(s)}
                              <button
                                type="button"
                                aria-label={expanded ? 'Collapse session' : 'Expand session'}
                                style={{
                                  background: 'rgba(255,255,255,0.05)',
                                  border: '1px solid rgba(255,255,255,0.1)',
                                  color: '#94a3b8',
                                  borderRadius: 6,
                                  padding: '3px 8px',
                                  fontSize: 11,
                                  cursor: 'pointer',
                                  fontWeight: 700,
                                }}
                              >
                                {expanded ? '▲ Less' : '▼ Details'}
                              </button>
                            </div>
                          </div>

                          {/* Focus Area Chips (always visible for quick scan) */}
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                            {s.focus_areas.split(',').map((area) => (
                              <span
                                key={area}
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  color: '#cbd5e1',
                                  background: 'rgba(255,255,255,0.06)',
                                  border: '1px solid rgba(255,255,255,0.1)',
                                  padding: '2px 9px',
                                  borderRadius: 999,
                                }}
                              >
                                {area.trim()}
                              </span>
                            ))}
                          </div>

                          {/* Compact 2-Line Preview when Collapsed */}
                          {!expanded && s.discussion_notes && (
                            <div
                              style={{
                                marginTop: 8,
                                fontSize: 12,
                                color: '#94a3b8',
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                                lineHeight: 1.45,
                              }}
                            >
                              {s.discussion_notes}
                            </div>
                          )}

                          {/* Expanded Full Details */}
                          {expanded && (
                            <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                              {s.linked_evaluation_id && (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 6, padding: '6px 10px', fontSize: 11.5, color: '#cbd5e1', marginBottom: 12 }}>
                                  <span>📋 Linked Call Grade:</span>
                                  <strong style={{ color: '#f87171' }}>{s.linked_eval_score}%</strong>
                                  <span style={{ color: '#64748b' }}>({s.linked_eval_date})</span>
                                  {s.linked_eval_call_id && <span style={{ color: '#94a3b8' }}>Call: {s.linked_eval_call_id}</span>}
                                </div>
                              )}

                              {s.discussion_notes && (
                                <div style={{ marginBottom: 14 }}>
                                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 4 }}>
                                    Discussion Summary
                                  </div>
                                  <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
                                    {s.discussion_notes}
                                  </div>
                                </div>
                              )}

                              {s.follow_up_notes && (
                                <div style={{ marginBottom: 14, padding: '10px 14px', background: 'rgba(16,185,129,0.07)', border: '1px solid rgba(16,185,129,0.22)', borderRadius: 8 }}>
                                  <div style={{ fontSize: 11, fontWeight: 700, color: '#34d399', textTransform: 'uppercase', marginBottom: 4 }}>
                                    📌 Follow-Up Outcome Notes
                                  </div>
                                  <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                                    {s.follow_up_notes}
                                  </div>
                                </div>
                              )}

                              <div className="responsive-grid-2" style={{ gap: 14, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                                <div style={{ padding: 12, borderRadius: 8, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
                                  <div style={{ fontSize: 11, fontWeight: 700, color: '#c4b5fd', textTransform: 'uppercase', marginBottom: 6 }}>
                                    📝 Specialist Commitments
                                  </div>
                                  {s.commitments_agent ? (
                                    <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.5 }}>
                                      {s.commitments_agent.split('\n').filter(Boolean).map((item, idx) => (
                                        <div key={idx} style={{ display: 'flex', gap: 7, marginBottom: 4 }}>
                                          <span style={{ color: '#a78bfa' }}>▪</span>
                                          <span>{item}</span>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <span style={{ fontSize: 11.5, color: '#64748b', fontStyle: 'italic' }}>No commitments logged</span>
                                  )}
                                </div>

                                <div style={{ padding: 12, borderRadius: 8, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
                                  <div style={{ fontSize: 11, fontWeight: 700, color: '#34d399', textTransform: 'uppercase', marginBottom: 6 }}>
                                    🤝 Coach Commitments
                                  </div>
                                  {s.commitments_coach ? (
                                    <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.5 }}>
                                      {s.commitments_coach.split('\n').filter(Boolean).map((item, idx) => (
                                        <div key={idx} style={{ display: 'flex', gap: 7, marginBottom: 4 }}>
                                          <span style={{ color: '#10b981' }}>▪</span>
                                          <span>{item}</span>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <span style={{ fontSize: 11.5, color: '#64748b', fontStyle: 'italic' }}>No commitments logged</span>
                                  )}
                                </div>
                              </div>

                              {/* Action Footer */}
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.05)', flexWrap: 'wrap', gap: 8 }}>
                                <div style={{ fontSize: 11, color: '#64748b' }}>
                                  {s.last_edited_by && `Last edited by ${s.last_edited_by} (${s.updated_at?.slice(0, 10)})`}
                                </div>

                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                  <button
                                    type="button"
                                    onClick={() => handleCopySummary(s)}
                                    style={{ background: 'rgba(255,255,255,0.05)', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.1)', padding: '5px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                                  >
                                    📋 Copy Summary
                                  </button>

                                  {isMaster && s.follow_up_date && s.follow_up_status !== 'Completed' && (
                                    <button
                                      type="button"
                                      onClick={() => setCompletingFollowUpSession(s)}
                                      style={{ background: 'rgba(16,185,129,0.15)', color: '#34d399', border: '1px solid rgba(16,185,129,0.35)', padding: '5px 12px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                                    >
                                      ✅ Complete Follow-up
                                    </button>
                                  )}

                                  {isMaster && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setEditingSession(s)}
                                        style={{ background: 'rgba(255,255,255,0.06)', color: '#fff', border: '1px solid rgba(255,255,255,0.12)', padding: '5px 11px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                                      >
                                        ✏️ Edit
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteSession(s.id)}
                                        style={{ background: 'rgba(239,68,68,0.1)', color: '#f87171', border: '1px solid rgba(239,68,68,0.25)', padding: '5px 9px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                                      >
                                        🗑️
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}

                    {/* Pagination */}
                    {totalPages > 1 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, padding: '10px 4px', fontSize: 12, color: 'var(--text-secondary)' }}>
                        <span>
                          Showing <strong>{(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredSessions.length)}</strong> of <strong>{filteredSessions.length}</strong> sessions
                        </span>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: '4px 10px', fontSize: 11.5, opacity: currentPage === 1 ? 0.4 : 1 }}
                            disabled={currentPage === 1}
                            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                          >
                            ◀ Prev
                          </button>
                          <span>Page <strong>{currentPage}</strong> / {totalPages}</span>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: '4px 10px', fontSize: 11.5, opacity: currentPage === totalPages ? 0.4 : 1 }}
                            disabled={currentPage === totalPages}
                            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                          >
                            Next ▶
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* RIGHT SIDEBAR: Interactive Calendar + Fixed Open Follow-Ups */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Mini Calendar */}
                <div className="glass-card fade-in" style={{ padding: '18px 16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <button
                      type="button"
                      onClick={() => setCalendarDate(new Date(year, month - 1, 1))}
                      style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 6, color: '#cbd5e1', fontSize: 13, cursor: 'pointer', padding: '3px 8px' }}
                    >
                      ◀
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>{MONTH_NAMES[month]} {year}</span>
                      <button
                        type="button"
                        onClick={() => setCalendarDate(new Date())}
                        style={{ background: 'none', border: 'none', color: '#60a5fa', fontSize: 10.5, fontWeight: 700, cursor: 'pointer', padding: 0 }}
                      >
                        Today
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCalendarDate(new Date(year, month + 1, 1))}
                      style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 6, color: '#cbd5e1', fontSize: 13, cursor: 'pointer', padding: '3px 8px' }}
                    >
                      ▶
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, textAlign: 'center', marginBottom: 6 }}>
                    {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                      <span key={d} style={{ fontSize: 10, fontWeight: 700, color: '#64748b' }}>{d}</span>
                    ))}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
                    {Array.from({ length: startDay }).map((_, idx) => (
                      <div key={`prev-${idx}`} style={{ height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: 'rgba(255,255,255,0.12)' }}>
                        {prevMonthTotalDays - startDay + idx + 1}
                      </div>
                    ))}
                    {Array.from({ length: totalDays }).map((_, idx) => {
                      const dayVal = idx + 1
                      const cellDateString = getCellDateString(dayVal)
                      const isTodayCell = cellDateString === todayIso
                      const dayFollowUps = followUpSessionsMap[cellDateString] || []
                      const hasOpenFollowUp = dayFollowUps.some((s) => s.follow_up_status !== 'Completed')
                      const hasAnyFollowUp = dayFollowUps.length > 0
                      const dayPendingRequests = pendingRequestsMap[cellDateString] || []
                      const hasPendingRequest = dayPendingRequests.length > 0
                      const isClickable = hasAnyFollowUp || hasPendingRequest
                      const isSelected = selectedCalendarDate === cellDateString

                      return (
                        <div
                          key={`curr-${dayVal}`}
                          onClick={() => isClickable && setSelectedCalendarDate(isSelected ? null : cellDateString)}
                          title={
                            isClickable
                              ? `${dayFollowUps.length} follow-up(s), ${dayPendingRequests.length} request(s)`
                              : undefined
                          }
                          style={{
                            height: 34,
                            position: 'relative',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 11.5,
                            fontWeight: isTodayCell || isClickable ? 800 : 500,
                            color: isSelected ? '#fff' : isTodayCell ? '#fff' : hasOpenFollowUp ? '#fca5a5' : hasPendingRequest ? '#fbbf24' : '#cbd5e1',
                            background: isSelected
                              ? 'rgba(184, 33, 5, 0.35)'
                              : hasOpenFollowUp
                                ? 'rgba(184, 33, 5, 0.12)'
                                : hasPendingRequest
                                  ? 'rgba(245,158,11,0.08)'
                                  : 'transparent',
                            border: isSelected
                              ? '1.5px solid #ef4444'
                              : isTodayCell
                                ? '1.5px solid rgba(255,255,255,0.65)'
                                : hasPendingRequest
                                  ? '1px solid rgba(245,158,11,0.35)'
                                  : hasAnyFollowUp
                                    ? '1px solid rgba(184,33,5,0.28)'
                                    : '1px solid transparent',
                            borderRadius: 7,
                            cursor: isClickable ? 'pointer' : 'default',
                          }}
                        >
                          <span>{dayVal}</span>
                          {hasAnyFollowUp && (
                            <span
                              style={{
                                position: 'absolute',
                                bottom: 3,
                                width: 4.5,
                                height: 4.5,
                                borderRadius: '50%',
                                background: hasOpenFollowUp ? '#ef4444' : '#10b981',
                              }}
                            />
                          )}
                          {hasPendingRequest && (
                            <span
                              style={{
                                position: 'absolute',
                                top: 3,
                                right: 3,
                                width: 4.5,
                                height: 4.5,
                                borderRadius: '50%',
                                background: '#f59e0b',
                              }}
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>

                  {/* Calendar Legend */}
                  <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.06)', fontSize: 10.5, color: '#94a3b8' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#ef4444' }} /> Open Follow-up
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#f59e0b' }} /> Request
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} /> Done
                    </span>
                  </div>
                </div>

                {/* FIXED & INTERACTIVE Open Follow-Ups Widget */}
                <div className="glass-card fade-in" style={{ padding: '18px 16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <h3 style={{ fontSize: 13, fontWeight: 800, color: '#e2e8f0', margin: 0 }}>
                      ⏰ Open Follow-Ups ({openFollowUpsCount})
                    </h3>
                    {openFollowUpsCount > 0 && (
                      <span style={{ fontSize: 10.5, color: '#64748b' }}>
                        {isMaster ? 'Click to complete' : 'Click to view'}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                    {openUpcomingFollowUps.map((s) => (
                      <div
                        key={s.id}
                        onClick={() => {
                          if (isMaster) {
                            setCompletingFollowUpSession(s)
                          } else {
                            setSelectedCalendarDate(s.follow_up_date)
                          }
                        }}
                        style={{
                          padding: '10px 12px',
                          background: isSessionOverdue(s) ? 'rgba(239,68,68,0.07)' : 'rgba(255,255,255,0.025)',
                          border: `1px solid ${isSessionOverdue(s) ? 'rgba(239,68,68,0.3)' : 'rgba(255,255,255,0.06)'}`,
                          borderRadius: 9,
                          cursor: 'pointer',
                          transition: 'background 0.15s',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#fff' }}>{s.agent_name}</span>
                          {getLobBadge(s.agent_lob)}
                        </div>
                        <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>
                          Coach: {s.coach_name}
                        </div>
                        {getFollowUpStatusBadge(s)}
                      </div>
                    ))}
                    {openUpcomingFollowUps.length === 0 && (
                      <div style={{ textAlign: 'center', padding: '16px 8px', fontSize: 12, color: '#34d399', background: 'rgba(16,185,129,0.06)', borderRadius: 8, border: '1px solid rgba(16,185,129,0.2)' }}>
                        🎉 All coaching follow-ups are up to date!
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* ═══════════════════════════════════════════════ */}
        {/* VIEW 2: PIP PLANS PIPELINE                      */}
        {/* ═══════════════════════════════════════════════ */}
        {hubTab === 'pip' && (
          <div className="fade-in">
            {/* PIP Status Filter Pills */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {([
                  { id: 'ALL', label: `All PIPs (${pipPlans.length})` },
                  { id: 'Active', label: `Active (${activePipsCount})` },
                  { id: 'Successful', label: `Successful (${pipPlans.filter((p) => p.status.includes('Successful')).length})` },
                  { id: 'Unsuccessful', label: `Unsuccessful (${pipPlans.filter((p) => p.status.includes('Unsuccessful')).length})` },
                ] as const).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setPipStatusFilter(pill.id)}
                    style={{
                      padding: '6px 13px',
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: pipStatusFilter === pill.id ? 'rgba(236,72,153,0.2)' : 'rgba(255,255,255,0.04)',
                      color: pipStatusFilter === pill.id ? '#f472b6' : '#94a3b8',
                      border: pipStatusFilter === pill.id ? '1px solid rgba(236,72,153,0.45)' : '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            {pipLoading ? (
              <div className="glass-card" style={{ textAlign: 'center', padding: 50, color: '#94a3b8' }}>⏳ Loading PIP plans…</div>
            ) : filteredPipPlans.length === 0 ? (
              <div className="glass-card" style={{ textAlign: 'center', padding: 50, color: '#94a3b8' }}>
                <span style={{ fontSize: 34 }}>📈</span>
                <p style={{ marginTop: 10, fontSize: 13.5 }}>No PIP plans found for this filter.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                {filteredPipPlans.map((plan) => {
                  const timeStats = getPipTimeStats(plan.start_date, plan.end_date)
                  const isTargetMet = plan.current_avg_score != null && plan.current_avg_score >= plan.target_score
                  const scorePctOfTarget =
                    plan.current_avg_score != null && plan.target_score > 0
                      ? Math.min(100, Math.round((plan.current_avg_score / plan.target_score) * 100))
                      : 0
                  const statusAccent =
                    plan.status === 'Active' ? '#f59e0b' : plan.status.includes('Successful') ? '#10b981' : '#ef4444'

                  return (
                    <div
                      key={plan.id}
                      className="glass-card fade-in"
                      style={{
                        padding: '22px 26px',
                        borderLeft: `4px solid ${statusAccent}`,
                        position: 'relative',
                      }}
                    >
                      {isMaster && (
                        <button
                          type="button"
                          onClick={() => handleDeletePip(plan.id)}
                          title="Delete PIP"
                          style={{ position: 'absolute', top: 16, right: 18, background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 14 }}
                        >
                          🗑️
                        </button>
                      )}

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 16, paddingRight: 28 }}>
                        <span style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>{plan.agent_name}</span>
                        {getLobBadge(plan.agent_lob)}
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: statusAccent, background: `${statusAccent}1a`, border: `1px solid ${statusAccent}44`, padding: '2px 9px', borderRadius: 6 }}>
                          {plan.status}
                        </span>
                        <span style={{ fontSize: 11.5, color: '#94a3b8' }}>
                          Initiated by <strong>{plan.creator_name}</strong> · {plan.start_date} → {plan.end_date} · {plan.check_in_frequency || 'Weekly'}
                        </span>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 24 }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                          {/* Time Elapsed Progress Bar */}
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#94a3b8', marginBottom: 5 }}>
                              <span>PIP Timeline Progress</span>
                              <strong style={{ color: '#e2e8f0' }}>Day {timeStats.elapsed} of {timeStats.total} ({timeStats.pct}%)</strong>
                            </div>
                            <div style={{ height: 8, background: 'rgba(255,255,255,0.06)', borderRadius: 999, overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: `${timeStats.pct}%`, background: statusAccent, borderRadius: 999 }} />
                            </div>
                          </div>

                          {/* Target QA Score Attainment Bar */}
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#94a3b8', marginBottom: 5 }}>
                              <span>QA Target Attainment</span>
                              <strong style={{ color: plan.current_avg_score == null ? '#64748b' : isTargetMet ? '#34d399' : '#fbbf24' }}>
                                {plan.current_avg_score != null
                                  ? `${plan.current_avg_score}% / ${plan.target_score}% Target (${isTargetMet ? 'Target Met!' : `${(plan.target_score - plan.current_avg_score).toFixed(1)} pts to goal`})`
                                  : `No evals yet (Target: ${plan.target_score}%)`}
                              </strong>
                            </div>
                            <div style={{ height: 8, background: 'rgba(255,255,255,0.06)', borderRadius: 999, overflow: 'hidden' }}>
                              <div
                                style={{
                                  height: '100%',
                                  width: `${scorePctOfTarget}%`,
                                  background: isTargetMet ? '#10b981' : scorePctOfTarget >= 85 ? '#f59e0b' : '#ef4444',
                                  borderRadius: 999,
                                  transition: 'width 0.3s ease',
                                }}
                              />
                            </div>
                          </div>

                          {plan.notes && (
                            <div>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 4 }}>Plan Objectives</div>
                              <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{plan.notes}</div>
                            </div>
                          )}

                          {plan.attachment_path && (
                            <div>
                              <a
                                href={plan.attachment_path}
                                target="_blank"
                                rel="noreferrer"
                                className="btn-secondary"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '7px 14px', fontSize: 12, textDecoration: 'none' }}
                              >
                                📄 Open Signed PIP Document (PDF)
                              </a>
                            </div>
                          )}
                        </div>

                        {/* Right Column: Evaluations During PIP */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                            <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 10, padding: '12px 14px' }}>
                              <div style={{ fontSize: 11, color: '#94a3b8' }}>Target QA</div>
                              <div style={{ fontSize: 22, fontWeight: 800, color: '#fff' }}>{plan.target_score}%</div>
                            </div>
                            <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 10, padding: '12px 14px' }}>
                              <div style={{ fontSize: 11, color: '#94a3b8' }}>Current PIP Avg</div>
                              <div style={{ fontSize: 22, fontWeight: 800, color: plan.current_avg_score != null ? (isTargetMet ? '#34d399' : '#f87171') : '#64748b' }}>
                                {plan.current_avg_score != null ? `${plan.current_avg_score}%` : 'N/A'}
                              </div>
                            </div>
                          </div>

                          <div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 6 }}>
                              Evaluations During PIP ({plan.evaluations?.length || 0})
                            </div>
                            {plan.evaluations && plan.evaluations.length > 0 ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 135, overflowY: 'auto' }}>
                                {plan.evaluations.map((ev) => (
                                  <div key={ev.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.025)', padding: '6px 10px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.05)' }}>
                                    <div style={{ display: 'flex', gap: 10, fontSize: 11.5 }}>
                                      <strong style={{ color: ev.overall_score >= plan.target_score ? '#34d399' : '#f87171' }}>{ev.overall_score}%</strong>
                                      <span style={{ color: '#94a3b8' }}>{ev.eval_date}</span>
                                    </div>
                                    <span style={{ fontSize: 10.5, color: '#64748b', fontFamily: 'monospace' }}>{ev.call_id || 'No Call ID'}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span style={{ fontSize: 11.5, color: '#64748b', fontStyle: 'italic' }}>No QA evaluations recorded within this PIP date range.</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {isMaster && plan.status === 'Active' && (
                        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 14, marginTop: 16, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => handleUpdatePipStatus(plan.id, 'Completed - Successful')}
                            style={{ background: '#059669', color: '#fff', border: 'none', padding: '7px 14px', borderRadius: 7, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                          >
                            ✅ Mark Successful Completion
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdatePipStatus(plan.id, 'Completed - Unsuccessful')}
                            style={{ background: '#dc2626', color: '#fff', border: 'none', padding: '7px 14px', borderRadius: 7, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                          >
                            ❌ Mark Unsuccessful
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════════════════ */}
        {/* VIEW 3: FEEDBACK REQUESTS (COACH + SPECIALIST)  */}
        {/* ═══════════════════════════════════════════════ */}
        {hubTab === 'requests' && (
          <div className="fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: '#fff', margin: 0 }}>
                  {isMaster ? 'Specialist Coaching & Feedback Requests' : 'My Coaching Requests'}
                </h3>
                <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '3px 0 0' }}>
                  {isMaster
                    ? 'Review and schedule 1-on-1 feedback sessions submitted by VA & SSD specialists.'
                    : 'Track the status of your coaching requests and view responses from QA & Team Leadership.'}
                </p>
              </div>
              {!isMaster && (
                <button type="button" className="btn-primary" style={{ padding: '8px 16px', fontSize: 12.5 }} onClick={() => setShowRequestModal(true)}>
                  ➕ New Coaching Request
                </button>
              )}
            </div>

            {requestsLoading ? (
              <div className="glass-card" style={{ textAlign: 'center', padding: 50, color: '#94a3b8' }}>⏳ Loading coaching requests…</div>
            ) : requests.length === 0 ? (
              <div className="glass-card" style={{ textAlign: 'center', padding: 50, color: '#94a3b8' }}>
                <span style={{ fontSize: 34 }}>🙋‍♂️</span>
                <p style={{ marginTop: 10, fontSize: 13.5 }}>
                  {isMaster ? 'No feedback requests submitted yet.' : 'You have not submitted any coaching requests yet.'}
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {requests.map((req) => {
                  const reqColor =
                    req.status === 'Completed'
                      ? '#10b981'
                      : req.status === 'Scheduled'
                        ? '#3b82f6'
                        : req.status === 'Declined'
                          ? '#ef4444'
                          : '#f59e0b'
                  return (
                    <div
                      key={req.id}
                      className="glass-card fade-in"
                      style={{ padding: '18px 22px', borderLeft: `4px solid ${reqColor}` }}
                    >
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 10 }}>
                        <span style={{ fontSize: 14.5, fontWeight: 800, color: '#fff' }}>{req.agent_name}</span>
                        {getLobBadge(req.agent_lob)}
                        <span style={{ fontSize: 11.5, color: '#94a3b8' }}>
                          Requested {new Date(req.requested_at).toLocaleDateString()}
                        </span>
                        {req.preferred_date && (
                          <span style={{ fontSize: 11.5, fontWeight: 600, color: '#c4b5fd' }}>
                            · Preferred: {req.preferred_date}
                          </span>
                        )}
                        <span
                          style={{
                            marginLeft: 'auto',
                            fontSize: 10.5,
                            fontWeight: 800,
                            color: reqColor,
                            background: `${reqColor}1f`,
                            border: `1px solid ${reqColor}44`,
                            padding: '2px 9px',
                            borderRadius: 6,
                          }}
                        >
                          {req.status.toUpperCase()}
                        </span>
                      </div>

                      {req.linked_evaluation_id && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 6, padding: '5px 10px', fontSize: 11.5, color: '#cbd5e1', marginBottom: 10 }}>
                          <span>📋 Linked QA Evaluation:</span>
                          <strong style={{ color: '#f87171' }}>{req.linked_eval_score}%</strong>
                          <span style={{ color: '#64748b' }}>({req.linked_eval_date})</span>
                          {req.linked_eval_call_id && <span style={{ color: '#94a3b8' }}>Call: {req.linked_eval_call_id}</span>}
                        </div>
                      )}

                      <div style={{ marginBottom: 12 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 4 }}>
                          Request Notes
                        </div>
                        <div style={{ fontSize: 12.5, color: '#e2e8f0', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                          &quot;{req.agent_notes}&quot;
                        </div>
                      </div>

                      {req.coach_notes && (
                        <div
                          style={{
                            marginBottom: 12,
                            padding: '10px 14px',
                            borderRadius: 8,
                            fontSize: 12.5,
                            background: req.status === 'Declined' ? 'rgba(239,68,68,0.08)' : 'rgba(59,130,246,0.08)',
                            border: `1px solid ${req.status === 'Declined' ? 'rgba(239,68,68,0.25)' : 'rgba(59,130,246,0.25)'}`,
                            color: req.status === 'Declined' ? '#fca5a5' : '#93c5fd',
                          }}
                        >
                          <strong>Coach Response:</strong> &quot;{req.coach_notes}&quot;
                        </div>
                      )}

                      {isMaster && req.status === 'Pending' && (
                        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 12 }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: '6px 14px', fontSize: 12, color: '#f87171', borderColor: 'rgba(239,68,68,0.35)' }}
                            onClick={() => setDeclineRequestId(req.id)}
                          >
                            ❌ Decline Request
                          </button>
                          <button
                            type="button"
                            className="btn-primary"
                            style={{ padding: '6px 16px', fontSize: 12 }}
                            onClick={() => handleScheduleRequestClick(req)}
                          >
                            📅 Schedule Coaching Session
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Modals */}
      {showLogModal && (
        <LogCoachingModal
          agents={agents}
          evals={evals}
          prefill={logPrefill}
          onClose={() => {
            setShowLogModal(false)
            setLogPrefill(null)
          }}
          onSaved={(msg) => {
            showToast(msg)
            fetchSessions()
            fetchRequests()
            setHubTab('coaching')
          }}
        />
      )}

      {showPipModal && (
        <InitiatePipModal
          agents={agents}
          onClose={() => setShowPipModal(false)}
          onSaved={(msg) => {
            showToast(msg)
            fetchPipPlans()
            setHubTab('pip')
          }}
        />
      )}

      {showRequestModal && (
        <RequestCoachingModal
          myEvals={evals}
          onClose={() => setShowRequestModal(false)}
          onSaved={(msg) => {
            showToast(msg)
            fetchRequests()
            setHubTab('requests')
          }}
        />
      )}

      {editingSession && (
        <EditCoachingModal
          sessionItem={editingSession}
          evals={evals}
          onClose={() => setEditingSession(null)}
          onSaved={(msg) => {
            showToast(msg)
            fetchSessions()
          }}
        />
      )}

      {completingFollowUpSession && (
        <CompleteFollowUpModal
          sessionItem={completingFollowUpSession}
          onClose={() => setCompletingFollowUpSession(null)}
          onSaved={(msg) => {
            showToast(msg)
            fetchSessions()
          }}
        />
      )}

      {declineRequestId !== null && (
        <DeclineRequestModal
          requestId={declineRequestId}
          onClose={() => setDeclineRequestId(null)}
          onDeclined={(msg) => {
            showToast(msg)
            fetchRequests()
          }}
        />
      )}
    </div>
  )
}
