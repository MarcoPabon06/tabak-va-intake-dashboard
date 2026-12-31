'use client'

import { useEffect, useState } from 'react'
import { signOut, useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'

export default function ForcedChangePasswordPage() {
  const { data: session, status, update } = useSession()
  const router = useRouter()

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const mustChange = Boolean((session?.user as any)?.mustChangePassword)

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/login')
    } else if (status === 'authenticated' && !mustChange) {
      router.replace('/dashboard')
    }
  }, [status, mustChange, router])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (!currentPassword) {
      setError('Please enter the temporary password you signed in with.')
      return
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.')
      return
    }
    if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setError('New password must include at least one letter and one number.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.')
      return
    }
    if (newPassword === currentPassword) {
      setError('Your new password must be different from your temporary password.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/password/change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const json = await res.json()

      if (!res.ok) {
        setError(json.error || 'Failed to update password.')
        setSubmitting(false)
        return
      }

      // Refresh JWT session so mustChangePassword becomes false
      await update()
      router.replace('/dashboard')
      router.refresh()
    } catch {
      setError('Network error. Please try again.')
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
      <div className="fade-in" style={{ width: '100%', maxWidth: 460 }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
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
          <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>
            <span className="gradient-text">Password Update Required</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 4 }}>
            Signed in as <strong style={{ color: '#fff' }}>{session?.user?.name || 'User'}</strong>
          </p>
        </div>

        <div className="glass-card" style={{ padding: '28px 32px' }}>
          <div
            style={{
              background: 'rgba(245, 158, 11, 0.1)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              borderRadius: 10,
              padding: '12px 14px',
              marginBottom: 20,
              fontSize: 12.5,
              color: '#fbbf24',
              lineHeight: 1.5,
            }}
          >
            🔐 An administrator issued a temporary password for your account. For your privacy and security, please set your own permanent password before accessing the dashboard.
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label className="field-label">Temporary / Current Password</label>
              <input
                type={showPasswords ? 'text' : 'password'}
                className="input-field"
                placeholder="Enter the temporary password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>

            <div>
              <label className="field-label">New Permanent Password</label>
              <input
                type={showPasswords ? 'text' : 'password'}
                className="input-field"
                placeholder="At least 8 characters, letters & numbers"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </div>

            <div>
              <label className="field-label">Confirm New Password</label>
              <input
                type={showPasswords ? 'text' : 'password'}
                className="input-field"
                placeholder="Re-enter your new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-secondary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={showPasswords}
                onChange={(e) => setShowPasswords(e.target.checked)}
              />
              Show passwords
            </label>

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
              {submitting ? 'Updating Password…' : 'Set New Password & Continue →'}
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={() => signOut({ callbackUrl: '/login' })}
              style={{ padding: '9px 16px', fontSize: 12.5 }}
            >
              Sign Out
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
