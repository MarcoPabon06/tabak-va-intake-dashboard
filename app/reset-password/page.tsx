'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'

function ResetPasswordContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token') || ''

  const [checking, setChecking] = useState(true)
  const [valid, setValid] = useState(false)
  const [accountInfo, setAccountInfo] = useState<{ username: string; displayName: string } | null>(null)
  const [tokenError, setTokenError] = useState('')

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    let active = true
    async function verify() {
      if (!token) {
        setTokenError('No password reset token was provided in this link.')
        setValid(false)
        setChecking(false)
        return
      }
      try {
        const res = await fetch(`/api/password/reset?token=${encodeURIComponent(token)}`)
        const json = await res.json()
        if (!active) return
        if (res.ok && json.valid) {
          setValid(true)
          setAccountInfo({ username: json.username, displayName: json.displayName })
        } else {
          setValid(false)
          setTokenError(json.error || 'This password reset link is invalid or has expired.')
        }
      } catch {
        if (!active) return
        setValid(false)
        setTokenError('Unable to verify reset link. Please try again.')
      } finally {
        if (active) setChecking(false)
      }
    }
    verify()
    return () => {
      active = false
    }
  }, [token])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setError('Password must include at least one letter and one number.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword }),
      })
      const json = await res.json()
      if (!res.ok) {
        setError(json.error || 'Failed to reset password.')
      } else {
        setSuccess(true)
        setTimeout(() => {
          router.replace('/login?reset=success')
        }, 1800)
      }
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background:
          'radial-gradient(ellipse at 60% 20%, rgba(184, 33, 5, 0.12) 0%, transparent 60%), radial-gradient(ellipse at 20% 80%, rgba(95, 117, 142, 0.08) 0%, transparent 50%), #050b18',
        padding: '24px',
      }}
    >
      <div className="fade-in" style={{ width: '100%', maxWidth: 440 }}>
        <div style={{ textAlign: 'center', marginBottom: 30 }}>
          <img
            src="/logo.png"
            alt="Tabak Law, LLC Logo"
            style={{
              width: 58,
              height: 58,
              margin: '0 auto 14px',
              borderRadius: 16,
              boxShadow: '0 8px 32px rgba(184, 33, 5, 0.4)',
              objectFit: 'cover',
              display: 'block',
            }}
          />
          <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em' }}>
            <span className="gradient-text">Tabak Law, LLC</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 4 }}>
            VA &amp; SSD Intake · Secure Password Reset
          </p>
        </div>

        <div className="glass-card" style={{ padding: '30px 32px' }}>
          {checking ? (
            <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-secondary)', fontSize: 14 }}>
              Verifying reset link…
            </div>
          ) : !valid ? (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 36, marginBottom: 12 }}>⚠️</div>
              <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Link Invalid or Expired</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.5, marginBottom: 22 }}>
                {tokenError}
              </p>
              <Link href="/login" className="btn-primary" style={{ display: 'inline-block', padding: '11px 22px', fontSize: 14 }}>
                ← Return to Sign In
              </Link>
            </div>
          ) : success ? (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 38, marginBottom: 12 }}>✅</div>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: '#34d399', marginBottom: 8 }}>
                Password Reset Complete
              </h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 20 }}>
                Redirecting you to the Sign In page…
              </p>
              <Link href="/login?reset=success" className="btn-primary" style={{ display: 'inline-block', padding: '10px 20px', fontSize: 14 }}>
                Go to Sign In →
              </Link>
            </div>
          ) : (
            <>
              <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>Create a New Password</h2>
              {accountInfo && (
                <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 22 }}>
                  Resetting password for <strong style={{ color: '#fff' }}>{accountInfo.displayName}</strong>{' '}
                  <span style={{ fontFamily: 'monospace', fontSize: 12, color: 'var(--text-muted)' }}>
                    ({accountInfo.username})
                  </span>
                </p>
              )}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label className="field-label">New Password</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showPwd ? 'text' : 'password'}
                      className="input-field"
                      placeholder="At least 8 chars, letters & numbers"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                      style={{ paddingRight: 42 }}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((p) => !p)}
                      style={{
                        position: 'absolute',
                        right: 10,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        fontSize: 14,
                      }}
                    >
                      {showPwd ? '🙈' : '👁️'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="field-label">Confirm New Password</label>
                  <input
                    type={showPwd ? 'text' : 'password'}
                    className="input-field"
                    placeholder="Re-enter your new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                </div>

                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  Requirements: minimum 8 characters, including at least one letter and one number.
                </div>

                {error && (
                  <div
                    style={{
                      background: 'rgba(239,68,68,0.1)',
                      border: '1px solid rgba(239,68,68,0.3)',
                      borderRadius: 10,
                      padding: '10px 14px',
                      fontSize: 13,
                      color: '#f87171',
                    }}
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  className="btn-primary"
                  disabled={submitting}
                  style={{ padding: '12px 20px', fontSize: 14, marginTop: 4 }}
                >
                  {submitting ? 'Updating Password…' : 'Save New Password'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', background: '#050b18' }} />}>
      <ResetPasswordContent />
    </Suspense>
  )
}
