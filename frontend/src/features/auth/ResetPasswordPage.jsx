import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/shared/AuthContext.jsx'
import { supabase } from '@/shared/supabase.js'
import AuthShell from './AuthShell.jsx'

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [checkingSession, setCheckingSession] = useState(true)
  const [hasRecoverySession, setHasRecoverySession] = useState(false)
  const [loading, setLoading] = useState(false)
  const { updatePassword } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const queryParams = new URLSearchParams(window.location.search)
    const linkError = hashParams.get('error_description') || queryParams.get('error_description')

    if (linkError) {
      setError(linkError.replace(/\+/g, ' '))
      setCheckingSession(false)
      return undefined
    }

    if (!supabase) {
      setError('Authentication service is not configured.')
      setCheckingSession(false)
      return undefined
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setHasRecoverySession(true)
      }
      setCheckingSession(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) {
        setHasRecoverySession(true)
        setCheckingSession(false)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)
    try {
      await updatePassword({ password })
      setSuccess(true)
    } catch (err) {
      setError(err.message || 'Unable to reset password. Request a new link and try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Set your new password."
      subtitle="Choose a strong password of at least 8 characters to secure your SYNCD-UP account."
    >
      <div className="auth-card">
        <h2>Reset password</h2>
        <p>Create a new password for your SYNCD-UP account.</p>

        {error && <div className="error-banner">{error}</div>}

        {success ? (
          <>
            <div className="success-banner">
              Your password has been updated. You can now sign in with your new password.
            </div>
            <button
              type="button"
              className="primary-button"
              style={{ width: '100%' }}
              onClick={() => navigate('/login', { replace: true })}
            >
              Go to sign in
            </button>
          </>
        ) : checkingSession ? (
          <div className="empty-state" style={{ padding: '24px 16px' }}>
            Validating your reset link...
          </div>
        ) : !hasRecoverySession ? (
          <>
            <div className="error-banner">
              This password reset link is invalid or has expired.
            </div>
            <Link to="/forgot-password" className="primary-button" style={{ display: 'block', textAlign: 'center' }}>
              Request a new reset link
            </Link>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <div>
              <label className="field-label" htmlFor="reset-password">
                New password <span>(minimum 8 characters)</span>
              </label>
              <div className="password-field-wrap">
                <input
                  id="reset-password"
                  type={showPassword ? 'text' : 'password'}
                  className="field-input"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <label className="field-label" style={{ marginTop: 14 }}>
              Confirm new password
              <input
                type={showPassword ? 'text' : 'password'}
                className="field-input"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Re-enter your new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </label>

            <button
              type="submit"
              className="primary-button"
              style={{ width: '100%', marginTop: 22 }}
              disabled={loading}
            >
              {loading ? 'Updating password...' : 'Update password'}
            </button>
          </form>
        )}

        <p style={{ marginTop: 20, marginBottom: 0, textAlign: 'center', fontSize: 12, color: '#7c8987' }}>
          <Link to="/login" style={{ color: '#263d40', fontWeight: 700 }}>
            Back to sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  )
}
