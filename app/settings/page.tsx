'use client'

import { useState, useEffect, useCallback } from 'react'
import Navigation from '@/components/Navigation'
import AdminOperationsPanel from '@/components/AdminOperationsPanel'

interface GoalConfig {
  key: string
  label: string
  icon: string
  unit: string
  description: string
  min: number
  max: number
}

const VA_GOAL_FIELDS: GoalConfig[] = [
  {
    key: 'goal_signed_retainers_va',
    label: 'Monthly Signed Retainers (VA)',
    icon: '✅',
    unit: 'retainers',
    description: 'Target signed retainers per VA agent per month',
    min: 1,
    max: 200,
  },
  {
    key: 'goal_conversion_rate_va',
    label: 'Conversion Rate (VA)',
    icon: '📈',
    unit: '%',
    description: 'Target conversion rate for VA team (Signed ÷ Total Cases)',
    min: 1,
    max: 100,
  },
  {
    key: 'goal_avg_capd_va',
    label: 'Average CAPD (VA)',
    icon: '📞',
    unit: 'calls/day',
    description: 'Target average Calls Attempted Per Day for VA team',
    min: 1,
    max: 200,
  },
]

const SSD_GOAL_FIELDS: GoalConfig[] = [
  {
    key: 'goal_converted_cases_ssd',
    label: 'Monthly Converted Cases (SSD)',
    icon: '💼',
    unit: 'cases',
    description: 'Target converted cases per SSD agent per month',
    min: 1,
    max: 200,
  },
  {
    key: 'goal_conversion_rate_ssd',
    label: 'Conversion Rate (SSD)',
    icon: '📈',
    unit: '%',
    description: 'Target conversion rate for SSD team (Converted ÷ Signed)',
    min: 1,
    max: 100,
  },
  {
    key: 'goal_avg_capd_ssd',
    label: 'Average CAPD (SSD)',
    icon: '📞',
    unit: 'calls/day',
    description: 'Target average Calls Attempted Per Day for SSD team',
    min: 1,
    max: 200,
  },
]

const APPS_GOAL_FIELDS: GoalConfig[] = [
  {
    key: 'goal_apps_filed_apps',
    label: 'Monthly Applications Filed (Apps)',
    icon: '📝',
    unit: 'apps',
    description: 'Target completed SSA applications per Apps agent per month',
    min: 1,
    max: 200,
  },
  {
    key: 'goal_conversion_rate_apps',
    label: 'Conversion Rate (Apps)',
    icon: '📈',
    unit: '%',
    description: 'Target conversion rate for Apps team (Converted ÷ Total Apps)',
    min: 1,
    max: 100,
  },
  {
    key: 'goal_converted_cases_apps',
    label: 'Monthly Converted Cases (Apps)',
    icon: '✅',
    unit: 'cases',
    description: 'Target converted cases per Apps agent per month',
    min: 1,
    max: 200,
  },
  {
    key: 'apps_bonus_rate_per_converted',
    label: 'Bonus Rate per Converted App ($)',
    icon: '💵',
    unit: '$',
    description: 'Estimated bonus dollar amount awarded per converted application',
    min: 0,
    max: 500,
  },
]

