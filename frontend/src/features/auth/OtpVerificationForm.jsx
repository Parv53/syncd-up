import { useEffect, useState } from 'react'
import { useAuth } from '@/shared/AuthContext.jsx'

export default function OtpVerificationForm({
  email,
  initialNotice = '',
  onVerified,
  onBack,
  backLabel = 'Back',
}) {
  const [otp, setOtp] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(initialNotice)
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [cooldown, setCooldown] = useState(60)
  const { verifyOtp, resendOtp } = useAuth()

  useEffect(() => {
    if (cooldown <= 0) return undefined
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  const handleOtpChange = (e) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6)
    setOtp(digitsOnly)
  }

  const handleVerify = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')

    if (otp.length !== 6) {
      setError('Please enter the 6-digit verification code from your email.')
      return
    }

    setLoading(true)
    try {
      await verifyOtp({ email, token: otp })
      onVerified?.()
    } catch (err) {
      setError(err.message || 'Invalid or expired verification code.')
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (resending || cooldown > 0) return
    setError('')
    setNotice('')
    setResending(true)
    try {
      await resendOtp({ email })
      setNotice('A new 6-digit verification code has been sent to your email.')
      setCooldown(60)
    } catch (err) {
      setError(err.message || 'Could not resend verification code.')
    } finally {
      setResending(false)
    }
  }

  return (
    <form className="auth-card" onSubmit={handleVerify}>
      <h2>Verify your email</h2>
      <p>
        Enter the 6-digit code sent to <strong style={{ color: '#1b292d' }}>{email}</strong>.
      </p>

      {error && <div className="error-banner">{error}</div>}
      {notice && <div className="success-banner">{notice}</div>}

      <label className="field-label">
        6-digit verification code
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          className="field-input otp-input"
          required
          maxLength={6}
          placeholder="000000"
          value={otp}
          onChange={handleOtpChange}
        />
      </label>

      <div style={{ display: 'grid', gap: 10, marginTop: 22 }}>
        <button type="submit" className="primary-button" disabled={loading || otp.length !== 6}>
          {loading ? 'Verifying...' : 'Verify & continue'}
        </button>

        <button
          type="button"
          className="secondary-button"
          onClick={handleResend}
          disabled={resending || cooldown > 0}
        >
          {resending
            ? 'Sending code...'
            : cooldown > 0
              ? `Resend code in ${cooldown}s`
              : 'Resend 6-digit code'}
        </button>
      </div>

      {onBack && (
        <p style={{ marginTop: 20, marginBottom: 0, textAlign: 'center', fontSize: 12, color: '#7c8987' }}>
          <button type="button" className="link-button" onClick={onBack}>
            {backLabel}
          </button>
        </p>
      )}
    </form>
  )
}
