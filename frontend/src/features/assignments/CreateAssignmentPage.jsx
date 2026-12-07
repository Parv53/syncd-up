import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/shared/api.js'
import { getTodayLocalISO } from '@/shared/dateUtils.js'
import AppShell from '@/shared/AppShell.jsx'

export default function CreateAssignmentPage() {
  const [subjects, setSubjects] = useState([])
  const [subjectId, setSubjectId] = useState('')
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [dateError, setDateError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const navigate = useNavigate()
  const todayStr = getTodayLocalISO()

  useEffect(() => {
    api('/assignments/subjects')
      .then((d) => {
        const list = d.subjects || []
        setSubjects(list)
        if (list[0]) setSubjectId(list[0].id)
      })
      .catch(console.error)
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!title.trim() || submitting) return
    if (dueDate && dueDate < todayStr) {
      setDateError('Due date cannot be in the past.')
      return
    }
    setDateError('')
    setSubmitting(true)
    try {
      const { assignment } = await api('/assignments', {
        method: 'POST',
        body: { subject_id: subjectId, title: title.trim(), due_date: dueDate || null, status: 'In progress' },
      })
      sessionStorage.setItem(`newly_created_room_${assignment.id}`, '1')
      navigate(`/assignments/${assignment.id}`, { state: { newlyCreated: true } })
    } catch (err) {
      console.error(err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AppShell activeNavOverride="assignments">
      <section className="profile-view">
        <button className="back-button" onClick={() => navigate('/assignments')}>
          <span>←</span> All folders
        </button>
        <div className="eyebrow">New group room</div>
        <h1>Create team room</h1>
        <p>Set up a workspace with chatrooms, tasks, team members, and submission checklists.</p>

        <form className="profile-form-card" onSubmit={handleSubmit}>
          <label className="field-label">
            Folder
            <select className="field-select" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <label className="field-label" style={{ marginTop: 14 }}>
            Team room title
            <input
              className="field-input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Database normalization report"
            />
          </label>

          <label className="field-label" style={{ marginTop: 14 }}>
            Due date <span>(optional)</span>
            <input
              type="date"
              min={todayStr}
              value={newDueDate}
              onChange={(e) => {
                setNewDueDate(e.target.value)
                setAssignmentError('')
              }}
            />
          </label>
          {dateError && <div className="error-banner" style={{ marginTop: 10, marginBottom: 0 }}>{dateError}</div>}

          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={() => navigate('/assignments')}>
              Cancel
            </button>
            <button type="submit" className="primary-button" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create team room'}
            </button>
          </div>
        </form>
      </section>
    </AppShell>
  )
}