export default function SettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testingWebhook, setTestingWebhook] = useState(false)
  const [testWebhookResult, setTestWebhookResult] = useState<{ success?: boolean; message?: string } | null>(null)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    async function load() {
      setLoading(true)
      try {
        const res = await fetch('/api/settings')
        const json = await res.json()
        setSettings(json)
      } catch {
        setError('Failed to load settings')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  function updateSetting(key: string, value: string) {
    setSettings((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSave() {
    setSaving(true)
    setError('')
    setSuccess(false)
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      })
      if (!res.ok) throw new Error('Failed to save')
      setSuccess(true)
      setTimeout(() => setSuccess(false), 4000)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleTestWebhook() {
    setTestingWebhook(true)
    setTestWebhookResult(null)
    try {
      // First save current settings
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      })

      const res = await fetch('/api/test-webhook', { method: 'POST' })
      const json = await res.json()
      if (!json.success) {
        setTestWebhookResult({ success: false, message: json.error || 'Failed to trigger test webhook' })
      } else {
        setTestWebhookResult({ success: true, message: 'Power Automate Webhook executed successfully! Check your M365 Outlook inbox.' })
      }
    } catch (err: any) {
      setTestWebhookResult({ success: false, message: err.message })
    } finally {
      setTestingWebhook(false)
    }
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Navigation />
      <main style={{ marginLeft: 'var(--sidebar-width)', flex: 1, padding: '32px 28px', background: 'var(--bg-primary)' }}>
        <div style={{ maxWidth: 950 }}>
          {/* Header */}
          <div style={{ marginBottom: 28 }}>
            <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 4 }}>Settings</h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
              Configure separate monthly targets for your VA and SSD intake teams. These goals determine the progress bars and streaks displayed on each specialist's personal dashboard.
            </p>
          </div>

          {/* Feedback */}
          {success && (
            <div style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: 10, padding: '12px 16px', marginBottom: 16, color: '#10b981', fontSize: 14, fontWeight: 600 }}>
              ✅ Settings saved successfully! Changes are live immediately.
            </div>
          )}
          {error && (
            <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, padding: '12px 16px', marginBottom: 16, color: '#ef4444', fontSize: 14 }}>
              ❌ {error}
            </div>
          )}

          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '40px 0', color: 'var(--text-secondary)' }}>
              <span style={{ width: 20, height: 20, border: '2px solid rgba(184, 33, 5, 0.3)', borderTopColor: '#b82105', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.8s linear infinite' }} />
              Loading settings…
            </div>
          ) : (
            <>
              {/* Dual LOB settings grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 20, marginBottom: 20 }}>
                
                {/* VA Team Goals Card */}
                <div className="glass-card" style={{ padding: '24px 28px', borderColor: 'rgba(184, 33, 5, 0.25)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                    <span style={{ fontSize: 20 }}>🇺🇸</span>
                    <div>
                      <h2 style={{ fontSize: 16, fontWeight: 700 }}>VA Intake Goals</h2>
                      <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Target settings for the Veterans Benefits LOB</p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                    {VA_GOAL_FIELDS.map((field) => {
                      const defVal = field.key === 'goal_signed_retainers_va' ? '35' : field.key === 'goal_conversion_rate_va' ? '65' : '40'
                      const val = settings[field.key] ?? defVal
                      const numVal = parseInt(val) || 0
                      return (
                        <div key={field.key}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                            <span style={{ fontSize: 16 }}>{field.icon}</span>
                            <label className="field-label" style={{ marginBottom: 0 }}>{field.label}</label>
                          </div>
                          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, paddingLeft: 24 }}>{field.description}</p>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 14, paddingLeft: 24 }}>
                            <input
                              id={`setting-${field.key}`}
                              type="range"
                              min={field.min}
                              max={field.max}
                              value={numVal}
                              onChange={(e) => updateSetting(field.key, e.target.value)}
                              style={{
                                flex: 1,
                                height: 6,
                                appearance: 'none',
                                background: `linear-gradient(to right, #b82105 0%, #b82105 ${((numVal - field.min) / (field.max - field.min)) * 100}%, rgba(255,255,255,0.08) ${((numVal - field.min) / (field.max - field.min)) * 100}%, rgba(255,255,255,0.08) 100%)`,
                                borderRadius: 4,
                                outline: 'none',
                                cursor: 'pointer',
                              }}
                            />
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <input
                                type="number"
                                className="input-field"
                                min={field.min}
                                max={field.max}
                                value={val}
                                onChange={(e) => updateSetting(field.key, e.target.value)}
                                style={{ width: 80, textAlign: 'center', fontWeight: 700, fontSize: 16 }}
                              />
                              <span style={{ fontSize: 12, color: 'var(--text-muted)', minWidth: 60 }}>{field.unit}</span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* SSD Team Goals Card */}
                <div className="glass-card" style={{ padding: '24px 28px', borderColor: 'rgba(236,72,153,0.25)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                    <span style={{ fontSize: 20 }}>💼</span>
                    <div>
                      <h2 style={{ fontSize: 16, fontWeight: 700 }}>SSD Intake Goals</h2>
                      <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Target settings for the Disability LOB</p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                    {SSD_GOAL_FIELDS.map((field) => {
                      const defVal = field.key === 'goal_converted_cases_ssd' ? '35' : field.key === 'goal_conversion_rate_ssd' ? '65' : '40'
                      const val = settings[field.key] ?? defVal
                      const numVal = parseInt(val) || 0
                      return (
                        <div key={field.key}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                            <span style={{ fontSize: 16 }}>{field.icon}</span>
                            <label className="field-label" style={{ marginBottom: 0 }}>{field.label}</label>
                          </div>
                          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, paddingLeft: 24 }}>{field.description}</p>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 14, paddingLeft: 24 }}>
                            <input
                              id={`setting-${field.key}`}
                              type="range"
                              min={field.min}
                              max={field.max}
                              value={numVal}
                              onChange={(e) => updateSetting(field.key, e.target.value)}
                              style={{
                                flex: 1,
                                height: 6,
                                appearance: 'none',
                                background: `linear-gradient(to right, #ec4899 0%, #ec4899 ${((numVal - field.min) / (field.max - field.min)) * 100}%, rgba(255,255,255,0.08) ${((numVal - field.min) / (field.max - field.min)) * 100}%, rgba(255,255,255,0.08) 100%)`,
                                borderRadius: 4,
                                outline: 'none',
                                cursor: 'pointer',
                              }}
                            />
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <input
                                type="number"
                                className="input-field"
                                min={field.min}
                                max={field.max}
                                value={val}
                                onChange={(e) => updateSetting(field.key, e.target.value)}
                                style={{ width: 80, textAlign: 'center', fontWeight: 700, fontSize: 16 }}
                              />
                              <span style={{ fontSize: 12, color: 'var(--text-muted)', minWidth: 60 }}>{field.unit}</span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Apps Team Goals Card */}
                <div className="glass-card" style={{ padding: '24px 28px', borderColor: 'rgba(16,185,129,0.25)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                    <span style={{ fontSize: 20 }}>📲</span>
                    <div>
                      <h2 style={{ fontSize: 16, fontWeight: 700 }}>Apps Team Goals</h2>
                      <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Target settings for the SSA Applications Filing LOB</p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                    {APPS_GOAL_FIELDS.map((field) => {
                      const defVal = field.key === 'goal_apps_filed_apps' ? '30' : field.key === 'goal_conversion_rate_apps' ? '75' : '20'
                      const val = settings[field.key] ?? defVal
                      const numVal = parseInt(val) || 0
                      return (
                        <div key={field.key}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                            <span style={{ fontSize: 16 }}>{field.icon}</span>
                            <label className="field-label" style={{ marginBottom: 0 }}>{field.label}</label>
                          </div>
                          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, paddingLeft: 24 }}>{field.description}</p>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 14, paddingLeft: 24 }}>
                            <input
                              id={`setting-${field.key}`}
                              type="range"
                              min={field.min}
                              max={field.max}
                              value={numVal}
                              onChange={(e) => updateSetting(field.key, e.target.value)}
                              style={{
                                flex: 1,
                                height: 6,
                                appearance: 'none',
                                background: `linear-gradient(to right, #10b981 0%, #10b981 ${((numVal - field.min) / (field.max - field.min)) * 100}%, rgba(255,255,255,0.08) ${((numVal - field.min) / (field.max - field.min)) * 100}%, rgba(255,255,255,0.08) 100%)`,
                                borderRadius: 4,
                                outline: 'none',
                                cursor: 'pointer',
                              }}
                            />
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <input
                                type="number"
                                className="input-field"
                                min={field.min}
                                max={field.max}
                                value={val}
                                onChange={(e) => updateSetting(field.key, e.target.value)}
                                style={{ width: 80, textAlign: 'center', fontWeight: 700, fontSize: 16 }}
                              />
                              <span style={{ fontSize: 12, color: 'var(--text-muted)', minWidth: 60 }}>{field.unit}</span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

              </div>

              {/* Preview Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 20, marginBottom: 20 }}>
                
                {/* VA Preview */}
                <div className="glass-card" style={{ padding: '18px 24px' }}>
                  <h3 style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 14 }}>
                    Preview — VA Agent dashboard view
                  </h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                    {VA_GOAL_FIELDS.map((field) => {
                      const def = field.key === 'goal_signed_retainers_va' ? 35 : field.key === 'goal_conversion_rate_va' ? 65 : 40
                      const goal = parseInt(settings[field.key] || String(def))
                      const previewValue = Math.round(goal * 0.6)
                      return (
                        <div key={field.key} style={{ padding: '10px 12px', background: 'rgba(255,255,255,0.02)', borderRadius: 10, border: '1px solid var(--border)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{field.label.split(' ')[0]}</span>
                            <span style={{ fontSize: 10, color: '#b82105', fontWeight: 700 }}>60%</span>
                          </div>
                          <div style={{ fontSize: 18, fontWeight: 800, color: '#b82105', marginBottom: 2 }}>
                            {previewValue}{field.unit === '%' ? '%' : ''}
                          </div>
                          <div style={{ fontSize: 9, color: 'var(--text-muted)', marginBottom: 4 }}>Goal: {goal}</div>
                          <div style={{ height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: '60%', background: '#b82105' }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* SSD Preview */}
                <div className="glass-card" style={{ padding: '18px 24px' }}>
                  <h3 style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 14 }}>
                    Preview — SSD Agent dashboard view
                  </h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                    {SSD_GOAL_FIELDS.map((field) => {
                      const def = field.key === 'goal_converted_cases_ssd' ? 35 : field.key === 'goal_conversion_rate_ssd' ? 65 : 40
                      const goal = parseInt(settings[field.key] || String(def))
                      const previewValue = Math.round(goal * 0.6)
                      return (
                        <div key={field.key} style={{ padding: '10px 12px', background: 'rgba(255,255,255,0.02)', borderRadius: 10, border: '1px solid var(--border)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{field.label.split(' ')[0]}</span>
                            <span style={{ fontSize: 10, color: '#ec4899', fontWeight: 700 }}>60%</span>
                          </div>
                          <div style={{ fontSize: 18, fontWeight: 800, color: '#ec4899', marginBottom: 2 }}>
                            {previewValue}{field.unit === '%' ? '%' : ''}
                          </div>
                          <div style={{ fontSize: 9, color: 'var(--text-muted)', marginBottom: 4 }}>Goal: {goal}</div>
                          <div style={{ height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: '60%', background: '#ec4899' }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

              </div>

              {/* Section 4: Microsoft 365 Power Automate Webhook (Option 2) */}
              <div className="glass-card" style={{ padding: '24px 28px', marginBottom: 24, border: '1px solid rgba(59, 130, 246, 0.3)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                  <span style={{ fontSize: 24 }}>⚡</span>
                  <div>
                    <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0, color: '#3b82f6' }}>Microsoft 365 Power Automate Webhook (Internal M365 Email)</h2>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                      Sends instant notifications directly through your Microsoft 365 work account via Power Automate. 100% internal M365 email delivery with 0% spam filtering!
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <label className="field-label">Power Automate HTTP POST Webhook URL</label>
                    <input
                      type="text"
                      className="input-field"
                      placeholder="e.g. https://prod-123.westus.logic.azure.com:443/workflows/..."
                      value={settings.power_automate_webhook_url || ''}
                      onChange={(e) => updateSetting('power_automate_webhook_url', e.target.value)}
                    />
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                      Copy your HTTP POST URL from your Power Automate flow at <a href="https://make.powerautomate.com" target="_blank" rel="noreferrer" style={{ color: '#3b82f6', textDecoration: 'underline' }}>make.powerautomate.com</a>.
                    </div>
                  </div>

                  {testWebhookResult && (
                    <div
                      style={{
                        padding: '12px 16px',
                        borderRadius: 8,
                        fontSize: 13,
                        fontWeight: 600,
                        background: testWebhookResult.success ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                        border: testWebhookResult.success ? '1px solid rgba(16,185,129,0.3)' : '1px solid rgba(239,68,68,0.3)',
                        color: testWebhookResult.success ? '#10b981' : '#ef4444',
                      }}
                    >
                      {testWebhookResult.success ? '✅ ' : '❌ '} {testWebhookResult.message}
                    </div>
                  )}
                </div>
              </div>

              {/* Google Gemini AI Configuration */}
              <div className="glass-card" style={{ padding: 24, marginBottom: 24, borderLeft: '4px solid #6366f1' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                  <span style={{ fontSize: 24 }}>🤖</span>
                  <div>
                    <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#fff' }}>
                      Google Gemini AI Executive Reporting
                    </h2>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '2px 0 0' }}>
                      Powers automated executive operations briefings and management memos
                    </p>
                  </div>
                </div>

                <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 16 }}>
                  Enter your Google Gemini API key to enable the <strong>AI Executive Report Studio</strong> on the main dashboard.
                  You can get a free key anytime from{' '}
                  <a href="https://aistudio.google.com/" target="_blank" rel="noreferrer" style={{ color: '#60a5fa', textDecoration: 'underline' }}>
                    Google AI Studio
                  </a>.
                </p>

                {settings.has_gemini_key === 'true' && (
                  <div style={{ background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: 8, padding: '10px 14px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 16 }}>✅</span>
                    <span style={{ fontSize: 12, color: '#34d399', fontWeight: 600 }}>
                      Active API Key Configured ({settings.gemini_key_preview || 'Saved in Database'})
                    </span>
                  </div>
                )}

                <div>
                  <label className="field-label" style={{ marginBottom: 6 }}>
                    {settings.has_gemini_key === 'true' ? 'Update Gemini API Key' : 'Gemini API Key'}
                  </label>
                  <input
                    type="password"
                    className="input-field"
                    placeholder="AIzaSy..."
                    style={{ maxWidth: 450, fontFamily: 'monospace', fontSize: 13 }}
                    value={settings.gemini_api_key || ''}
                    onChange={(e) => updateSetting('gemini_api_key', e.target.value)}
                  />
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                    Your key is securely stored and never exposed to client browsers or regular users.
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 12, marginBottom: 32 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '10px 20px', fontSize: 14, background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', border: '1px solid rgba(59, 130, 246, 0.3)' }}
                  onClick={handleTestWebhook}
                  disabled={testingWebhook || saving}
                >
                  {testingWebhook ? 'Testing Webhook…' : '🧪 Send Test Webhook'}
                </button>
                <button
                  id="btn-save-settings"
                  className="btn-primary"
                  style={{ padding: '10px 24px', fontSize: 14 }}
                  onClick={handleSave}
                  disabled={saving || testingWebhook}
                >
                  {saving ? 'Saving…' : 'Save Target Settings & Webhook Config'}
                </button>
              </div>

              {/* Security Suite & Upload Audit Trail */}
              <SecurityAuditTrailCard />

              {/* Safe Online SQLite Backup & Admin Activity Audit Log */}
              <AdminOperationsPanel />
            </>
          )}
        </div>
      </main>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        input[type="range"]::-webkit-slider-thumb {
          appearance: none;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: #b82105;
          cursor: pointer;
          border: 2px solid #f8fafc;
          box-shadow: 0 2px 6px rgba(184, 33, 5, 0.4);
        }
        input[type="range"]::-moz-range-thumb {
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: #b82105;
          cursor: pointer;
          border: 2px solid #f8fafc;
          box-shadow: 0 2px 6px rgba(184, 33, 5, 0.4);
        }
      `}</style>
    </div>
  )
}

function SecurityAuditTrailCard() {
  const [logs, setLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<number | 'all'>(10)
  const [totalRecords, setTotalRecords] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [searchQuery, setSearchQuery] = useState('')

  const fetchLogs = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set('page', page.toString())
      params.set('limit', pageSize.toString())
      if (typeFilter !== 'ALL') params.set('upload_type', typeFilter)
      if (searchQuery.trim()) params.set('search', searchQuery.trim())

      const res = await fetch(`/api/admin/audit-logs?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setLogs(data.logs || [])
        setTotalRecords(data.total || 0)
        setTotalPages(data.totalPages || 1)
      } else {
        setLogs([])
      }
    } catch {
      setLogs([])
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, typeFilter, searchQuery])

  useEffect(() => {
    fetchLogs()
  }, [fetchLogs])

  function formatBytes(bytes: number) {
    if (!bytes) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
  }

  function getStatusBadge(status: string) {
    if (status === 'SUCCESS') {
      return (
        <span
          style={{
            padding: '2px 8px',
            borderRadius: 8,
            fontSize: 10,
            fontWeight: 700,
            background: 'rgba(16,185,129,0.15)',
            color: '#10b981',
            border: '1px solid rgba(16,185,129,0.3)',
          }}
        >
          ✅ SUCCESS
        </span>
      )
    }
    return (
      <span
        style={{
          padding: '2px 8px',
          borderRadius: 8,
          fontSize: 10,
          fontWeight: 700,
          background: 'rgba(239,68,68,0.15)',
          color: '#ef4444',
          border: '1px solid rgba(239,68,68,0.3)',
        }}
      >
        ❌ REJECTED
      </span>
    )
  }

  function formatUploadType(type: string) {
    switch (type) {
      case 'call_report': return '📞 CRM Call Report'
      case 'eod_report': return '📊 EOD Report'
      case 'va_leads': return '📑 VA Leads'
      case 'apps_team': return '📲 Apps Team'
      case 'qa_scores': return '📋 QA Scores'
      case 'ssd_converted': return '💼 SSD Converted'
      case 'ssd_leads': return '📋 SSD Leads'
      case 'pip': return '📈 PIP Plan'
      default: return type
    }
  }

  const startRecord = pageSize === 'all' ? 1 : Math.min((page - 1) * (pageSize as number) + 1, totalRecords)
  const endRecord = pageSize === 'all' ? totalRecords : Math.min(page * (pageSize as number), totalRecords)
  const [exporting, setExporting] = useState(false)

  async function handleExportAuditLog(formatType: 'log' | 'csv') {
    setExporting(true)
    try {
      const params = new URLSearchParams()
      params.set('limit', 'all')
      if (typeFilter !== 'ALL') params.set('upload_type', typeFilter)
      if (searchQuery.trim()) params.set('search', searchQuery.trim())

      const res = await fetch(`/api/admin/audit-logs?${params.toString()}`)
      const data = res.ok ? await res.json() : { logs }
      const exportRows: any[] = data.logs || logs || []
      const nowIso = new Date().toISOString()
      const dateStamp = nowIso.slice(0, 10)

      let content = ''
      let mimeType = 'text/plain;charset=utf-8'
      let filename = `tabak-security-upload-audit-${dateStamp}.${formatType}`

      if (formatType === 'log') {
        const headerLines = [
          '========================================================================================',
          'TABAK LAW, LLC — OPERATIONS DASHBOARD SECURITY & UPLOAD AUDIT LOG',
          `Generated At (UTC): ${nowIso}`,
          `Total Events Exported: ${exportRows.length}`,
          '----------------------------------------------------------------------------------------',
          'TECHNICAL ARCHITECTURE & ZERO-PERSISTENCE ATTESTATION:',
          '1. Zero Disk Persistence: Uploaded Excel/CSV files are processed strictly in volatile',
          '   RAM buffers (Buffer.from(await file.arrayBuffer())) and are NEVER written to disk.',
          '2. No Raw Spreadsheet Content Logged: Neither application logs (stdout/stderr) nor',
          '   the upload_audit_logs table record raw spreadsheet rows, phone numbers, or SSNs.',
          '3. Client/Veteran Name Anonymization: All client and veteran names across manual entries',
          '   and Excel imports are automatically masked to initials (e.g., "J*** S***") with Lead ID.',
          '4. Cryptographic Verification: Only file metadata and a one-way SHA-256 hash digest',
          '   of the file buffer are recorded below for non-repudiation.',
          '========================================================================================',
          '',
        ]
        const bodyLines = exportRows.map((r) => {
          return `[${r.created_at} UTC] STATUS=${r.status} | TYPE=${r.upload_type} | USER="${r.user_name || r.username}" (${r.username}) | FILE="${r.filename}" | SIZE=${r.file_size_bytes || 0}B | ROWS_PROCESSED=${r.rows_processed || 0} | SHA256=${r.file_hash_sha256 || 'N/A'} | DETAILS=${r.details || 'OK; raw buffer discarded from RAM'}`
        })
        content = [...headerLines, ...(bodyLines.length > 0 ? bodyLines : ['[NO UPLOAD EVENTS RECORDED]']), ''].join('\n')
      } else {
        mimeType = 'text/csv;charset=utf-8'
        const headers = ['ID', 'Timestamp_UTC', 'Status', 'Upload_Type', 'User_Display_Name', 'Username', 'Filename', 'File_Size_Bytes', 'Rows_Processed', 'SHA256_Hash', 'Details']
        const csvEscape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`
        const rowsCsv = exportRows.map((r) =>
          [
            r.id,
            r.created_at,
            r.status,
            r.upload_type,
            r.user_name || r.username,
            r.username,
            r.filename,
            r.file_size_bytes || 0,
            r.rows_processed || 0,
            r.file_hash_sha256 || '',
            r.details || 'Processed in memory; raw file discarded',
          ].map(csvEscape).join(',')
        )
        content = [headers.join(','), ...rowsCsv].join('\n')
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

  return (
    <div className="glass-card" style={{ padding: '24px', borderColor: 'rgba(59,130,246,0.3)', marginTop: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0, color: '#60a5fa', display: 'flex', alignItems: 'center', gap: 8 }}>
            🛡️ File Upload Security Suite & Audit Trail
          </h3>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '4px 0 0' }}>
            Zero-persistence in-memory processing, binary magic byte authentication, formula injection neutralization, and immutable upload history.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExportAuditLog('log')}
            className="btn-secondary"
            style={{
              padding: '7px 13px',
              fontSize: 12,
              fontWeight: 700,
              color: '#60a5fa',
              borderColor: 'rgba(59,130,246,0.35)',
              background: 'rgba(59,130,246,0.1)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            📥 {exporting ? 'Exporting...' : 'Download IT Audit Log (.LOG)'}
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExportAuditLog('csv')}
            className="btn-secondary"
            style={{
              padding: '7px 13px',
              fontSize: 12,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            📊 Export CSV
          </button>
        </div>
      </div>

      {/* Security Status Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, marginBottom: 20 }}>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px 14px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#10b981' }}>✅ Magic Byte Verification</div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>Binary header check (PK\x03\x04)</div>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px 14px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#10b981' }}>✅ Formula Injection Shield</div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>Neutralizes =, +, -, @, | triggers</div>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px 14px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#10b981' }}>✅ Zero Disk Persistence</div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>Parsed in RAM; no files saved</div>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px 14px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#10b981' }}>✅ Name & PII Auto-Mask</div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>Masks names (J*** S***), phones & SSNs</div>
        </div>
      </div>

      {/* Audit Log Table Header & Filter Bar */}
      <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
          <h4 style={{ fontSize: 13, fontWeight: 700, color: '#cbd5e1', textTransform: 'uppercase', margin: 0 }}>
            Recent File Upload Events
          </h4>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="text"
              placeholder="🔍 Search file or user..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              className="input-field"
              style={{
                fontSize: 11.5,
                padding: '5px 10px',
                margin: 0,
                width: 170,
                background: 'rgba(255,255,255,0.05)',
              }}
            />

            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value)
                setPage(1)
              }}
              className="input-field"
              style={{
                fontSize: 11.5,
                padding: '5px 10px',
                margin: 0,
                background: '#0a1628',
                color: '#fff',
                width: 140,
              }}
            >
              <option value="ALL">All Types</option>
              <option value="call_report">CRM Call Report</option>
              <option value="ssd_converted">SSD Converted</option>
              <option value="va_leads">VA Leads</option>
              <option value="apps_team">Apps Team</option>
              <option value="qa_scores">QA Scores</option>
              <option value="eod_report">EOD Report</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div style={{ fontSize: 12, color: '#94a3b8', textAlign: 'center', padding: 30 }}>
            ⏳ Loading upload audit trail...
          </div>
        ) : logs.length === 0 ? (
          <div style={{ fontSize: 12, color: '#94a3b8', textAlign: 'center', padding: 30 }}>
            No upload audit events found.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, textAlign: 'left' }}>
              <thead>
                <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                  <th style={{ padding: '8px 10px' }}>Timestamp</th>
                  <th style={{ padding: '8px 10px' }}>User</th>
                  <th style={{ padding: '8px 10px' }}>Type</th>
                  <th style={{ padding: '8px 10px' }}>File Name</th>
                  <th style={{ padding: '8px 10px' }}>Size</th>
                  <th style={{ padding: '8px 10px' }}>Rows</th>
                  <th style={{ padding: '8px 10px' }}>SHA-256 Hash</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td style={{ padding: '8px 10px', color: '#94a3b8' }}>{log.created_at}</td>
                    <td style={{ padding: '8px 10px', fontWeight: 600, color: '#fff' }}>{log.user_name || log.username}</td>
                    <td style={{ padding: '8px 10px', color: '#cbd5e1' }}>{formatUploadType(log.upload_type)}</td>
                    <td style={{ padding: '8px 10px', color: '#60a5fa', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={log.filename}>
                      {log.filename}
                    </td>
                    <td style={{ padding: '8px 10px', color: '#94a3b8' }}>{formatBytes(log.file_size_bytes)}</td>
                    <td style={{ padding: '8px 10px', color: '#fff', fontWeight: 700 }}>{log.rows_processed}</td>
                    <td style={{ padding: '8px 10px', fontFamily: 'monospace', color: '#64748b', fontSize: 10 }} title={log.file_hash_sha256}>
                      {log.file_hash_sha256 ? `${log.file_hash_sha256.slice(0, 10)}...` : '—'}
                    </td>
                    <td style={{ padding: '8px 10px', textAlign: 'right' }}>{getStatusBadge(log.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Controls */}
        {totalRecords > 0 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 6px 0 6px',
              borderTop: '1px solid rgba(255,255,255,0.06)',
              marginTop: 10,
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              Showing <strong>{startRecord}</strong> to <strong>{endRecord}</strong> of <strong>{totalRecords.toLocaleString()}</strong> events
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Per page:</span>
                <select
                  className="input-field"
                  style={{
                    padding: '3px 8px',
                    fontSize: 11.5,
                    margin: 0,
                    width: 70,
                    background: '#0a1628',
                    color: '#fff',
                  }}
                  value={pageSize}
                  onChange={(e) => {
                    const val = e.target.value === 'all' ? 'all' : parseInt(e.target.value)
                    setPageSize(val)
                    setPage(1)
                  }}
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value="all">All</option>
                </select>
              </div>

              {pageSize !== 'all' && totalPages > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    className="btn-secondary"
                    style={{
                      padding: '4px 9px',
                      fontSize: 11,
                      opacity: page === 1 ? 0.4 : 1,
                      cursor: page === 1 ? 'not-allowed' : 'pointer',
                    }}
                    disabled={page === 1}
                    onClick={() => setPage(1)}
                    title="First Page"
                  >
                    ⏮
                  </button>
                  <button
                    className="btn-secondary"
                    style={{
                      padding: '4px 10px',
                      fontSize: 11,
                      opacity: page === 1 ? 0.4 : 1,
                      cursor: page === 1 ? 'not-allowed' : 'pointer',
                    }}
                    disabled={page === 1}
                    onClick={() => setPage((p) => Math.max(p - 1, 1))}
                  >
                    ◀ Prev
                  </button>
                  <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', padding: '0 4px' }}>
                    Page <strong>{page}</strong> of <strong>{totalPages}</strong>
                  </span>
                  <button
                    className="btn-secondary"
                    style={{
                      padding: '4px 10px',
                      fontSize: 11,
                      opacity: page === totalPages ? 0.4 : 1,
                      cursor: page === totalPages ? 'not-allowed' : 'pointer',
                    }}
                    disabled={page === totalPages}
                    onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                  >
                    Next ▶
                  </button>
                  <button
                    className="btn-secondary"
                    style={{
                      padding: '4px 9px',
                      fontSize: 11,
                      opacity: page === totalPages ? 0.4 : 1,
                      cursor: page === totalPages ? 'not-allowed' : 'pointer',
                    }}
                    disabled={page === totalPages}
                    onClick={() => setPage(totalPages)}
                    title="Last Page"
                  >
                    ⏭
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

