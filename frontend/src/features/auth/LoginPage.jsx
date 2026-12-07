import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/shared/AuthContext.jsx'
import AuthShell from './AuthShell.jsx'
import OtpVerificationForm from './OtpVerificationForm.jsx'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState('')
  const { login, resendOtp } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = location.state?.from?.pathname
    ? `${location.state.from.pathname}${location.state.from.search || ''}`
    : '/assignments'

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login({ email, password })
      navigate(redirectTo, { replace: true })
    } catch (err) {
      if (err.code === 'EMAIL_NOT_CONFIRMED') {
        const targetEmail = err.email || email.trim().toLowerCase()
        await resendOtp({ email: targetEmail }).catch(() => { })
        setPendingVerifyEmail(targetEmail)
      } else {
        setError(err.message || 'Invalid email or password')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Where every team stays in sync."
      subtitle="Organize your work into folders, collaborate in team rooms, track tasks and submissions, and stay ahead of every deadline."
    >
      {pendingVerifyEmail ? (
        <OtpVerificationForm
          email={pendingVerifyEmail}
          initialNotice="Your account is not verified yet. We sent a fresh 6-digit code to your email."
          onVerified={() => navigate(redirectTo, { replace: true })}
          onBack={() => setPendingVerifyEmail('')}
          backLabel="Back to sign in"
        />
      ) : (
        <form className="auth-card" onSubmit={handleSubmit}>
          <h2>Welcome back</h2>
          <p>Sign in with your registered email and password to access SYNCD-UP.</p>

          {error && <div className="error-banner">{error}</div>}

          <label className="field-label">
            Email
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

          <div style={{ marginTop: 14 }}>
            <div className="auth-inline-row">
              <label className="field-label" htmlFor="login-password">
                Password
              </label>
              <Link to="/forgot-password" className="auth-inline-link">
                Forgot password?
              </Link>
            </div>
            <div className="password-field-wrap">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="field-input"
                required
                autoComplete="current-password"
                placeholder="Enter your password"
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

          <button
            type="submit"
            className="primary-button"
            style={{ width: '100%', marginTop: 22 }}
            disabled={loading}
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>

          <p style={{ marginTop: 20, marginBottom: 0, textAlign: 'center', fontSize: 12, color: '#7c8987' }}>
            New to SYNCD-UP?{' '}
            <Link to="/register" style={{ color: '#263d40', fontWeight: 700 }}>
              Create an account
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  )
}
