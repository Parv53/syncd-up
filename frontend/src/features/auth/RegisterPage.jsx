import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/shared/AuthContext.jsx'
import AuthShell from './AuthShell.jsx'
import OtpVerificationForm from './OtpVerificationForm.jsx'

export default function RegisterPage() {
  const [fullName, setFullName] = useState('')
  const [matricNumber, setMatricNumber] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [verificationEmail, setVerificationEmail] = useState('')
  const { register } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }

    setLoading(true)
    try {
      const result = await register({
        full_name: fullName,
        matric_number: matricNumber,
        email,
        password,
      })

      if (result?.needsVerification) {
        setVerificationEmail(result.email)
      } else {
        navigate('/assignments', { replace: true })
      }
    } catch (err) {
      setError(err.message || 'Unable to create account.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Collaborate with clarity across every course."
      subtitle="Create your student profile to join team rooms, manage team tasks, and submit requirements on time."
    >
      {verificationEmail ? (
        <OtpVerificationForm
          email={verificationEmail}
          initialNotice="Account created! Check your email for the 6-digit verification code."
          onVerified={() => navigate('/assignments', { replace: true })}
          onBack={() => setVerificationEmail('')}
          backLabel="Edit registration details"
        />
      ) : (
        <form className="auth-card" onSubmit={handleSubmit}>
          <h2>Create account</h2>
          <p>Get started with your SYNCD-UP student workspace.</p>

          {error && <div className="error-banner">{error}</div>}

          <label className="field-label">
            Full name
            <input
              type="text"
              className="field-input"
              required
              autoComplete="name"
              placeholder="e.g. Aisyah Rahman"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </label>

          <label className="field-label" style={{ marginTop: 12 }}>
            Matric number
            <input
              type="text"
              className="field-input"
              required
              placeholder="e.g. A22EC0001"
              value={matricNumber}
              onChange={(e) => setMatricNumber(e.target.value)}
            />
          </label>

          <label className="field-label" style={{ marginTop: 12 }}>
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

          <div style={{ marginTop: 12 }}>
            <label className="field-label" htmlFor="register-password">
              Password <span>(minimum 8 characters)</span>
            </label>
            <div className="password-field-wrap">
              <input
                id="register-password"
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

          <button
            type="submit"
            className="primary-button"
            style={{ width: '100%', marginTop: 22 }}
            disabled={loading}
          >
            {loading ? 'Creating account...' : 'Create account'}
          </button>

          <p style={{ marginTop: 20, marginBottom: 0, textAlign: 'center', fontSize: 12, color: '#7c8987' }}>
            Already have an account?{' '}
            <Link to="/login" style={{ color: '#263d40', fontWeight: 700 }}>
              Sign in
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  )
}
