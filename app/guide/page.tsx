'use client'

import { useState } from 'react'
import Navigation from '@/components/Navigation'
import { useSession } from 'next-auth/react'

export default function UserGuidePage() {
  const { data: session } = useSession()
  const userLob = (session?.user as any)?.lob || 'VA'
  const userRole = (session?.user as any)?.role || 'regular'
  const isQA = userRole === 'qa'
  const isLeader = userRole === 'master' || userRole === 'superadmin' || userRole === 'admin'

  const [activeTab, setActiveTab] = useState<'overview' | 'trackers' | 'qa' | 'coaching' | 'timeoff' | 'faq'>('overview')

  const roleLabel =
    userRole === 'master' || userRole === 'superadmin'
      ? 'Super Admin (VA & SSD)'
      : userRole === 'admin'
        ? 'Team Lead / Admin'
        : isQA
          ? 'Quality Analyst (VA & SSD)'
          : `${userLob} Intake Division`

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Navigation />

      <main style={{ marginLeft: 'var(--sidebar-width)', flex: 1, padding: '32px 28px', background: 'var(--bg-primary)' }}>
        <div style={{ maxWidth: 1100 }}>
          {/* Header */}
          <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <span style={{ fontSize: 24 }}>🎓</span>
                <h1 style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', margin: 0 }}>
                  Tabak Law, LLC — Platform User Guide
                </h1>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14, margin: 0 }}>
                Interactive guide for VA &amp; SSD Intake Teams, Quality Analysts, and Team Leaders covering performance, lead trackers, QA, coaching, time off, and account security.
              </p>
            </div>

            <div className="badge badge-primary" style={{ padding: '6px 14px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span>Your Role:</span>
              <strong style={{ color: '#fff' }}>{roleLabel}</strong>
            </div>
          </div>

          {/* Interactive Guide Tabs */}
          <div className="glass-card" style={{ padding: '8px 12px', display: 'flex', gap: 8, marginBottom: 24, flexWrap: 'wrap' }}>
            {[
              { id: 'overview', label: 'Overview & Security', icon: '🚀' },
              { id: 'trackers', label: 'Dashboard & Trackers', icon: '📊' },
              { id: 'qa', label: 'QA Scores & Analyst Role', icon: '📋' },
              { id: 'coaching', label: 'Coaching & PIP', icon: '🎯' },
              { id: 'timeoff', label: 'Time Off & Coverage', icon: '📅' },
              { id: 'faq', label: 'FAQ & Quick Tips', icon: '❓' },
            ].map((tab) => (
              <button
                key={tab.id}
                className={`btn-secondary ${activeTab === tab.id ? 'btn-primary' : ''}`}
                style={{
                  background: activeTab === tab.id ? 'var(--accent-primary)' : 'transparent',
                  border: 'none',
                  padding: '8px 16px',
                  fontSize: 13,
                  fontWeight: 600,
                  boxShadow: activeTab === tab.id ? '0 4px 12px rgba(184, 33, 5, 0.2)' : 'none',
                }}
                onClick={() => setActiveTab(tab.id as any)}
              >
                <span style={{ marginRight: 6 }}>{tab.icon}</span>
                {tab.label}
              </button>
            ))}
          </div>

          {/* TAB 1: OVERVIEW, PASSWORDS & PRIVACY */}
          {activeTab === 'overview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="glass-card" style={{ padding: 24 }}>
                <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>🏛️</span> Welcome to Tabak Law, LLC Intake Operations
                </h2>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  This platform unifies operational tracking, quality assurance, coaching, and team coverage across both of our legal intake divisions:
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, marginTop: 16 }}>
                  <div style={{ padding: 16, background: 'rgba(184, 33, 5, 0.06)', border: '1px solid rgba(184, 33, 5, 0.25)', borderRadius: 12 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: '#f87171', marginBottom: 6 }}>🇺🇸 VA Intake Team</h3>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                      Assists military veterans with VA Disability claims. Key KPIs include <strong>Signed Retainers</strong>, <strong>Signed Success Rate %</strong>, <strong>CAPD</strong>, and <strong>Dialer Wrap-Up Adherence</strong>.
                    </p>
                  </div>
                  <div style={{ padding: 16, background: 'rgba(2, 132, 199, 0.06)', border: '1px solid rgba(2, 132, 199, 0.25)', borderRadius: 12 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: '#38bdf8', marginBottom: 6 }}>🛡️ SSD Intake Team</h3>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                      Assists claimants pursuing Social Security Disability benefits (SSDI/SSI/DWB). Key KPIs include <strong>Converted Cases</strong>, <strong>Signed Retainers</strong>, <strong>Pending Review Queue</strong>, and <strong>CAPD</strong>.
                    </p>
                  </div>
                  <div style={{ padding: 16, background: 'rgba(6, 182, 212, 0.06)', border: '1px solid rgba(6, 182, 212, 0.28)', borderRadius: 12 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: '#22d3ee', marginBottom: 6 }}>🔍 Quality Analysts (QA)</h3>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                      Oversee call quality, dispute resolution, coaching sessions, and PIPs across <strong>both VA &amp; SSD</strong>, with read-only audit access to trackers and team PTO calendars.
                    </p>
                  </div>
                </div>
              </div>

              <div className="glass-card" style={{ padding: 24 }}>
                <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 14 }}>🔐 Password Self-Service &amp; Account Security</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
                  <div style={{ padding: 14, background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)', borderRadius: 10 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: '#fff', marginBottom: 6 }}>🔑 Voluntary Password Change</div>
                    <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                      Click <strong>🔑 Change Password</strong> at the bottom of the left sidebar anytime to update your password (minimum 8 characters with letters and numbers).
                    </p>
                  </div>
                  <div style={{ padding: 14, background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)', borderRadius: 10 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: '#fff', marginBottom: 6 }}>📧 Forgot Password?</div>
                    <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                      On the login screen, click <strong>Forgot password?</strong> and enter your username or work email to receive a 30-minute single-use reset link (or alert an Admin automatically if no email is on file).
                    </p>
                  </div>
                  <div style={{ padding: 14, background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)', borderRadius: 10 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: '#fff', marginBottom: 6 }}>🛡️ Temporary Passwords &amp; Lockout</div>
                    <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                      When an Admin issues a temporary password, you will be prompted to set a private permanent password immediately on sign-in. Accounts also auto-lock for 15 minutes after repeated failed sign-in attempts.
                    </p>
                  </div>
                </div>
              </div>

              <div className="glass-card" style={{ padding: 20, borderColor: 'rgba(16,185,129,0.3)', background: 'rgba(16,185,129,0.04)' }}>
                <h3 style={{ fontSize: 15, fontWeight: 800, color: '#34d399', margin: '0 0 8px' }}>
                  🛡️ Client Privacy &amp; Automatic PII Masking
                </h3>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
                  To protect client confidentiality, the platform automatically converts all client and veteran names into masked initials (e.g. <strong>&quot;J*** S***&quot;</strong>) right inside your browser <em>before</em> data leaves your computer—preserving the numeric <strong>Lead ID</strong> for accurate lookup without ever storing full client names or sensitive PII in the dashboard database.
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: DASHBOARD & LEAD TRACKERS */}
          {activeTab === 'trackers' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="glass-card" style={{ padding: 24 }}>
                <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 14 }}>📊 Performance Dashboard (`/dashboard`)</h2>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 18 }}>
                  Track daily and month-to-date progress against division targets. Specialists see their personal KPI card + division overview; Team Leads and QAs can filter across VA, SSD, and Combined views.
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                  <div style={{ padding: 16, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border)', borderRadius: 12 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>1. Retainers / Converted</div>
                    <div style={{ fontSize: 19, fontWeight: 800, color: '#b82105', margin: '4px 0' }}>Signed &amp; Converted</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Tracks signed VA retainers and converted SSD cases against monthly targets.</div>
                  </div>
                  <div style={{ padding: 16, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border)', borderRadius: 12 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>2. Conversion Rate %</div>
                    <div style={{ fontSize: 19, fontWeight: 800, color: '#10b981', margin: '4px 0' }}>Pipeline Efficiency</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Ratio of signed/converted cases compared to total case opportunities.</div>
                  </div>
                  <div style={{ padding: 16, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border)', borderRadius: 12 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>3. Calls Per Day (CAPD)</div>
                    <div style={{ fontSize: 19, fontWeight: 800, color: '#f59e0b', margin: '4px 0' }}>Daily Call Velocity</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Average daily call volume across present workdays with weekday heatmaps.</div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
                <div className="glass-card" style={{ padding: 22 }}>
                  <h3 style={{ fontSize: 16, fontWeight: 800, margin: '0 0 10px' }}>📑 VA Lead &amp; Retainer Tracker (`/va-tracker`)</h3>
                  <ul style={{ paddingLeft: 18, margin: 0, fontSize: 13, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 8, lineHeight: 1.5 }}>
                    <li>Log VA leads with Lead ID, masked veteran initials, status (<em>Sent E-Sign, Sign Follow Up, Signed E-Sign, Client Refused Help, Case Rejected</em>), and outcome notes.</li>
                    <li>Use 1-click <strong>✅ Mark Signed</strong> to record exact signature dates without double-counting.</li>
                    <li>Switch to the <strong>⏱️ Dialer Adherence</strong> tab to review daily wrap-up velocity and busy-time compliance.</li>
                  </ul>
                </div>

                <div className="glass-card" style={{ padding: 22 }}>
                  <h3 style={{ fontSize: 16, fontWeight: 800, margin: '0 0 10px' }}>💼 SSD Intake Tracker (`/ssd-tracker`)</h3>
                  <ul style={{ paddingLeft: 18, margin: 0, fontSize: 13, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 8, lineHeight: 1.5 }}>
                    <li>Log SSD leads by Claim Type (<em>SSDI+SSI, SSDI Only, SSI Only, DWB</em>) and status, including <strong>📋 Intake Complete - Pending Review</strong>.</li>
                    <li>Leads sitting in <strong>Intake Complete - Pending Review</strong> for <strong>2+ days</strong> automatically trigger a top Aging Alert banner and red aging badge.</li>
                    <li>Switch to <strong>🎉 Converted Cases Registry</strong> to inspect synced case conversions by specialist.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: QA SCORES & QUALITY ANALYST ROLE */}
          {activeTab === 'qa' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {(isQA || isLeader) && (
                <div className="glass-card" style={{ padding: 22, borderColor: 'rgba(6,182,212,0.35)', background: 'rgba(6,182,212,0.05)' }}>
                  <h3 style={{ fontSize: 16, fontWeight: 800, color: '#22d3ee', margin: '0 0 8px' }}>
                    🔍 Quality Analyst (QA) Workflow Guide — VA &amp; SSD
                  </h3>
                  <ul style={{ paddingLeft: 18, margin: 0, fontSize: 13, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6, lineHeight: 1.5 }}>
                    <li><strong>QA Entry (`/qa-entry`):</strong> Use the <em>VA / SSD Division Filter</em> to score individual calls or bulk-upload QA Excel reports. Your evaluator name auto-fills.</li>
                    <li><strong>QA Intelligence (`/qa`):</strong> Compare <strong>VA vs. SSD</strong> average quality side-by-side, inspect <strong>Root-Cause Category Performance</strong> to see the #1 team training gap, send ACK reminders, and resolve disputes.</li>
                    <li><strong>Coaching &amp; PIPs (`/coaching`):</strong> Respond to specialist feedback requests, log coaching sessions, monitor overdue follow-ups, and initiate/update PIPs.</li>
                    <li><strong>Read-Only Audit Access:</strong> Inspect &amp; export VA and SSD Trackers and view the VA/SSD Team PTO Calendar (read-only) before scheduling coaching sessions.</li>
                  </ul>
                </div>
              )}

              <div className="glass-card" style={{ padding: 24 }}>
                <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 14 }}>📋 Quality Assurance (QA) Scorecards</h2>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 18 }}>
                  Quality Analysts audit VA and SSD intake calls against a 100-point rubric. Specialists review, acknowledge, or dispute evaluations under <strong>QA Scores</strong> (`/qa`).
                </p>

                <div style={{ overflowX: 'auto', marginBottom: 20 }}>
                  <table className="user-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                        <th style={{ padding: 10, fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>Category</th>
                        <th style={{ padding: 10, fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>Max Pts</th>
                        <th style={{ padding: 10, fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>What Is Evaluated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        ['Professional Introduction & Trust', '20', 'Warm greeting, identifying Tabak Law, LLC & setting clear call expectations.'],
                        ['PK & Application Policies', '25', 'Accurately communicating VA or SSD disability rules, fees, and process steps.'],
                        ['Eligibility Assessment', '20', 'Asking qualifying health, work history, or military service/discharge questions.'],
                        ['Process & Deadline Compliance', '10', 'Explaining timelines, next steps, and critical filing deadlines accurately.'],
                        ['Documentation in CRM', '15', 'Complete, accurate CRM notes and guiding the client through e-sign/releases.'],
                        ['Objection Handling & Retention', '10', 'Addressing client hesitations with empathy, confidence, and clarity.'],
                      ].map(([cat, pts, desc]) => (
                        <tr key={cat} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                          <td style={{ padding: 10, fontSize: 13, fontWeight: 600 }}>{cat}</td>
                          <td style={{ padding: 10, fontSize: 13, fontWeight: 700, color: '#60a5fa' }}>{pts}</td>
                          <td style={{ padding: 10, fontSize: 13, color: 'var(--text-secondary)' }}>{desc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
                  <div style={{ padding: 16, background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.2)', borderRadius: 12 }}>
                    <h4 style={{ fontSize: 14, fontWeight: 700, color: '#10b981', marginBottom: 6 }}>✅ Acknowledge Scorecard</h4>
                    <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: 0 }}>
                      Click <strong>Acknowledge</strong> once you have reviewed your feedback and score breakdown.
                    </p>
                  </div>
                  <div style={{ padding: 16, background: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: 12 }}>
                    <h4 style={{ fontSize: 14, fontWeight: 700, color: '#f87171', marginBottom: 6 }}>⚖️ Submit a Dispute</h4>
                    <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: 0 }}>
                      Click <strong>Dispute</strong> with a clear explanation to automatically alert Quality Analysts and Team Leads for re-review.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: COACHING & PIP */}
          {activeTab === 'coaching' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="glass-card" style={{ padding: 24 }}>
                <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 14 }}>🎯 Coaching Logs &amp; PIP Plans (`/coaching`)</h2>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 18 }}>
                  Tabak Law, LLC uses structured 1-on-1 coaching sessions, follow-up tracking, and Performance Improvement Plans (PIPs) to help specialists excel.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ padding: 16, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border)', borderRadius: 12 }}>
                    <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>🙋‍♂️ Requesting 1-on-1 Coaching</h4>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                      Specialists can request feedback directly from any QA scorecard or the Coaching page. Both Quality Analysts and Team Leads receive real-time alerts to schedule the session.
                    </p>
                  </div>
                  <div style={{ padding: 16, background: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.25)', borderRadius: 12 }}>
                    <h4 style={{ fontSize: 14, fontWeight: 700, color: '#f87171', marginBottom: 4 }}>🚨 Overdue Follow-Up Aging Alerts</h4>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                      Open follow-ups past their scheduled date display an alert banner, red counter badge, and a 1-click <strong>Filter Overdue &amp; Due Today</strong> toggle so action items are always closed on time.
                    </p>
                  </div>
                  <div style={{ padding: 16, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border)', borderRadius: 12 }}>
                    <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>📈 Performance Improvement Plans (PIPs)</h4>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                      Active PIPs automatically calculate live average QA scores during the PIP window and support PDF documentation attachments.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: TIME OFF & COVERAGE */}
          {activeTab === 'timeoff' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="glass-card" style={{ padding: 24 }}>
                <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 14 }}>📅 Time Off &amp; Coverage Planner (`/time-off`)</h2>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 18 }}>
                  Submit personal time-off requests and monitor staffing safety levels across your division.
                </p>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, marginBottom: 18 }}>
                  <div style={{ padding: 16, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border)', borderRadius: 12 }}>
                    <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>📅 Coverage Calendar View</h4>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                      Color-coded daily staffing indicators:
                      <br />🟢 Safe (&ge; 80%) &nbsp;|&nbsp; 🟡 Caution (60%–79%) &nbsp;|&nbsp; 🔴 Shortage (&lt; 60%)
                      <br />Quality Analysts can view a <strong>read-only VA &amp; SSD team PTO calendar</strong> (with private reasons hidden) to avoid scheduling coaching when a rep is out.
                    </p>
                  </div>
                  <div style={{ padding: 16, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border)', borderRadius: 12 }}>
                    <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>✏️ Modify &amp; ❌ Cancel Your Own Requests</h4>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                      Use <strong>✏️ Edit Request</strong> or <strong>❌ Cancel Request</strong> on upcoming personal leaves. Modifying dates on an approved request resets it to <em>Pending</em> for re-approval. Only Admins/Team Leads can approve or reject requests.
                    </p>
                  </div>
                </div>

                <div style={{ padding: 14, background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: 10, fontSize: 13, color: '#fbbf24' }}>
                  ⚠️ <strong>Past Request Rule:</strong> Time-off requests whose end date has already passed cannot be edited or canceled.
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: FAQ & QUICK TIPS */}
          {activeTab === 'faq' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="glass-card" style={{ padding: 24 }}>
                <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 16 }}>❓ Frequently Asked Questions</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <h4 style={{ fontSize: 14, fontWeight: 700, color: '#fff', marginBottom: 4 }}>Q: I forgot my password—how do I get back in?</h4>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                      Click <strong>Forgot password?</strong> on the login page and enter your username or work email to receive a 30-minute reset link. If you don&apos;t have an email on file, an Admin is automatically notified and can send you a 1-time reset link or temporary password.
                    </p>
                  </div>
                  <div>
                    <h4 style={{ fontSize: 14, fontWeight: 700, color: '#fff', marginBottom: 4 }}>Q: Why do client/veteran names appear as &quot;J*** S***&quot;?</h4>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                      For data privacy compliance, full client names are automatically masked to initials before leaving your browser. Always enter the numeric <strong>Lead ID</strong> so you can match any record back to the CRM instantly.
                    </p>
                  </div>
                  <div>
                    <h4 style={{ fontSize: 14, fontWeight: 700, color: '#fff', marginBottom: 4 }}>Q: When should I use &quot;Intake Complete - Pending Review&quot; on the SSD Tracker?</h4>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                      Select <strong>Intake Complete - Pending Review</strong> when you have finished the SSD intake and the case is awaiting attorney or case-review clearance. Leads waiting 2+ days will automatically flag in the Pending Review aging queue.
                    </p>
                  </div>
                  <div>
                    <h4 style={{ fontSize: 14, fontWeight: 700, color: '#fff', marginBottom: 4 }}>Q: How do I know when my Time Off or QA Dispute is updated?</h4>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                      You receive both a real-time <strong>Notification Bell (🔔)</strong> alert inside the dashboard and an automated M365 Outlook email notification (when your work email is configured).
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
