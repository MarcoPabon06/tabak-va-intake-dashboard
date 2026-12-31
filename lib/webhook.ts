import getDb from './db'

export interface WebhookPayload {
  event_type:
    | 'time_off_requested'
    | 'time_off_updated'
    | 'coaching_requested'
    | 'coaching_updated'
    | 'document_issued'
    | 'document_reminder'
    | 'document_voided'
    | 'password_reset'
    | 'test'
  title: string
  recipients: string
  agent_name: string
  lob: string
  details: string
  link: string
  cta_label: string
  html_body: string
}

/**
 * Resolves list of admin recipient email addresses based on role & permissions matrix
 */
export function getAdminNotificationEmails(lob: string, capability: string): string[] {
  const recipients = new Set<string>()
  const db = getDb()

  // 1. Add configured global admin notification emails from settings if present
  const globalEmailsRow = db.prepare("SELECT value FROM settings WHERE key = 'admin_notification_emails'").get() as { value: string } | undefined
  if (globalEmailsRow?.value) {
    globalEmailsRow.value
      .split(',')
      .map(e => e.trim())
      .filter(e => e.includes('@'))
      .forEach(e => recipients.add(e))
  }

  // 2. Query users table for active superadmins, admins, and QA analysts
  const users = db.prepare("SELECT username, email, role, permissions FROM users WHERE active = 1 AND role IN ('master', 'superadmin', 'admin', 'qa')").all() as { username: string; email?: string | null; role: string; permissions?: string | null }[]

  for (const u of users) {
    const userEmail = (u.email && u.email.trim().includes('@')) ? u.email.trim() : (u.username.includes('@') ? u.username.trim() : null)
    if (!userEmail) continue

    if (u.role === 'master' || u.role === 'superadmin') {
      recipients.add(userEmail)
    } else if (u.role === 'qa') {
      // QAs receive VA & SSD quality/coaching notifications only (never time-off approval emails)
      const isQaLob = lob === 'VA' || lob === 'SSD' || lob === 'All'
      const isQaCapability = ['canManageCoaching', 'canViewQA', 'canPerformQA'].includes(capability)
      if (isQaLob && isQaCapability) {
        recipients.add(userEmail)
      }
    } else if (u.role === 'admin' && u.permissions) {
      try {
        const perms = JSON.parse(u.permissions)
        const allowedLobs = Array.isArray(perms.allowedLobs) ? perms.allowedLobs : ['VA']
        const hasLob = allowedLobs.includes(lob) || allowedLobs.includes('All')
        
        // Check capability permission (e.g. canApproveTimeOff or canManageCoaching)
        let hasCapability = Boolean(perms[capability])
        if (capability === 'canManageCoaching' && (perms.canPerformQA || perms.canViewQA)) {
          hasCapability = true
        }

        if (hasLob && hasCapability) {
          recipients.add(userEmail)
        }
      } catch {
        // Fallback
      }
    }
  }

  return Array.from(recipients)
}

/**
 * Resolves the work email of a specific agent/specialist (including superadmins as CC)
 */
export function getAgentEmail(agentName: string, capability: string = 'canApproveTimeOff'): string[] {
  const recipients = new Set<string>()
  const db = getDb()
  
  const user = db.prepare("SELECT email, username FROM users WHERE display_name = ? OR username = ? OR email = ?").get(agentName, agentName, agentName) as { email?: string; username: string } | undefined

  if (user?.email && user.email.includes('@')) {
    recipients.add(user.email.trim())
  } else if (user?.username && user.username.includes('@')) {
    recipients.add(user.username.trim())
  }

  // Include Super Admins / Managers as CC
  const adminList = getAdminNotificationEmails('VA', capability)
  adminList.forEach(e => recipients.add(e))

  return Array.from(recipients)
}

/**
 * Sends a JSON payload to the configured Microsoft Power Automate Webhook URL
 */
