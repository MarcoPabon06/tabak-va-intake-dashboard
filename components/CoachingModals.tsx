'use client'

import { useState } from 'react'

export interface CoachingSession {
  id: number
  agent_name: string
  agent_lob?: string | null
  coach_name: string
  session_date: string
  focus_areas: string
  linked_evaluation_id: number | null
  discussion_notes: string | null
  commitments_agent: string | null
  commitments_coach: string | null
  follow_up_date: string | null
  follow_up_status?: 'Pending' | 'Completed' | 'Rescheduled' | null
  follow_up_notes?: string | null
  follow_up_completed_at?: string | null
  updated_at?: string | null
  last_edited_by?: string | null
  created_at: string
  linked_eval_date?: string | null
  linked_eval_score?: number | null
  linked_eval_call_id?: string | null
}

export interface PipPlan {
  id: number
  agent_name: string
  agent_lob?: string | null
  creator_name: string
  start_date: string
  end_date: string
  target_score: number
  current_avg_score: number | null
  status: string
  check_in_frequency: string | null
  attachment_path: string | null
  notes: string | null
  created_at: string
  evaluations?: {
    id: number
    eval_date: string
    overall_score: number
    call_id: string | null
    tier: string
  }[]
}

export interface AgentOption {
  id: number | string
  name: string
  active: number
  lob?: string
}

export interface EvaluationOption {
  id: number
  agent_name: string
  eval_date: string
  overall_score: number
  call_id: string | null
}

export const FOCUS_AREA_OPTIONS = [
  'Objection Handling',
  'Professional Introduction',
  'Eligibility Assessment',
  'Process & Deadline',
  'Documentation in CRM',
  'PK & Policies',
  'Active Listening',
  'Empathy & Tone',
]

const DARK_OPTION_STYLE = { background: '#0a1628', color: '#fff' }

function addDaysIso(baseIso: string, days: number): string {
  const base = baseIso ? new Date(`${baseIso}T00:00:00`) : new Date()
  base.setDate(base.getDate() + days)
  return base.toISOString().slice(0, 10)
}

