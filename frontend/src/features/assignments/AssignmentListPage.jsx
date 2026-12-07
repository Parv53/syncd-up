import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '@/shared/api.js'
import { getTodayLocalISO } from '@/shared/dateUtils.js'
import AppShell from '@/shared/AppShell.jsx'
import { ArrowIcon, CloseIcon, AdminIcon, FolderIcon } from '@/shared/Icons.jsx'

export default function AssignmentListPage() {
  const [currentTime, setCurrentTime] = useState(() => new Date())
  const [subjects, setSubjects] = useState([])
  const [assignments, setAssignments] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  const selectedSubjectId = searchParams.get('subjectId')
  const selectedSubject = subjects.find((s) => s.id === selectedSubjectId) || null

  // Add Subject modal
  const [isSubjectModalOpen, setIsSubjectModalOpen] = useState(false)
  const [newSubject, setNewSubject] = useState('')
  const [submittingSubject, setSubmittingSubject] = useState(false)

  // Leave subject modal
  const [isLeaveOpen, setIsLeaveOpen] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [leaveError, setLeaveError] = useState('')

  // Add Assignment modal
  const [isAssignmentModalOpen, setIsAssignmentModalOpen] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newDueDate, setNewDueDate] = useState('')
  const [assignmentError, setAssignmentError] = useState('')
  const [submittingAssignment, setSubmittingAssignment] = useState(false)
  const todayStr = getTodayLocalISO()

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const loadSubjects = async () => {
    try {
      const data = await api('/assignments/subjects')
      setSubjects(data.subjects || [])
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const loadAssignments = async (subjectId) => {
    if (!subjectId) {
      setAssignments([])
      return
    }
    try {
      const data = await api(`/assignments?subjectId=${encodeURIComponent(subjectId)}`)
      setAssignments(data.assignments || [])
    } catch (err) {
      console.error(err)
    }
  }

  useEffect(() => {
    loadSubjects()
  }, [])

  useEffect(() => {
    loadAssignments(selectedSubjectId)
  }, [selectedSubjectId])

  const openSubject = (subject) => {
    setSearchParams({ subjectId: subject.id })
  }

  const closeSubject = () => {
    setSearchParams({})
  }

  const closeLeaveModal = () => {
    setIsLeaveOpen(false)
    setLeaveError('')
  }

  const leaveSubject = async () => {
    if (!selectedSubject || leaving) return
    setLeaving(true)
    setLeaveError('')
    try {
      await api(`/assignments/subjects/${selectedSubject.id}/leave`, { method: 'POST' })
      setSubjects((current) => current.filter((s) => s.id !== selectedSubject.id))
      setAssignments([])
      setIsLeaveOpen(false)
      setSearchParams({})
    } catch (err) {
      setLeaveError(err.message || 'Could not leave this folder.')
    } finally {
      setLeaving(false)
    }
  }

  const addSubject = async (event) => {
    event.preventDefault()
    if (!newSubject.trim() || submittingSubject) return
    setSubmittingSubject(true)
    try {
      const { subject } = await api('/assignments/subjects', {
        method: 'POST',
        body: { name: newSubject.trim() },
      })
      setSubjects((current) => [...current, subject])
      setNewSubject('')
      setIsSubjectModalOpen(false)
    } catch (err) {
      console.error(err)
    } finally {
      setSubmittingSubject(false)
    }
  }

  const addAssignment = async (event) => {
    event.preventDefault()
    if (!newTitle.trim() || !selectedSubject || submittingAssignment) return
    if (newDueDate && newDueDate < todayStr) {
      setAssignmentError('Due date cannot be in the past.')
      return
    }
    setAssignmentError('')
    setSubmittingAssignment(true)
    try {
      const { assignment } = await api('/assignments', {
        method: 'POST',
        body: {
          subject_id: selectedSubject.id,
          title: newTitle.trim(),
          due_date: newDueDate || null,
          status: 'In progress',
        },
      })
      setAssignments((current) => [...current, assignment])
      setSubjects((current) =>
        current.map((s) =>
          s.id === selectedSubject.id
            ? { ...s, assignments_count: (s.assignments_count ?? 0) + 1, dueSoon: (s.dueSoon ?? 0) + 1 }
            : s,
        ),
      )
      setNewTitle('')
      setNewDueDate('')
      setIsAssignmentModalOpen(false)
      sessionStorage.setItem(`newly_created_room_${assignment.id}`, '1')
      navigate(`/assignments/${assignment.id}`, { state: { newlyCreated: true } })
    } catch (err) {
      console.error(err)
    } finally {
      setSubmittingAssignment(false)
    }
  }

  return (
    <AppShell activeNavOverride="assignments">
      {selectedSubject ? (
        <section className="subject-detail">
          <button className="back-button" onClick={closeSubject}>
            <span>←</span> All folders
          </button>
          <div className="detail-header">
            <div>
              <h1>{selectedSubject.name}</h1>
            </div>
            <div className="summary">
              <strong>{assignments.length}</strong>
              <span>{assignments.length === 1 ? 'team room' : 'team rooms'}</span>
              <button
                type="button"
                className="secondary-button"
                style={{ marginTop: 12 }}
                onClick={() => setIsLeaveOpen(true)}
              >
                Delete Folder
              </button>
            </div>
          </div>

          {assignments.length === 0 ? (
            <div className="empty-state">
              No team rooms in {selectedSubject.name} yet. Click <strong>+ New team room</strong> to start one.
            </div>
          ) : (
            <div className="assignment-list">
              {assignments.map((assignment, index) => {
                const memberList = assignment.members || []
                const memberCount = assignment.members_count || memberList.length || 1
                const roleLabel = assignment.role || 'Member'
                const isSubmitted =
                  assignment.status === 'Completed' || assignment.status === 'Submitted'
                const statusLabel = isSubmitted ? 'Submitted' : 'In Progress'
                const statusClass = isSubmitted ? 'completed' : 'in-progress'

                return (
                  <button
                    className="assignment-row"
                    key={assignment.id}
                    onClick={() => navigate(`/assignments/${assignment.id}`)}
                  >
                    <div className={`check-state ${isSubmitted ? 'done' : ''}`}>
                      {isSubmitted ? '✓' : index + 1}
                    </div>
                    <div className="assignment-info">
                      <div className="assignment-title">
                        <h3>{assignment.title}</h3>
                        {roleLabel === 'Leader' && (
                          <span
                            className="role-badge leader admin-badge"
                            title="You have admin privileges in this team room"
                          >
                            <AdminIcon />
                          </span>
                        )}
                      </div>
                      <p>
                        {assignment.due}
                        {assignment.tasks_total > 0
                          ? ` · ${assignment.tasks_done}/${assignment.tasks_total} tasks`
                          : ''}
                      </p>
                    </div>
                    <div className="member-stack" aria-label={`${memberCount} group members`}>
                      {memberList.slice(0, 3).map((member, item) => (
                        <span key={member.id || item} title={member.name}>
                          {member.initials?.[0] || member.name?.[0] || 'M'}
                        </span>
                      ))}
                      {memberCount > 3 && <span>+{memberCount - 3}</span>}
                    </div>
                    <span className={`status ${statusClass}`}>{statusLabel}</span>
                    <span className="row-arrow">
                      <ArrowIcon />
                    </span>
                  </button>
                )
              })}
            </div>
          )}

          <button
            className="fab assignment-fab"
            onClick={() => setIsAssignmentModalOpen(true)}
            aria-label="Add a new team room"
          >
            <span>+</span>
            <span className="fab-label">New team room</span>
          </button>
        </section>
      ) : (
        <section className="dashboard">
          <header className="page-header">
            <div>
              <div className="eyebrow">
                {currentTime.toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
                {' · '}
                {currentTime.toLocaleTimeString(undefined, {
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </div>
              <h1>Your folders</h1>
            </div>
          </header>

          <div className="section-heading">
            <h2>All folders</h2>
            <span>{subjects.length} {subjects.length === 1 ? 'folder' : 'folders'}</span>
          </div>

          {loading ? (
            <div className="empty-state">Loading folders...</div>
          ) : (
            <div className="subject-grid">
              {subjects.map((subject, index) => (
                <button
                  className="subject-card"
                  key={subject.id}
                  onClick={() => openSubject(subject)}
                  style={{ '--delay': `${index * 55}ms` }}
                >
                  <div className="card-top">
                    <span className={`folder-icon ${subject.color || ''}`}>
                      <FolderIcon />
                    </span>
                  </div>
                  <div className="card-copy">
                    <h3>{subject.name}</h3>
                    <div className="card-meta">
                      <span>{subject.assignments_count ?? 0} team rooms</span>
                      {subject.dueSoon > 0 && <span className="due-pill">{subject.dueSoon} active</span>}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          <button className="fab" onClick={() => setIsSubjectModalOpen(true)} aria-label="Add a folder">
            <span>+</span>
            <span className="fab-label">Add folder</span>
          </button>
        </section>
      )}

      {isLeaveOpen && (
        <div className="modal-backdrop" onMouseDown={() => !leaving && closeLeaveModal()}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="leave-subject-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <span className="modal-icon">
              <CloseIcon />
            </span>
            <h2 id="leave-subject-title">{leaveError ? "You can't leave yet" : 'Delete this folder?'}</h2>
            {leaveError ? (
              <p>{leaveError}</p>
            ) : (
              <p>
                You will be removed from every team room in <strong>{selectedSubject?.name}</strong> and the folder will disappear from your list. Rooms where you are the only active member will be deleted, rooms where you are the sole admin with teammates will pass admin privileges to the earliest-joined member, and tasks assigned to you will become Unassigned.
              </p>
            )}
            <div className="modal-actions">
              <button type="button" className="secondary-button" disabled={leaving} onClick={closeLeaveModal}>
                {leaveError ? 'OK' : 'Cancel'}
              </button>
              {!leaveError && (
                <button type="button" className="danger-button" disabled={leaving} onClick={leaveSubject}>
                  {leaving ? 'Deleting...' : 'Delete Folder'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {isSubjectModalOpen && (
        <div className="modal-backdrop" onMouseDown={() => setIsSubjectModalOpen(false)}>
          <form className="modal" onSubmit={addSubject} onMouseDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="close-button"
              onClick={() => setIsSubjectModalOpen(false)}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon">
              <FolderIcon />
            </span>
            <h2>Add a new folder</h2>
            <p>Create a folder to keep all related team rooms together.</p>
            <label>
              Folder name
              <input
                autoFocus
                required
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="e.g. Web Programming"
              />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setIsSubjectModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="primary-button" disabled={submittingSubject}>
                {submittingSubject ? 'Creating...' : 'Create folder'}
              </button>
            </div>
          </form>
        </div>
      )}

      {isAssignmentModalOpen && selectedSubject && (
        <div className="modal-backdrop" onMouseDown={() => setIsAssignmentModalOpen(false)}>
          <form className="modal" onSubmit={addAssignment} onMouseDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="close-button"
              onClick={() => setIsAssignmentModalOpen(false)}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon teal">
              <FolderIcon />
            </span>
            <h2>New team room</h2>
            <p>Create a collaborative team room inside {selectedSubject.name}.</p>
            <label>
              Team room title
              <input
                autoFocus
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Distributed Transaction Report"
              />
            </label>
            <label>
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
            {assignmentError && (
              <div className="error-banner" style={{ marginTop: 10, marginBottom: 0 }}>
                {assignmentError}
              </div>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setIsAssignmentModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="primary-button" disabled={submittingAssignment}>
                {submittingAssignment ? 'Creating...' : 'Create team room'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  )
}