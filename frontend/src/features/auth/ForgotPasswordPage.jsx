import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/shared/AuthContext.jsx'
import AuthShell from './AuthShell.jsx'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const { requestPasswordReset } = useAuth()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await requestPasswordReset({ email })
      setSent(true)
    } catch (err) {
      setError(err.message || 'Could not send reset link. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Reset your password safely."
      subtitle="Enter your registered email address and we will send you a secure link to set a new password."
    >
      <form className="auth-card" onSubmit={handleSubmit}>
        <h2>Forgot password</h2>
        <p>
          {sent
            ? 'Check your inbox for the password reset link.'
            : 'We will email a password reset link to your registered account.'}
        </p>

        {error && <div className="error-banner">{error}</div>}
        {sent && (
          <div className="success-banner">
            Reset link sent to <strong>{email.trim().toLowerCase()}</strong>. Open the link in your email to choose a new password.
          </div>
        )}

        {!sent ? (
          <>
            <label className="field-label">
              Registered email
              <input
                type="email"
                className="field-input"
                required
                autoComplete="email"
                placeholder="student@university.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>

            <button
              type="submit"
              className="primary-button"
              style={{ width: '100%', marginTop: 22 }}
              disabled={loading}
            >
              {loading ? 'Sending link...' : 'Send reset link'}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="secondary-button"
            style={{ width: '100%' }}
            onClick={() => setSent(false)}
          >
            Send to another email
          </button>
        )}

        <p style={{ marginTop: 20, marginBottom: 0, textAlign: 'center', fontSize: 12, color: '#7c8987' }}>
          Remember your password?{' '}
          <Link to="/login" style={{ color: '#263d40', fontWeight: 700 }}>
            Back to sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  )
}
