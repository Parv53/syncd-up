import { useEffect, useState } from 'react'
import { useAuth } from '@/shared/AuthContext.jsx'
import AppShell from '@/shared/AppShell.jsx'

export default function ProfilePage() {
  const { profile, updateProfile } = useAuth()
  const [fullName, setFullName] = useState(profile?.full_name || '')
  const [matricNumber, setMatricNumber] = useState(profile?.matric_number || '')
  const [major, setMajor] = useState(profile?.major || '')
  const [roleLabel, setRoleLabel] = useState(profile?.role_label || 'Student')
  const [saving, setSaving] = useState(false)
  const [savedNotice, setSavedNotice] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '')
      setMatricNumber(profile.matric_number || '')
      setMajor(profile.major || '')
      setRoleLabel(profile.role_label || 'Student')
    }
  }, [profile])

  const handleSave = async (e) => {
    e.preventDefault()
    if (!fullName.trim() || !matricNumber.trim() || saving) return
    setSaving(true)
    setSavedNotice(false)
    setError('')
    try {
      await updateProfile({
        full_name: fullName.trim(),
        matric_number: matricNumber.trim().toUpperCase(),
        major: major.trim(),
        role_label: roleLabel.trim() || 'Student',
      })
      setSavedNotice(true)
    } catch (err) {
      setError(err.message || 'Could not save profile changes.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppShell activeNavOverride="profile">
      <section className="profile-view">
        <div className="eyebrow">Your account</div>
        <h1>Profile</h1>
        <p>Manage your personal details and group preferences.</p>

        <div className="profile-card">
          <div className="profile-avatar">{profile?.avatar_initials || 'ST'}</div>
          <div>
            <h2>{profile?.full_name || 'Student'}</h2>
            <p>
              {profile?.email || ''}
              {profile?.matric_number ? ` · ${profile.matric_number}` : ''}
            </p>
            <span className="profile-tag">
              {profile?.major || profile?.role_label || 'Student'}
            </span>
          </div>
        </div>

        <form className="profile-form-card" onSubmit={handleSave}>
          <h3>Account details</h3>
          <p style={{ fontSize: 12, color: '#7c8987' }}>
            Changes appear across your team rooms, team badges, and sidebar.
          </p>

          {error && <div className="error-banner" style={{ marginTop: 12 }}>{error}</div>}

          <div className="form-grid">
            <label className="field-label">
              Full name
              <input
                className="field-input"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </label>
            <label className="field-label">
              Matric number
              <input
                className="field-input"
                required
                value={matricNumber}
                onChange={(e) => setMatricNumber(e.target.value)}
              />
            </label>
          </div>

          <div className="form-grid" style={{ marginTop: 14 }}>
            <label className="field-label">
              Department / Course of study
              <input
                className="field-input"
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                placeholder="e.g. Computer Science"
              />
            </label>
            <label className="field-label">
              Role label
              <input
                className="field-input"
                value={roleLabel}
                onChange={(e) => setRoleLabel(e.target.value)}
                placeholder="Student"
              />
            </label>
          </div>

          <div className="modal-actions" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: '#487c72', fontWeight: 600 }}>
              {savedNotice ? 'Profile saved!' : ''}
            </span>
            <button type="submit" className="primary-button" disabled={saving}>
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      </section>
    </AppShell>
  )
}