// ── 1. Log New Coaching Check-in Modal ──
export function LogCoachingModal({
  agents,
  evals,
  prefill,
  onClose,
  onSaved,
}: {
  agents: AgentOption[]
  evals: EvaluationOption[]
  prefill?: {
    agent_name?: string
    session_date?: string
    linked_evaluation_id?: string
    discussion_notes?: string
    coaching_request_id?: number | null
  } | null
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [selectedAgent, setSelectedAgent] = useState(prefill?.agent_name || '')
  const [sessionDate, setSessionDate] = useState(prefill?.session_date || new Date().toISOString().slice(0, 10))
  const [selectedFocus, setSelectedFocus] = useState<string[]>([])
  const [linkedEvalId, setLinkedEvalId] = useState(prefill?.linked_evaluation_id || '')
  const [discussionNotes, setDiscussionNotes] = useState(prefill?.discussion_notes || '')
  const [commitmentsAgent, setCommitmentsAgent] = useState('')
  const [commitmentsCoach, setCommitmentsCoach] = useState('')
  const [followUpDate, setFollowUpDate] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const filteredEvals = evals.filter(
    (e) => e.agent_name.trim().toLowerCase() === selectedAgent.trim().toLowerCase()
  )

  const toggleFocus = (area: string) => {
    setSelectedFocus((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedAgent || !sessionDate || selectedFocus.length === 0) {
      setError('Please select a specialist, session date, and at least one focus area.')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/coaching', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent_name: selectedAgent,
          session_date: sessionDate,
          focus_areas: selectedFocus,
          linked_evaluation_id: linkedEvalId ? Number(linkedEvalId) : null,
          discussion_notes: discussionNotes,
          commitments_agent: commitmentsAgent,
          commitments_coach: commitmentsCoach,
          follow_up_date: followUpDate || null,
          coaching_request_id: prefill?.coaching_request_id || null,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to log coaching session.')
      onSaved(`Coaching session logged for ${selectedAgent}!`)
      onClose()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(2, 6, 23, 0.78)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="glass-card fade-in"
        style={{
          maxWidth: 780, width: '100%', padding: '26px 30px', background: '#0a1628',
          border: '1px solid rgba(255,255,255,0.14)', maxHeight: '90vh', overflowY: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
          <div>
            <h3 style={{ fontSize: 18, fontWeight: 800, margin: 0, color: '#fff' }}>
              🎯 Log New Coaching Check-in
            </h3>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '3px 0 0' }}>
              {prefill?.coaching_request_id
                ? 'Scheduling from an open specialist feedback request.'
                : 'Document coaching focus areas, mutual commitments, and a follow-up check-in date.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: 18, cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        {error && (
          <div style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: '#f87171', fontSize: 12.5, fontWeight: 600 }}>
            ❌ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="responsive-grid-2" style={{ gap: 18 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label className="field-label">Specialist *</label>
              <select
                required
                value={selectedAgent}
                onChange={(e) => { setSelectedAgent(e.target.value); setLinkedEvalId('') }}
                className="input-field"
                style={{ margin: 0, fontSize: 13, background: 'rgba(255,255,255,0.05)', color: '#fff' }}
              >
                <option value="" style={DARK_OPTION_STYLE}>Select specialist…</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.name} style={DARK_OPTION_STYLE}>
                    {a.name}{a.lob ? ` (${a.lob})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">Session Date *</label>
              <input
                type="date"
                required
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="input-field"
                style={{ margin: 0, fontSize: 13 }}
              />
            </div>

            <div>
              <label className="field-label">Link to Graded QA Call (Optional)</label>
              <select
                value={linkedEvalId}
                disabled={!selectedAgent}
                onChange={(e) => setLinkedEvalId(e.target.value)}
                className="input-field"
                style={{ margin: 0, fontSize: 13, background: 'rgba(255,255,255,0.05)', color: '#fff', opacity: selectedAgent ? 1 : 0.5 }}
              >
                <option value="" style={DARK_OPTION_STYLE}>-- None --</option>
                {filteredEvals.map((ev) => (
                  <option key={ev.id} value={ev.id} style={DARK_OPTION_STYLE}>
                    {ev.eval_date} — Score: {ev.overall_score}% {ev.call_id ? `(${ev.call_id})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">Focus Areas * ({selectedFocus.length} selected)</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {FOCUS_AREA_OPTIONS.map((area) => {
                  const isSelected = selectedFocus.includes(area)
                  return (
                    <button
                      key={area}
                      type="button"
                      onClick={() => toggleFocus(area)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: 999,
                        fontSize: 11.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                        background: isSelected ? 'rgba(184, 33, 5, 0.25)' : 'rgba(255,255,255,0.05)',
                        color: isSelected ? '#fca5a5' : '#94a3b8',
                        border: isSelected ? '1px solid rgba(239, 68, 68, 0.55)' : '1px solid rgba(255,255,255,0.1)',
                      }}
                    >
                      {isSelected ? '✓ ' : '+ '}{area}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label className="field-label">Follow-up Date (Optional)</label>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className="input-field"
                style={{ margin: 0, fontSize: 13 }}
              />
              <div style={{ display: 'flex', gap: 6, marginTop: 7 }}>
                {[
                  { label: '+3 Days', days: 3 },
                  { label: '+1 Week', days: 7 },
                  { label: '+2 Weeks', days: 14 },
                ].map((preset) => (
                  <button
                    key={preset.days}
                    type="button"
                    onClick={() => setFollowUpDate(addDaysIso(sessionDate, preset.days))}
                    style={{
                      flex: 1,
                      padding: '4px 8px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 600,
                      background: 'rgba(255,255,255,0.05)',
                      border: '1px solid rgba(255,255,255,0.1)',
                      color: '#cbd5e1',
                      cursor: 'pointer',
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label className="field-label">Discussion Summary</label>
              <textarea
                value={discussionNotes}
                onChange={(e) => setDiscussionNotes(e.target.value)}
                placeholder="Document call highlights, coaching points, and target behaviors..."
                rows={4}
                className="input-field"
                style={{ margin: 0, fontSize: 13, resize: 'vertical' }}
              />
            </div>

            <div>
              <label className="field-label">Specialist Commitments (1 per line)</label>
              <textarea
                value={commitmentsAgent}
                onChange={(e) => setCommitmentsAgent(e.target.value)}
                placeholder="Action items the specialist committed to implement..."
                rows={3}
                className="input-field"
                style={{ margin: 0, fontSize: 13, resize: 'vertical' }}
              />
            </div>

            <div>
              <label className="field-label">Coach Commitments (1 per line)</label>
              <textarea
                value={commitmentsCoach}
                onChange={(e) => setCommitmentsCoach(e.target.value)}
                placeholder="Support, call side-by-sides, or resources you will provide..."
                rows={3}
                className="input-field"
                style={{ margin: 0, fontSize: 13, resize: 'vertical' }}
              />
            </div>
          </div>

          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Saving…' : '💾 Save Coaching Check-in'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── 2. Initiate PIP Plan Modal ──
export function InitiatePipModal({
  agents,
  onClose,
  onSaved,
}: {
  agents: AgentOption[]
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [selectedPipAgent, setSelectedPipAgent] = useState('')
  const [pipStartDate, setPipStartDate] = useState(new Date().toISOString().slice(0, 10))
  const [pipEndDate, setPipEndDate] = useState(addDaysIso(new Date().toISOString().slice(0, 10), 30))
  const [pipTargetScore, setPipTargetScore] = useState(80)
  const [pipFrequency, setPipFrequency] = useState('Weekly')
  const [pipNotes, setPipNotes] = useState('')
  const [pipFile, setPipFile] = useState<File | null>(null)
  const [pipFileUploading, setPipFileUploading] = useState(false)
  const [pipFilePath, setPipFilePath] = useState('')
  const [pipDragging, setPipDragging] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handlePdfUpload = async (fileToUpload: File) => {
    if (!fileToUpload.name.toLowerCase().endsWith('.pdf')) {
      setError('Only PDF files are allowed.')
      return
    }
    setPipFile(fileToUpload)
    setPipFileUploading(true)
    setError('')

    const formData = new FormData()
    formData.append('file', fileToUpload)

    try {
      const res = await fetch('/api/pip/upload', { method: 'POST', body: formData })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'PDF upload failed.')
      setPipFilePath(json.path)
    } catch (err: any) {
      setError(err.message)
      setPipFile(null)
    } finally {
      setPipFileUploading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedPipAgent || !pipStartDate || !pipEndDate || !pipTargetScore) {
      setError('Please select a specialist, start date, end date, and target score.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/pip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent_name: selectedPipAgent,
          start_date: pipStartDate,
          end_date: pipEndDate,
          target_score: Number(pipTargetScore),
          check_in_frequency: pipFrequency,
          attachment_path: pipFilePath || null,
          notes: pipNotes,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to initiate PIP plan.')
      onSaved(`PIP plan initiated for ${selectedPipAgent} (Target: ${pipTargetScore}%).`)
      onClose()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(2, 6, 23, 0.78)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="glass-card fade-in"
        style={{
          maxWidth: 760, width: '100%', padding: '26px 30px', background: '#0a1628',
          border: '1px solid rgba(236,72,153,0.35)', maxHeight: '90vh', overflowY: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
          <div>
            <h3 style={{ fontSize: 18, fontWeight: 800, margin: 0, color: '#fff' }}>
              📈 Initiate Performance Improvement Plan (PIP)
            </h3>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '3px 0 0' }}>
              Define timeline, target QA score, check-in cadence, and attach signed documentation.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: 18, cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        {error && (
          <div style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: '#f87171', fontSize: 12.5, fontWeight: 600 }}>
            ❌ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="responsive-grid-2" style={{ gap: 18 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label className="field-label">Specialist *</label>
              <select
                required
                value={selectedPipAgent}
                onChange={(e) => setSelectedPipAgent(e.target.value)}
                className="input-field"
                style={{ margin: 0, fontSize: 13, background: 'rgba(255,255,255,0.05)', color: '#fff' }}
              >
                <option value="" style={DARK_OPTION_STYLE}>Select specialist…</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.name} style={DARK_OPTION_STYLE}>
                    {a.name}{a.lob ? ` (${a.lob})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="responsive-grid-2" style={{ gap: 10 }}>
              <div>
                <label className="field-label">Start Date *</label>
                <input
                  type="date"
                  required
                  value={pipStartDate}
                  onChange={(e) => setPipStartDate(e.target.value)}
                  className="input-field"
                  style={{ margin: 0, fontSize: 13 }}
                />
              </div>
              <div>
                <label className="field-label">End Date *</label>
                <input
                  type="date"
                  required
                  value={pipEndDate}
                  onChange={(e) => setPipEndDate(e.target.value)}
                  className="input-field"
                  style={{ margin: 0, fontSize: 13 }}
                />
              </div>
            </div>

            <div>
              <label className="field-label">Timeline Presets</label>
              <div style={{ display: 'flex', gap: 8 }}>
                {[30, 45, 60].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setPipEndDate(addDaysIso(pipStartDate, days))}
                    style={{
                      flex: 1, padding: '6px 10px', borderRadius: 6, fontSize: 11.5, fontWeight: 600,
                      background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
                      color: '#cbd5e1', cursor: 'pointer',
                    }}
                  >
                    {days} Days
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <label className="field-label" style={{ marginBottom: 0 }}>Target QA Score *</label>
                <span style={{ fontSize: 13, fontWeight: 800, color: '#f472b6' }}>{pipTargetScore}%</span>
              </div>
              <input
                type="range"
                min="50"
                max="95"
                value={pipTargetScore}
                onChange={(e) => setPipTargetScore(Number(e.target.value))}
                style={{ width: '100%', accentColor: '#ec4899' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label className="field-label">Check-in Frequency</label>
              <select
                value={pipFrequency}
                onChange={(e) => setPipFrequency(e.target.value)}
                className="input-field"
                style={{ margin: 0, fontSize: 13, background: 'rgba(255,255,255,0.05)', color: '#fff' }}
              >
                <option value="Weekly" style={DARK_OPTION_STYLE}>Weekly</option>
                <option value="Bi-weekly" style={DARK_OPTION_STYLE}>Bi-weekly</option>
                <option value="Monthly" style={DARK_OPTION_STYLE}>Monthly</option>
              </select>
            </div>

            <div>
              <label className="field-label">Signed PIP Document (PDF, Optional)</label>
              <div
                onDragOver={(e) => { e.preventDefault(); setPipDragging(true) }}
                onDragLeave={() => setPipDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setPipDragging(false)
                  const f = e.dataTransfer.files[0]
                  if (f) handlePdfUpload(f)
                }}
                onClick={() => document.getElementById('pip-modal-file-input')?.click()}
                style={{
                  border: `2px dashed ${pipDragging ? '#ec4899' : pipFilePath ? '#10b981' : 'rgba(255,255,255,0.16)'}`,
                  borderRadius: 10, padding: '14px 16px', textAlign: 'center', cursor: 'pointer',
                  background: pipDragging ? 'rgba(236,72,153,0.08)' : 'rgba(255,255,255,0.02)',
                }}
              >
                <input
                  id="pip-modal-file-input"
                  type="file"
                  accept=".pdf"
                  style={{ display: 'none' }}
                  onChange={(e) => e.target.files?.[0] && handlePdfUpload(e.target.files[0])}
                />
                <div style={{ fontSize: 22, marginBottom: 4 }}>{pipFilePath ? '✅' : '📄'}</div>
                <span style={{ fontSize: 12, fontWeight: 600, color: pipFilePath ? '#34d399' : '#cbd5e1' }}>
                  {pipFileUploading
                    ? 'Uploading PDF…'
                    : pipFilePath
                      ? `${pipFile?.name || 'document.pdf'} attached`
                      : 'Drag & drop signed PDF or click to browse'}
                </span>
              </div>
            </div>

            <div>
              <label className="field-label">PIP Objectives &amp; Strategy</label>
              <textarea
                value={pipNotes}
                onChange={(e) => setPipNotes(e.target.value)}
                placeholder="Outline expectations, measurable KPI milestones, and coaching cadence..."
                rows={3}
                className="input-field"
                style={{ margin: 0, fontSize: 13, resize: 'vertical' }}
              />
            </div>
          </div>

          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || pipFileUploading}
              className="btn-primary"
              style={{ background: 'linear-gradient(135deg, #db2777, #be185d)', border: 'none' }}
            >
              {submitting ? 'Initiating…' : '🚀 Initiate PIP Plan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── 3. Specialist Request 1-on-1 Coaching Modal ──
export function RequestCoachingModal({
  myEvals,
  onClose,
  onSaved,
}: {
  myEvals: EvaluationOption[]
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [linkedEvalId, setLinkedEvalId] = useState('')
  const [preferredDate, setPreferredDate] = useState('')
  const [agentNotes, setAgentNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!agentNotes.trim()) {
      setError('Please share what you would like to focus on during the session.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/coaching/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          linked_evaluation_id: linkedEvalId ? Number(linkedEvalId) : null,
          preferred_date: preferredDate || null,
          agent_notes: agentNotes.trim(),
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to submit coaching request.')
      onSaved('Your 1-on-1 coaching request has been sent to QA & Team Leadership!')
      onClose()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(2, 6, 23, 0.78)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="glass-card fade-in"
        style={{
          maxWidth: 500, width: '100%', padding: '26px 28px', background: '#0a1628',
          border: '1px solid rgba(255,255,255,0.14)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>🙋‍♂️ Request 1-on-1 Coaching</h3>
          <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: 18, cursor: 'pointer' }}>
            ✕
          </button>
        </div>

        <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 0, marginBottom: 16 }}>
          Request a coaching or call-review session with your Quality Analyst or Team Lead.
        </p>

        {error && (
          <div style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 8, padding: '10px 14px', marginBottom: 14, color: '#f87171', fontSize: 12.5 }}>
            ❌ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {myEvals.length > 0 && (
            <div>
              <label className="field-label">Related QA Evaluation (Optional)</label>
              <select
                value={linkedEvalId}
                onChange={(e) => setLinkedEvalId(e.target.value)}
                className="input-field"
                style={{ margin: 0, fontSize: 13, background: 'rgba(255,255,255,0.05)', color: '#fff' }}
              >
                <option value="" style={DARK_OPTION_STYLE}>-- General Coaching (No specific call) --</option>
                {myEvals.map((ev) => (
                  <option key={ev.id} value={ev.id} style={DARK_OPTION_STYLE}>
                    {ev.eval_date} — Score: {ev.overall_score}% {ev.call_id ? `(${ev.call_id})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="field-label">Preferred Date (Optional)</label>
            <input
              type="date"
              value={preferredDate}
              onChange={(e) => setPreferredDate(e.target.value)}
              className="input-field"
              style={{ margin: 0, fontSize: 13 }}
            />
          </div>

          <div>
            <label className="field-label">Topics / Questions to Cover *</label>
            <textarea
              required
              rows={4}
              value={agentNotes}
              onChange={(e) => setAgentNotes(e.target.value)}
              placeholder="E.g., Practicing objection handling on VA retainers, reviewing CRM documentation expectations..."
              className="input-field"
              style={{ margin: 0, fontSize: 13, resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
            <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Submitting…' : '📨 Submit Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── 4. Edit Coaching Modal ──
export function EditCoachingModal({
  sessionItem,
  evals,
  onClose,
  onSaved,
}: {
  sessionItem: CoachingSession
  evals: EvaluationOption[]
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [sessionDate, setSessionDate] = useState(sessionItem.session_date)
  const [selectedFocus, setSelectedFocus] = useState<string[]>(
    sessionItem.focus_areas ? sessionItem.focus_areas.split(',').map((s) => s.trim()) : []
  )
  const [linkedEvalId, setLinkedEvalId] = useState<string>(
    sessionItem.linked_evaluation_id ? String(sessionItem.linked_evaluation_id) : ''
  )
  const [discussionNotes, setDiscussionNotes] = useState(sessionItem.discussion_notes || '')
  const [commitmentsAgent, setCommitmentsAgent] = useState(sessionItem.commitments_agent || '')
  const [commitmentsCoach, setCommitmentsCoach] = useState(sessionItem.commitments_coach || '')
  const [followUpDate, setFollowUpDate] = useState(sessionItem.follow_up_date || '')
  const [followUpStatus, setFollowUpStatus] = useState<string>(sessionItem.follow_up_status || 'Pending')
  const [followUpNotes, setFollowUpNotes] = useState(sessionItem.follow_up_notes || '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const toggleFocus = (area: string) => {
    setSelectedFocus((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/coaching', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: sessionItem.id,
          session_date: sessionDate,
          focus_areas: selectedFocus,
          linked_evaluation_id: linkedEvalId ? Number(linkedEvalId) : null,
          discussion_notes: discussionNotes,
          commitments_agent: commitmentsAgent,
          commitments_coach: commitmentsCoach,
          follow_up_date: followUpDate || null,
          follow_up_status: followUpStatus,
          follow_up_notes: followUpNotes || null,
          follow_up_completed_at:
            followUpStatus === 'Completed'
              ? sessionItem.follow_up_completed_at || new Date().toISOString().slice(0, 10)
              : null,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to update session')
      onSaved(`Updated coaching log for ${sessionItem.agent_name}.`)
      onClose()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const agentEvals = evals.filter(
    (ev) => ev.agent_name.trim().toLowerCase() === sessionItem.agent_name.trim().toLowerCase()
  )

  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(2, 6, 23, 0.78)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="glass-card fade-in"
        style={{ maxWidth: 760, width: '100%', padding: '26px 30px', background: '#0a1628', border: '1px solid rgba(255,255,255,0.14)', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <div>
            <h3 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>✏️ Edit Coaching Log ({sessionItem.agent_name})</h3>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '2px 0 0' }}>Update notes, follow-up status, and coaching commitments.</p>
          </div>
          <button type="button" style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: 18, cursor: 'pointer' }} onClick={onClose}>✕</button>
        </div>

        {error && (
          <div style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: '#f87171', fontSize: 13 }}>
            ❌ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="responsive-grid-2" style={{ gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label className="field-label">Session Date *</label>
              <input type="date" required value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} className="input-field" style={{ margin: 0, fontSize: 13 }} />
            </div>

            <div>
              <label className="field-label">Linked QA Evaluation</label>
              <select
                value={linkedEvalId}
                onChange={(e) => setLinkedEvalId(e.target.value)}
                className="input-field"
                style={{ margin: 0, fontSize: 13, background: 'rgba(255,255,255,0.05)', color: '#fff' }}
              >
                <option value="" style={DARK_OPTION_STYLE}>-- No Linked QA Evaluation --</option>
                {agentEvals.map((ev) => (
                  <option key={ev.id} value={ev.id} style={DARK_OPTION_STYLE}>
                    {ev.eval_date} — {ev.overall_score}% {ev.call_id ? `(Call: ${ev.call_id})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">Focus Areas *</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {FOCUS_AREA_OPTIONS.map((area) => {
                  const active = selectedFocus.includes(area)
                  return (
                    <button
                      type="button"
                      key={area}
                      onClick={() => toggleFocus(area)}
                      style={{
                        padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600, cursor: 'pointer',
                        background: active ? 'rgba(184,33,5,0.25)' : 'rgba(255,255,255,0.05)',
                        color: active ? '#fca5a5' : '#94a3b8',
                        border: active ? '1px solid rgba(239,68,68,0.5)' : '1px solid rgba(255,255,255,0.1)',
                      }}
                    >
                      {active ? '✓ ' : '+ '}{area}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label className="field-label">Follow-up Date</label>
              <input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} className="input-field" style={{ margin: 0, fontSize: 13 }} />
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                {[3, 7, 14].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setFollowUpDate(addDaysIso(sessionDate, d))}
                    style={{
                      flex: 1, padding: '4px 8px', borderRadius: 6, fontSize: 11, fontWeight: 600,
                      background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                      color: '#cbd5e1', cursor: 'pointer',
                    }}
                  >
                    +{d === 3 ? '3 Days' : d === 7 ? '1 Week' : '2 Weeks'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="field-label">Follow-up Status</label>
              <select
                value={followUpStatus}
                onChange={(e) => setFollowUpStatus(e.target.value)}
                className="input-field"
                style={{ margin: 0, fontSize: 13, background: 'rgba(255,255,255,0.05)', color: '#fff' }}
              >
                <option value="Pending" style={DARK_OPTION_STYLE}>⏳ Pending Follow-up</option>
                <option value="Completed" style={DARK_OPTION_STYLE}>✅ Follow-up Completed</option>
                <option value="Rescheduled" style={DARK_OPTION_STYLE}>🔄 Rescheduled</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label className="field-label">Discussion Notes</label>
              <textarea value={discussionNotes} onChange={(e) => setDiscussionNotes(e.target.value)} rows={3} className="input-field" style={{ margin: 0, fontSize: 13, resize: 'vertical' }} />
            </div>
            <div>
              <label className="field-label">Specialist Commitments</label>
              <textarea value={commitmentsAgent} onChange={(e) => setCommitmentsAgent(e.target.value)} rows={3} className="input-field" style={{ margin: 0, fontSize: 13, resize: 'vertical' }} />
            </div>
            <div>
              <label className="field-label">Coach Commitments</label>
              <textarea value={commitmentsCoach} onChange={(e) => setCommitmentsCoach(e.target.value)} rows={3} className="input-field" style={{ margin: 0, fontSize: 13, resize: 'vertical' }} />
            </div>
            <div>
              <label className="field-label">Follow-up Outcome Notes</label>
              <textarea value={followUpNotes} onChange={(e) => setFollowUpNotes(e.target.value)} placeholder="Log outcome of follow-up meeting..." rows={3} className="input-field" style={{ margin: 0, fontSize: 13, resize: 'vertical' }} />
            </div>
          </div>

          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={submitting}>{submitting ? 'Saving…' : '💾 Save Changes'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── 5. Complete Follow-up Modal ──
export function CompleteFollowUpModal({
  sessionItem,
  onClose,
  onSaved,
}: {
  sessionItem: CoachingSession
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [notes, setNotes] = useState(sessionItem.follow_up_notes || '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/coaching', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: sessionItem.id,
          follow_up_status: 'Completed',
          follow_up_notes: notes,
          follow_up_completed_at: new Date().toISOString().slice(0, 10),
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to complete follow-up')
      onSaved(`Follow-up completed for ${sessionItem.agent_name}!`)
      onClose()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(2, 6, 23, 0.78)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="glass-card fade-in"
        style={{ maxWidth: 500, width: '100%', padding: '26px 28px', background: '#0a1628', border: '1px solid rgba(16,185,129,0.35)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ fontSize: 18, fontWeight: 800, margin: 0, color: '#34d399' }}>✅ Complete Follow-up ({sessionItem.agent_name})</h3>
          <button type="button" style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: 18, cursor: 'pointer' }} onClick={onClose}>✕</button>
        </div>

        {error && (
          <div style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 8, padding: '10px 14px', marginBottom: 14, color: '#f87171', fontSize: 13 }}>
            ❌ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ fontSize: 13, color: '#cbd5e1' }}>
            Scheduled Follow-up Date: <strong>{sessionItem.follow_up_date || 'N/A'}</strong>
          </div>

          <div>
            <label className="field-label">Follow-up Outcome Notes / Feedback *</label>
            <textarea
              required
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Record results of follow-up call review and commitment progress..."
              rows={4}
              className="input-field"
              style={{ margin: 0, fontSize: 13, resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" style={{ background: '#059669', border: 'none' }} disabled={submitting}>
              {submitting ? 'Saving…' : '✅ Mark Completed'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── 6. Decline Feedback Request Modal ──
export function DeclineRequestModal({
  requestId,
  onClose,
  onDeclined,
}: {
  requestId: number
  onClose: () => void
  onDeclined: (message: string) => void
}) {
  const [declineNotes, setDeclineNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!declineNotes.trim()) return
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/coaching/requests', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: requestId,
          status: 'Declined',
          coach_notes: declineNotes.trim(),
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to decline request.')
      onDeclined('Feedback request declined and specialist notified.')
      onClose()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(2, 6, 23, 0.78)', backdropFilter: 'blur(6px)', zIndex: 1100, padding: 20,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-card fade-in"
        style={{
          padding: '24px 28px', maxWidth: 480, width: '100%',
          borderColor: 'rgba(239, 68, 68, 0.3)', background: '#0a1628',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: '#f87171', margin: 0 }}>❌ Decline Feedback Request</h3>
          <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: 16, cursor: 'pointer' }}>✕</button>
        </div>

        {error && (
          <div style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 8, padding: '10px 14px', marginBottom: 14, color: '#f87171', fontSize: 12.5 }}>
            ❌ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label className="field-label">Decline Reason / Notes for Specialist *</label>
            <textarea
              required
              value={declineNotes}
              onChange={(e) => setDeclineNotes(e.target.value)}
              placeholder="Explain why this request is being declined (this will be sent to the specialist)..."
              rows={4}
              className="input-field"
              style={{ margin: 0, fontSize: 13, resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button
              type="submit"
              disabled={submitting || !declineNotes.trim()}
              className="btn-primary"
              style={{ background: '#dc2626', border: 'none' }}
            >
              {submitting ? 'Declining…' : 'Decline Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
