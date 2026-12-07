import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '@/shared/api.js'
import AppShell from '@/shared/AppShell.jsx'

export default function JoinAssignmentPage() {
  const { assignmentId } = useParams()
  const navigate = useNavigate()
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api(`/assignments/${assignmentId}/join`, { method: 'POST' })
      .then(() => {
        if (active) navigate(`/assignments/${assignmentId}`, { replace: true })
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to join this team room.')
      })
    return () => {
      active = false
    }
  }, [assignmentId, navigate])

  return (
    <AppShell activeNavOverride="assignments">
      <section className="room-view">
        {error ? (
          <div className="panel-card">
            <div className="error-banner">{error}</div>
            <button type="button" className="primary-button" onClick={() => navigate('/assignments')}>
              Back to folders
            </button>
          </div>
        ) : (
          <div className="empty-state">Joining team room...</div>
        )}
      </section>
    </AppShell>
  )
}
