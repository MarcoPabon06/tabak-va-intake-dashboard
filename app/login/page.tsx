'use client'

import { Suspense, useState } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter, useSearchParams } from 'next/navigation'

function LoginPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const resetSuccess = searchParams.get('reset') === 'success'

  const [mode, setMode] = useState<'login' | 'forgot'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // Forgot password state
  const [forgotIdentifier, setForgotIdentifier] = useState('')
  const [forgotLoading, setForgotLoading] = useState(false)
  const [forgotError, setForgotError] = useState('')
  const [forgotSuccess, setForgotSuccess] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    const res = await signIn('credentials', {
      username,
      password,
      redirect: false,
    })

    setLoading(false)
    if (res?.ok) {
      router.replace('/dashboard')
    } else if (res?.error?.startsWith('LOCKED:')) {
      const mins = res.error.split(':')[1] || '15'
      setError(`Too many failed sign-in attempts. Please wait ${mins} minute${mins === '1' ? '' : 's'} before trying again, or click "Forgot password?" below.`)
    } else {
      setError('Invalid username or password')
    }
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!forgotIdentifier.trim()) {
      setForgotError('Please enter your username or work email.')
      return
    }
    setForgotError('')
    setForgotSuccess('')
    setForgotLoading(true)

    try {
      const res = await fetch('/api/password/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: forgotIdentifier.trim() }),
      })
      const json = await res.json()
      if (!res.ok) {
        setForgotError(json.error || 'Unable to process reset request. Please contact your Team Lead.')
      } else {
        setForgotSuccess(
          json.message ||
            'If an active account matches that username or email, reset instructions have been sent.'
        )
      }
    } catch {
      setForgotError('Network error. Please try again or contact your Team Lead.')
    } finally {
      setForgotLoading(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'radial-gradient(ellipse at 60% 20%, rgba(184, 33, 5, 0.12) 0%, transparent 60%), radial-gradient(ellipse at 20% 80%, rgba(95, 117, 142, 0.08) 0%, transparent 50%), #050b18',
        padding: '24px',
      }}
    >
      {/* Decorative orbs */}
      <div style={{ position: 'fixed', top: '10%', right: '15%', width: 300, height: 300, borderRadius: '50%', background: 'radial-gradient(circle, rgba(184, 33, 5, 0.08) 0%, transparent 70%)', pointerEvents: 'none' }} />
      <div style={{ position: 'fixed', bottom: '15%', left: '10%', width: 200, height: 200, borderRadius: '50%', background: 'radial-gradient(circle, rgba(6,182,212,0.06) 0%, transparent 70%)', pointerEvents: 'none' }} />

      <div className="fade-in" style={{ width: '100%', maxWidth: 420 }}>
        {/* Logo / Header */}
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <img
            src="/logo.png"
            alt="Tabak Law, LLC Logo"
            style={{
              width: 64,
              height: 64,
              margin: '0 auto 16px',
              borderRadius: 18,
              boxShadow: '0 8px 32px rgba(184, 33, 5, 0.4)',
              objectFit: 'cover',
              display: 'block',
            }}
          />
          <h1 style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' }}>
            <span className="gradient-text">Tabak Law, LLC</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 6 }}>
            VA &amp; SSD Intake · Team Dashboard
          </p>
        </div>

        {/* Card */}
        <div className="glass-card" style={{ padding: '32px 36px' }}>
          {mode === 'login' ? (
            <>
              <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>Sign In</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 24 }}>
                Enter your credentials to access the dashboard
              </p>

              {resetSuccess && (
                <div
                  style={{
                    background: 'rgba(16,185,129,0.12)',
                    border: '1px solid rgba(16,185,129,0.35)',
                    borderRadius: 10,
                    padding: '10px 14px',
                    fontSize: 13,
                    color: '#34d399',
                    marginBottom: 18,
                  }}
                >
                  ✅ Your password has been reset. Please sign in with your new password.
                </div>
              )}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div>
                  <label className="field-label">Username</label>
                  <input
                    id="username"
                    type="text"
                    className="input-field"
                    placeholder="Enter your username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <label className="field-label" style={{ marginBottom: 0 }}>Password</label>
                    <button
                      type="button"
                      id="btn-forgot-password"
                      onClick={() => {
                        setMode('forgot')
                        setForgotIdentifier(username)
                        setForgotError('')
                        setForgotSuccess('')
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        fontSize: 12,
                        fontWeight: 600,
                        color: '#60a5fa',
                        cursor: 'pointer',
                      }}
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      className="input-field"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      style={{ paddingRight: 42 }}
                      required
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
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
                        padding: 4,
                      }}
                    >
                      {showPassword ? '🙈' : '👁️'}
                    </button>
                  </div>
                </div>

                {error && (
                  <div style={{
                    background: 'rgba(239,68,68,0.1)',
                    border: '1px solid rgba(239,68,68,0.3)',
                    borderRadius: 10,
                    padding: '10px 14px',
                    fontSize: 13,
                    color: '#f87171',
                  }}>
                    {error}
                  </div>
                )}

                <button
                  id="login-submit"
                  type="submit"
                  className="btn-primary"
                  disabled={loading}
                  style={{ marginTop: 8, padding: '13px 20px', fontSize: 15 }}
                >
                  {loading ? (
                    <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                      <span style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.4)', borderTopColor: 'white', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.8s linear infinite' }} />
                      Signing in…
                    </span>
                  ) : (
                    'Sign In →'
                  )}
                </button>
              </form>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span style={{ fontSize: 18 }}>🔐</span>
                <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Reset Your Password</h2>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 22, lineHeight: 1.5 }}>
                Enter your username or work email address. We&apos;ll email you a single-use reset link (valid for 30 minutes) or alert an administrator if your account has no email on file.
              </p>

              <form onSubmit={handleForgotSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label className="field-label">Username or Work Email</label>
                  <input
                    id="forgot-identifier"
                    type="text"
                    className="input-field"
                    placeholder="e.g. jsmith or jsmith@tabakattorneys.com"
                    value={forgotIdentifier}
                    onChange={(e) => setForgotIdentifier(e.target.value)}
                    autoFocus
                    required
                  />
                </div>

                {forgotError && (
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
                    {forgotError}
                  </div>
                )}

                {forgotSuccess && (
                  <div
                    style={{
                      background: 'rgba(16,185,129,0.12)',
                      border: '1px solid rgba(16,185,129,0.35)',
                      borderRadius: 10,
                      padding: '12px 14px',
                      fontSize: 13,
                      color: '#34d399',
                      lineHeight: 1.5,
                    }}
                  >
                    ✅ {forgotSuccess}
                  </div>
                )}

                <button
                  id="forgot-submit"
                  type="submit"
                  className="btn-primary"
                  disabled={forgotLoading}
                  style={{ padding: '12px 20px', fontSize: 14 }}
                >
                  {forgotLoading ? 'Sending Reset Instructions…' : 'Send Reset Instructions'}
                </button>

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setMode('login')
                    setError('')
                  }}
                  style={{ padding: '10px 16px', fontSize: 13 }}
                >
                  ← Back to Sign In
                </button>
              </form>
            </>
          )}
        </div>

        <p style={{ textAlign: 'center', marginTop: 24, fontSize: 12, color: 'var(--text-muted)' }}>
          Tabak Law, LLC · VA &amp; SSD Intake Teams · {new Date().getFullYear()}
        </p>
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', background: '#050b18' }} />}>
      <LoginPageContent />
    </Suspense>
  )
}