export async function sendPowerAutomateWebhook(payload: WebhookPayload): Promise<{ success: boolean; error?: string }> {
  try {
    const db = getDb()
    const row = db.prepare("SELECT value FROM settings WHERE key = 'power_automate_webhook_url'").get() as { value: string } | undefined
    const webhookUrl = row?.value || process.env.POWER_AUTOMATE_WEBHOOK_URL

    if (!webhookUrl || !webhookUrl.trim()) {
      console.warn('[webhook] Power Automate Webhook URL is not configured. Webhook skipped.')
      return { success: false, error: 'Power Automate Webhook URL is not configured in Settings.' }
    }

    const res = await fetch(webhookUrl.trim(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    if (!res.ok) {
      const text = await res.text()
      console.error('[webhook] Power Automate Webhook Error:', res.status, text)

      if (res.status === 401) {
        return {
          success: false,
          error: `Webhook returned 401 Unauthorized. In Power Automate, click the 'When an HTTP request is received' trigger -> Change 'Who can trigger the flow?' to 'Anyone'.`
        }
      }

      return { success: false, error: `Webhook returned status ${res.status}: ${text || res.statusText}` }
    }

    console.log('[webhook] Power Automate Webhook executed successfully:', payload.title)
    return { success: true }
  } catch (err: any) {
    console.error('[webhook] Exception triggering Power Automate Webhook:', err.message)
    return { success: false, error: err.message }
  }
}

/**
 * Gets base URL of application for dashboard links
 */
export function getAppBaseUrl(): string {
  const db = getDb()
  const row = db.prepare("SELECT value FROM settings WHERE key = 'app_base_url'").get() as { value: string } | undefined
  return (row?.value || process.env.NEXTAUTH_URL || 'https://tabak-dashboard.up.railway.app').replace(/\/+$/, '')
}

/**
 * Helper to build high-contrast HTML Email Template for M365 Outlook
 */
function buildHtmlEmail(params: {
  accentColor: string
  badgeText: string
  title: string
  subtitle: string
  agentName: string
  fields: { label: string; value: string; isBold?: boolean; color?: string }[]
  ctaLabel: string
  ctaUrl: string
}): string {
  const { accentColor, badgeText, title, subtitle, agentName, fields, ctaLabel, ctaUrl } = params

  const fieldsHtml = fields
    .map(
      f => `
      <div style="margin-bottom: 12px;">
        <div style="font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 2px;">${f.label}</div>
        <div style="font-size: 15px; font-weight: ${f.isBold ? '700' : '500'}; color: ${f.color || '#0f172a'};">${f.value}</div>
      </div>
    `
    )
    .join('')

  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta name="color-scheme" content="light dark">
  </head>
  <body style="font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #cbd5e1; box-shadow: 0 4px 12px rgba(0,0,0,0.05); overflow: hidden;">
      
      <!-- Header -->
      <div style="background: #0f172a; padding: 24px 28px; border-bottom: 4px solid ${accentColor};">
        <div style="display: inline-block; background: ${accentColor}; color: #ffffff; font-size: 11px; font-weight: 800; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; letter-spacing: 0.05em; margin-bottom: 8px;">
          ${badgeText}
        </div>
        <h1 style="font-size: 20px; font-weight: 800; color: #ffffff; margin: 0 0 4px 0; letter-spacing: -0.01em;">${title}</h1>
        <div style="font-size: 13px; color: #94a3b8;">${subtitle}</div>
      </div>

      <!-- Content Body -->
      <div style="padding: 28px;">
        <div style="background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
          ${fieldsHtml}
        </div>

        <!-- CTA Action Button -->
        <div style="text-align: center; margin-top: 28px; margin-bottom: 12px;">
          <a href="${ctaUrl}" target="_blank" style="display: inline-block; background: ${accentColor}; color: #ffffff !important; font-weight: 800; font-size: 15px; text-decoration: none; padding: 14px 28px; border-radius: 8px; box-shadow: 0 2px 6px rgba(0,0,0,0.15);">
            ${ctaLabel} &nbsp;&rarr;
          </a>
        </div>
      </div>

      <!-- Footer -->
      <div style="background: #f8fafc; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding: 16px 28px; text-align: center;">
        Tabak Law, LLC Internal Management System &middot; Automated M365 Alert
      </div>

    </div>
  </body>
  </html>
  `
}

/**
 * Send Webhook for Time-Off Request Submission (Specialist -> Admins)
 */
export async function sendTimeOffWebhookNotification(params: {
  agentName: string
  lob: string
  startDate: string
  endDate: string
  reason?: string
}) {
  const { agentName, lob, startDate, endDate, reason } = params
  const baseUrl = getAppBaseUrl()
  const lobLabel = lob === 'VA' ? 'VA Intake' : lob === 'SSD' ? 'SSD Intake' : 'Apps Team'
  const ctaUrl = `${baseUrl}/time-off`
  const title = `🌴 New Time-Off Request: ${agentName} (${lobLabel})`

  // Dynamically resolve recipients with canApproveTimeOff permission
  const recipientsList = getAdminNotificationEmails(lob, 'canApproveTimeOff')
  const recipientsStr = recipientsList.join(', ')

  const htmlBody = buildHtmlEmail({
    accentColor: '#10b981',
    badgeText: `${lobLabel} · Time-Off Request`,
    title,
    subtitle: `Action required by Time-Off Approval Manager`,
    agentName,
    fields: [
      { label: 'Specialist Representative', value: agentName, isBold: true },
      { label: 'Division / LOB', value: lobLabel, isBold: true },
      { label: 'Requested Period', value: `${startDate} &nbsp;&rarr;&nbsp; ${endDate}`, isBold: true, color: '#047857' },
      { label: 'Reason / Notes', value: reason || 'None provided' },
    ],
    ctaLabel: '✅ Review & Approve Request',
    ctaUrl,
  })

  return sendPowerAutomateWebhook({
    event_type: 'time_off_requested',
    title,
    recipients: recipientsStr,
    agent_name: agentName,
    lob: lobLabel,
    details: `Specialist: ${agentName}\nLOB: ${lobLabel}\nPeriod: ${startDate} to ${endDate}\nReason: ${reason || 'N/A'}`,
    link: ctaUrl,
    cta_label: '✅ Review & Approve Request',
    html_body: htmlBody,
  })
}

/**
 * Send Webhook for Time-Off Request Status Update (Manager -> Specialist)
 */
export async function sendTimeOffStatusWebhookNotification(params: {
  agentName: string
  startDate: string
  endDate: string
  status: string
  reviewedBy?: string
  managerNotes?: string
}) {
  const { agentName, startDate, endDate, status, reviewedBy, managerNotes } = params
  const baseUrl = getAppBaseUrl()
  const ctaUrl = `${baseUrl}/time-off`
  const isApproved = status === 'Approved'
  const title = isApproved
    ? `🌴 Time-Off Request Approved: ${agentName}`
    : `🌴 Time-Off Request ${status}: ${agentName}`
  const statusColor = isApproved ? '#10b981' : status === 'Rejected' ? '#ef4444' : '#64748b'

  // Send to the specialist who requested time off (+ superadmins CC)
  const recipientsList = getAgentEmail(agentName, 'canApproveTimeOff')
  const recipientsStr = recipientsList.join(', ')

  const htmlBody = buildHtmlEmail({
    accentColor: statusColor,
    badgeText: `Time-Off Request ${status}`,
    title,
    subtitle: isApproved ? `Your time-off request has been approved!` : `Your time-off request status was updated to ${status}`,
    agentName,
    fields: [
      { label: 'Specialist Representative', value: agentName, isBold: true },
      { label: 'Approved Period', value: `${startDate} &nbsp;&rarr;&nbsp; ${endDate}`, isBold: true, color: statusColor },
      { label: 'Decision Status', value: status, isBold: true, color: statusColor },
      { label: 'Reviewed By Manager', value: reviewedBy || 'Manager' },
      { label: 'Manager Notes', value: managerNotes || 'None' },
    ],
    ctaLabel: '🌴 View My Time-Off Calendar',
    ctaUrl,
  })

  return sendPowerAutomateWebhook({
    event_type: 'time_off_updated',
    title,
    recipients: recipientsStr,
    agent_name: agentName,
    lob: 'N/A',
    details: `Status: ${status}\nPeriod: ${startDate} to ${endDate}\nReviewed By: ${reviewedBy || 'Manager'}\nManager Notes: ${managerNotes || 'None'}`,
    link: ctaUrl,
    cta_label: '🌴 View My Time-Off Calendar',
    html_body: htmlBody,
  })
}

/**
 * Send Webhook for Coaching Request Submission (Specialist -> QA/Admins)
 */
export async function sendCoachingWebhookNotification(params: {
  agentName: string
  preferredDate?: string
  agentNotes: string
}) {
  const { agentName, preferredDate, agentNotes } = params
  const baseUrl = getAppBaseUrl()
  const ctaUrl = `${baseUrl}/coaching`
  const title = `🎯 QA 1:1 Coaching Requested: ${agentName}`

  // Dynamically resolve recipients with canManageCoaching / QA permissions (e.g. Brayan & Super Admins)
  const recipientsList = getAdminNotificationEmails('VA', 'canManageCoaching')
  const recipientsStr = recipientsList.join(', ')

  const htmlBody = buildHtmlEmail({
    accentColor: '#7c3aed',
    badgeText: `QA 1:1 Coaching Session`,
    title,
    subtitle: `Specialist requested 1-on-1 coaching & feedback session`,
    agentName,
    fields: [
      { label: 'Specialist Representative', value: agentName, isBold: true },
      { label: 'Preferred Date', value: preferredDate || 'Flexible / As soon as possible', isBold: true, color: '#6d28d9' },
      { label: 'Requested Topics / Notes', value: agentNotes },
    ],
    ctaLabel: '🎯 Review & Schedule QA 1:1 Session',
    ctaUrl,
  })

  return sendPowerAutomateWebhook({
    event_type: 'coaching_requested',
    title,
    recipients: recipientsStr,
    agent_name: agentName,
    lob: 'VA Intake',
    details: `Specialist: ${agentName}\nPreferred Date: ${preferredDate || 'Flexible'}\nNotes: ${agentNotes}`,
    link: ctaUrl,
    cta_label: '🎯 Review & Schedule QA 1:1 Session',
    html_body: htmlBody,
  })
}

/**
 * Send Webhook for Coaching Session Scheduled / Accepted / Completed (Coach -> Specialist)
 */
export async function sendCoachingStatusWebhookNotification(params: {
  agentName: string
  coachName: string
  sessionDate: string
  status: 'Scheduled' | 'Accepted' | 'Completed' | 'Declined'
  focusAreas?: string
  coachNotes?: string
}) {
  const { agentName, coachName, sessionDate, status, focusAreas, coachNotes } = params
  const baseUrl = getAppBaseUrl()
  const ctaUrl = `${baseUrl}/coaching`
  const isDeclined = status === 'Declined'
  const title = isDeclined
    ? `🎯 QA 1:1 Session Request Update: ${agentName}`
    : `🎯 QA 1:1 Coaching Session ${status}: ${agentName}`
  const statusColor = isDeclined ? '#ef4444' : '#7c3aed'

  // Send to the specialist who requested/received coaching (+ QA coaches CC)
  const recipientsList = getAgentEmail(agentName, 'canManageCoaching')
  const recipientsStr = recipientsList.join(', ')

  const htmlBody = buildHtmlEmail({
    accentColor: statusColor,
    badgeText: `QA 1:1 Coaching ${status}`,
    title,
    subtitle: isDeclined
      ? `Your coaching session request has been updated to ${status}`
      : `Your 1-on-1 coaching session with ${coachName} has been ${status.toLowerCase()}!`,
    agentName,
    fields: [
      { label: 'Specialist Representative', value: agentName, isBold: true },
      { label: 'QA Coach / Manager', value: coachName, isBold: true },
      { label: 'Session Date', value: sessionDate, isBold: true, color: statusColor },
      { label: 'Status', value: status, isBold: true, color: statusColor },
      { label: 'Focus Areas', value: focusAreas || 'QA Performance & Coaching' },
      { label: 'Coach Notes', value: coachNotes || 'None' },
    ],
    ctaLabel: '🎯 Open My Coaching Dashboard',
    ctaUrl,
  })

  return sendPowerAutomateWebhook({
    event_type: 'coaching_updated',
    title,
    recipients: recipientsStr,
    agent_name: agentName,
    lob: 'VA Intake',
    details: `Specialist: ${agentName}\nCoach: ${coachName}\nDate: ${sessionDate}\nStatus: ${status}\nNotes: ${coachNotes || 'N/A'}`,
    link: ctaUrl,
    cta_label: '🎯 Open My Coaching Dashboard',
    html_body: htmlBody,
  })
}

/**
 * Send Webhook for New QA Evaluation Uploaded (QA Admin -> Specialist)
 */
export async function sendQAUploadWebhookNotification(params: {
  agentName: string
  evalDate: string
  overallScore: number
  tier: string
  evaluatorName?: string
}) {
  const { agentName, evalDate, overallScore, tier, evaluatorName } = params
  const baseUrl = getAppBaseUrl()
  const ctaUrl = `${baseUrl}/qa`
  const title = `📋 New QA Evaluation Uploaded: ${agentName}`

  const recipientsList = getAgentEmail(agentName, 'canViewQA')
  const recipientsStr = recipientsList.join(', ')

  const htmlBody = buildHtmlEmail({
    accentColor: '#b82105',
    badgeText: `QA Call Evaluation`,
    title,
    subtitle: `Your QA performance score for ${evalDate} is ready for review and acknowledgement.`,
    agentName,
    fields: [
      { label: 'Specialist Representative', value: agentName, isBold: true },
      { label: 'Evaluation Date', value: evalDate, isBold: true },
      { label: 'Overall QA Score', value: `${overallScore}% (${tier})`, isBold: true, color: '#b82105' },
      { label: 'Evaluated By', value: evaluatorName || 'QA Team' },
    ],
    ctaLabel: '📋 Review & Acknowledge QA Evaluation',
    ctaUrl,
  })

  return sendPowerAutomateWebhook({
    event_type: 'coaching_updated',
    title,
    recipients: recipientsStr,
    agent_name: agentName,
    lob: 'Intake Division',
    details: `Specialist: ${agentName}\nDate: ${evalDate}\nScore: ${overallScore}% (${tier})\nEvaluator: ${evaluatorName || 'QA Team'}`,
    link: ctaUrl,
    cta_label: '📋 Review & Acknowledge QA Evaluation',
    html_body: htmlBody,
  })
}

/**
 * Send Webhook for QA Acknowledgement Reminder (Manager -> Specialist)
 */
export async function sendQAReminderWebhookNotification(params: {
  agentName: string
  evalDate: string
  overallScore?: number
  evaluatorName?: string
}) {
  const { agentName, evalDate, overallScore, evaluatorName } = params
  const baseUrl = getAppBaseUrl()
  const ctaUrl = `${baseUrl}/qa`
  const title = `⏰ QA Acknowledgement Reminder: ${agentName}`

  const recipientsList = getAgentEmail(agentName, 'canViewQA')
  const recipientsStr = recipientsList.join(', ')

  const htmlBody = buildHtmlEmail({
    accentColor: '#f59e0b',
    badgeText: `QA Acknowledgement Reminder`,
    title,
    subtitle: `Friendly reminder to review and acknowledge your QA evaluation from ${evalDate}.`,
    agentName,
    fields: [
      { label: 'Specialist Representative', value: agentName, isBold: true },
      { label: 'Evaluation Date', value: evalDate, isBold: true },
      { label: 'Overall QA Score', value: overallScore !== undefined ? `${overallScore}%` : 'Recorded', isBold: true, color: '#f59e0b' },
      { label: 'Action Required', value: 'Please log in to review feedback and submit your ACK.', isBold: true, color: '#b45309' },
    ],
    ctaLabel: '⏰ Review & Acknowledge QA Evaluation',
    ctaUrl,
  })

  return sendPowerAutomateWebhook({
    event_type: 'coaching_updated',
    title,
    recipients: recipientsStr,
    agent_name: agentName,
    lob: 'Intake Division',
    details: `Specialist: ${agentName}\nDate: ${evalDate}\nAction: Pending ACK Reminder`,
    link: ctaUrl,
    cta_label: '⏰ Review & Acknowledge QA Evaluation',
    html_body: htmlBody,
  })
}

/**
 * Resolves work emails for a list of specialists (usernames or display names), plus management CC
 */
export function getSpecialistsEmails(usernamesOrNames: string[], lob: string = 'VA'): string[] {
  const recipients = new Set<string>()
  const db = getDb()

  for (const identifier of usernamesOrNames) {
    if (!identifier) continue
    const trimmed = identifier.trim()
    if (trimmed.includes('@')) {
      recipients.add(trimmed)
    }

    const user = db
      .prepare('SELECT email, username FROM users WHERE username = ? OR display_name = ? OR email = ?')
      .get(trimmed, trimmed, trimmed) as { email?: string | null; username: string } | undefined

    if (user?.email && user.email.trim().includes('@')) {
      recipients.add(user.email.trim())
    } else if (user?.username && user.username.trim().includes('@')) {
      recipients.add(user.username.trim())
    }
  }

  // Also include Super Admins / Managers on CC
  const adminList = getAdminNotificationEmails(lob || 'VA', 'canManageUsers')
  adminList.forEach(e => recipients.add(e))

  return Array.from(recipients)
}

/**
 * Send Webhook for Official Communication / Signable Document Issued (Management -> Specialists)
 */
export async function sendDocumentIssuedWebhookNotification(params: {
  documentTitle: string
  category: string
  issuedBy: string
  issuingEntity?: string
  issueDate: string
  deadlineDate?: string | null
  isUrgent?: boolean
  targetType: string
  targetLob?: string | null
  recipientUsernames: string[]
  recipientDisplayNames: string[]
}) {
  const {
    documentTitle,
    category,
    issuedBy,
    issuingEntity = 'Andes Workforce, LLC (for Tabak Law, LLC)',
    issueDate,
    deadlineDate,
    isUrgent = false,
    targetType,
    targetLob,
    recipientUsernames,
    recipientDisplayNames,
  } = params

  const baseUrl = getAppBaseUrl()
  const ctaUrl = `${baseUrl}/dashboard`

  const accentColor = isUrgent ? '#dc2626' : '#2563eb'
  const badgeText = isUrgent
    ? '🚨 URGENT · Electronic Signature Required'
    : `📜 ${category || 'Official Communication'} · Signature Required`

  const title = isUrgent
    ? `🚨 URGENT Communication to Sign: ${documentTitle}`
    : `📜 Action Required — Sign Communication: ${documentTitle}`

  const targetScopeLabel =
    targetType === 'ALL'
      ? `All Active Specialists (${recipientDisplayNames.length})`
      : targetType === 'LOB'
      ? `${targetLob || 'VA'} Division (${recipientDisplayNames.length} Specialists)`
      : recipientDisplayNames.join(', ')

  const recipientsList = getSpecialistsEmails(
    [...recipientUsernames, ...recipientDisplayNames],
    targetLob || 'VA'
  )
  const recipientsStr = recipientsList.join(', ')

  const htmlBody = buildHtmlEmail({
    accentColor,
    badgeText,
    title,
    subtitle: `Issued by ${issuedBy} · Electronic Review & Signature Required`,
    agentName: targetScopeLabel,
    fields: [
      { label: 'Document Title', value: documentTitle, isBold: true, color: isUrgent ? '#dc2626' : '#0f172a' },
      { label: 'Category', value: category || 'Operational Policy', isBold: true },
      { label: 'Issuing Authority', value: `${issuedBy} — ${issuingEntity}` },
      { label: 'Assigned Recipients', value: targetScopeLabel, isBold: true },
      { label: 'Issue Date', value: issueDate },
      {
        label: 'Signature Deadline',
        value: deadlineDate || 'Immediate / Upon Receipt',
        isBold: true,
        color: isUrgent ? '#dc2626' : '#2563eb',
      },
      {
        label: 'Required Action',
        value: 'Log in to the Tabak Dashboard, review the full communication in your Pending Signatures banner, and submit your electronic signature.',
      },
    ],
    ctaLabel: '✍️ Review & Sign Document',
    ctaUrl,
  })

  return sendPowerAutomateWebhook({
    event_type: 'document_issued',
    title,
    recipients: recipientsStr,
    agent_name: targetScopeLabel,
    lob: targetLob || 'All Divisions',
    details: `Document: ${documentTitle}\nCategory: ${category}\nIssued By: ${issuedBy}\nIssue Date: ${issueDate}\nDeadline: ${deadlineDate || 'Immediate'}\nRecipients: ${recipientDisplayNames.join(', ')}`,
    link: ctaUrl,
    cta_label: '✍️ Review & Sign Document',
    html_body: htmlBody,
  })
}

/**
 * Send Webhook for Pending Document Signature Reminder (Management -> Specialist(s))
 */
export async function sendDocumentReminderWebhookNotification(params: {
  documentTitle: string
  category: string
  remindedBy: string
  deadlineDate?: string | null
  isUrgent?: boolean
  recipientUsernames: string[]
  recipientDisplayNames: string[]
  targetLob?: string | null
}) {
  const {
    documentTitle,
    category,
    remindedBy,
    deadlineDate,
    isUrgent = false,
    recipientUsernames,
    recipientDisplayNames,
    targetLob,
  } = params

  const baseUrl = getAppBaseUrl()
  const ctaUrl = `${baseUrl}/dashboard`
  const accentColor = isUrgent ? '#dc2626' : '#f59e0b'

  const recipientLabel =
    recipientDisplayNames.length === 1
      ? recipientDisplayNames[0]
      : `${recipientDisplayNames.length} Specialists (${recipientDisplayNames.join(', ')})`

  const title = `⏰ Signature Reminder: "${documentTitle}"`

  const recipientsList = getSpecialistsEmails(
    [...recipientUsernames, ...recipientDisplayNames],
    targetLob || 'VA'
  )
  const recipientsStr = recipientsList.join(', ')

  const htmlBody = buildHtmlEmail({
    accentColor,
    badgeText: '⏰ Pending Signature Reminder',
    title,
    subtitle: `${remindedBy} sent a reminder to complete your required electronic signature.`,
    agentName: recipientLabel,
    fields: [
      { label: 'Pending Specialist(s)', value: recipientLabel, isBold: true },
      { label: 'Document Title', value: documentTitle, isBold: true },
      { label: 'Category', value: category || 'Operational Policy' },
      {
        label: 'Signature Status',
        value: '⏳ Pending Electronic Signature',
        isBold: true,
        color: '#b45309',
      },
      {
        label: 'Signature Deadline',
        value: deadlineDate || 'Immediate Action Required',
        isBold: true,
        color: accentColor,
      },
      { label: 'Reminder Sent By', value: remindedBy },
    ],
    ctaLabel: '✍️ Open Dashboard & Sign Now',
    ctaUrl,
  })

  return sendPowerAutomateWebhook({
    event_type: 'document_reminder',
    title,
    recipients: recipientsStr,
    agent_name: recipientLabel,
    lob: targetLob || 'Intake Division',
    details: `Reminder for "${documentTitle}" sent by ${remindedBy} to: ${recipientDisplayNames.join(', ')}`,
    link: ctaUrl,
    cta_label: '✍️ Open Dashboard & Sign Now',
    html_body: htmlBody,
  })
}

/**
 * Send Webhook when an Official Communication is Voided (Management -> Assigned Specialists)
 */
export async function sendDocumentVoidedWebhookNotification(params: {
  documentTitle: string
  category: string
  voidedBy: string
  voidReason: string
  recipientUsernames: string[]
  recipientDisplayNames: string[]
  targetLob?: string | null
}) {
  const {
    documentTitle,
    category,
    voidedBy,
    voidReason,
    recipientUsernames,
    recipientDisplayNames,
    targetLob,
  } = params

  const baseUrl = getAppBaseUrl()
  const ctaUrl = `${baseUrl}/dashboard`
  const title = `🚫 Communication Voided: "${documentTitle}"`

  const recipientsList = getSpecialistsEmails(
    [...recipientUsernames, ...recipientDisplayNames],
    targetLob || 'VA'
  )
  const recipientsStr = recipientsList.join(', ')

  const htmlBody = buildHtmlEmail({
    accentColor: '#64748b',
    badgeText: '🚫 Document Officially Voided',
    title,
    subtitle: `This document was officially revoked by ${voidedBy} and no longer requires your signature.`,
    agentName: recipientDisplayNames.join(', '),
    fields: [
      { label: 'Document Title', value: documentTitle, isBold: true },
      { label: 'Category', value: category || 'Operational Policy' },
      { label: 'Voided By', value: voidedBy, isBold: true },
      { label: 'Reason for Voiding', value: voidReason, isBold: true, color: '#dc2626' },
      { label: 'Status', value: 'VOIDED — Removed from active signature queue', isBold: true, color: '#64748b' },
    ],
    ctaLabel: '📂 Open Dashboard',
    ctaUrl,
  })

  return sendPowerAutomateWebhook({
    event_type: 'document_voided',
    title,
    recipients: recipientsStr,
    agent_name: recipientDisplayNames.join(', '),
    lob: targetLob || 'All Divisions',
    details: `Document "${documentTitle}" voided by ${voidedBy}. Reason: ${voidReason}`,
    link: ctaUrl,
    cta_label: '📂 Open Dashboard',
    html_body: htmlBody,
  })
}

/**
 * Send Webhook for Self-Service or Admin-Initiated Password Reset Link
 */
export async function sendPasswordResetWebhookNotification(params: {
  displayName: string
  username: string
  email: string
  lob?: string
  resetUrl: string
  expiresMinutes: number
  initiatedBy?: string
}) {
  const { displayName, username, email, lob, resetUrl, expiresMinutes, initiatedBy } = params
  const title = `🔐 Password Reset Request — Tabak Team Dashboard`
  const subtitle = initiatedBy
    ? `An administrator (${initiatedBy}) generated a secure password reset link for your account.`
    : `We received a request to reset the password for your Tabak Team Dashboard account.`

  const htmlBody = buildHtmlEmail({
    accentColor: '#b82105',
    badgeText: '🔐 Account Security · Password Reset',
    title,
    subtitle,
    agentName: displayName,
    fields: [
      { label: 'Account Holder', value: displayName, isBold: true },
      { label: 'Username', value: username, isBold: true },
      { label: 'Link Validity', value: `Single-use · Expires in ${expiresMinutes} minutes`, isBold: true, color: '#b45309' },
      {
        label: 'Security Notice',
        value: 'If you did not request this reset, you can safely ignore this email — your current password will remain unchanged.',
      },
    ],
    ctaLabel: '🔑 Reset My Password',
    ctaUrl: resetUrl,
  })

  return sendPowerAutomateWebhook({
    event_type: 'password_reset',
    title,
    recipients: email,
    agent_name: displayName,
    lob: lob || 'VA',
    details: `Password reset link requested for ${displayName} (${username}). Expires in ${expiresMinutes} minutes.`,
    link: resetUrl,
    cta_label: '🔑 Reset My Password',
    html_body: htmlBody,
  })
}

