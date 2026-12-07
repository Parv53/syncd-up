import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '@/shared/api.js'
import { getTodayLocalISO } from '@/shared/dateUtils.js'
import { playNotificationSound } from '@/shared/notifySound.js'
import { useAuth } from '@/shared/AuthContext.jsx'
import AppShell from '@/shared/AppShell.jsx'
import {
  CalendarIcon,
  ChevronDownIcon,
  ClockIcon,
  CloseIcon,
  EditIcon,
  AdminIcon,
  SlidersIcon,
  TrashIcon,
  UsersIcon,
} from '@/shared/Icons.jsx'
import TaskBoard from '@/features/tasks/TaskBoard.jsx'
import SubmissionChecklist from '@/features/submissions/SubmissionChecklist.jsx'
import ChatroomPanel from '@/features/submodules/ChatroomPanel.jsx'
import GroupMembersPanel from '@/features/assignments/GroupMembersPanel.jsx'

function getCountdownInfo(dueDate, isSubmitted, now) {
  if (!dueDate) {
    return {
      dueText: 'No due date',
      countdownText: isSubmitted ? 'Submitted' : 'No deadline set',
      tone: isSubmitted ? 'done' : 'neutral',
    }
  }

  const parsedDate = new Date(`${dueDate}T00:00:00`)
  const target = new Date(`${dueDate}T23:59:59`)
  if (Number.isNaN(target.getTime())) {
    return { dueText: dueDate, countdownText: '', tone: 'neutral' }
  }

  const dueText = `Due ${parsedDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`

  if (isSubmitted) {
    return { dueText, countdownText: 'Submitted', tone: 'done' }
  }

  const diffMs = target.getTime() - now.getTime()
  if (diffMs <= 0) {
    const overdueMs = Math.abs(diffMs)
    const days = Math.floor(overdueMs / 86400000)
    const hours = Math.floor((overdueMs % 86400000) / 3600000)
    const mins = Math.floor((overdueMs % 3600000) / 60000)
    const countdownText =
      days > 0
        ? `Overdue by ${days}d ${hours}h`
        : hours > 0
          ? `Overdue by ${hours}h ${mins}m`
          : `Overdue by ${Math.max(1, mins)}m`
    return { dueText, countdownText, tone: 'overdue' }
  }

  const days = Math.floor(diffMs / 86400000)
  const hours = Math.floor((diffMs % 86400000) / 3600000)
  const mins = Math.floor((diffMs % 3600000) / 60000)
  const secs = Math.floor((diffMs % 60000) / 1000)

  const countdownText =
    days > 0
      ? `${days}d ${hours}h ${mins}m left`
      : `${hours}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s left`

  return {
    dueText,
    countdownText,
    tone: days <= 2 ? 'soon' : 'ontrack',
  }
}

const VALID_TABS = new Set(['chatrooms', 'tasks', 'members', 'submission'])

// Keeps the current chatroom if the user can still enter it, otherwise falls back to the first allowed one (Main Chatroom).
function pickAccessibleChatroomId(subs, currentId) {
  const current = subs.find((s) => s.id === currentId)
  if (current && current.can_access !== false) return currentId
  return subs.find((s) => s.can_access !== false)?.id || null
}

export default function AssignmentRoomPage() {
  const { assignmentId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { profile } = useAuth()

  const [assignment, setAssignment] = useState(null)
  const [submodules, setSubmodules] = useState([])
  const [tasks, setTasks] = useState([])
  const [requirements, setRequirements] = useState([])
  const [tags, setTags] = useState([])
  const [loading, setLoading] = useState(true)

  const initialTabParam = searchParams.get('tab')
  const [activeTab, setActiveTab] = useState(
    VALID_TABS.has(initialTabParam) ? initialTabParam : 'chatrooms',
  )
  const [activeChatroomId, setActiveChatroomId] = useState(null)
  const [accessPopup, setAccessPopup] = useState('')
  const [isLeaveOpen, setIsLeaveOpen] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [leaveError, setLeaveError] = useState('')
  const activeChatroomIdRef = useRef(null)
  const [chatMenuOpen, setChatMenuOpen] = useState(false)
  const [manageMenuOpen, setManageMenuOpen] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const todayStr = getTodayLocalISO()

  // New-room onboarding tooltip pointing to "Group Members"
  const [showInviteTooltip, setShowInviteTooltip] = useState(() => {
    const key = `newly_created_room_${assignmentId}`
    return Boolean(location.state?.newlyCreated || sessionStorage.getItem(key) === '1')
  })

  // Edit assignment details modal
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editDueDate, setEditDueDate] = useState('')
  const [editError, setEditError] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  // Delete assignment confirmation modal
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [deletingAssignment, setDeletingAssignment] = useState(false)

  const chatDropdownRef = useRef(null)
  const manageMenuRef = useRef(null)

  useEffect(() => {
    activeChatroomIdRef.current = activeChatroomId
  }, [activeChatroomId])

  // ---------- Unread messages & @mentions ----------
  const [unreadCounts, setUnreadCounts] = useState({})
  const [mentionCounts, setMentionCounts] = useState({})
  const [pageVisible, setPageVisible] = useState(() => !document.hidden)
  const viewingChatroomId = activeTab === 'chatrooms' && pageVisible ? activeChatroomId : null
  const viewingChatroomRef = useRef(null)
  const prevUnreadRef = useRef(null)
  const prevMentionsRef = useRef(null)

  useEffect(() => {
    viewingChatroomRef.current = viewingChatroomId
  }, [viewingChatroomId])

  useEffect(() => {
    const onVisibility = () => setPageVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const markChatroomRead = useCallback(async (chatroomId) => {
    try {
      await api(`/submodules/${chatroomId}/read`, { method: 'POST' })
    } catch (err) {
      console.error(err)
    }
  }, [])

  // Looking at a chatroom marks both unread messages and @mentions as read.
  useEffect(() => {
    if (!viewingChatroomId) return
    setUnreadCounts((prev) =>
      prev[viewingChatroomId] ? { ...prev, [viewingChatroomId]: 0 } : prev,
    )
    setMentionCounts((prev) =>
      prev[viewingChatroomId] ? { ...prev, [viewingChatroomId]: 0 } : prev,
    )
    markChatroomRead(viewingChatroomId)
  }, [viewingChatroomId, markChatroomRead])

  // Poll unread & @mention counts; chime when a chatroom you are NOT viewing receives new messages or mentions.
  useEffect(() => {
    if (!assignmentId) return undefined
    let cancelled = false
    const poll = async () => {
      try {
        const res = await api(`/submodules/assignment/${assignmentId}/unread`)
        if (cancelled) return
        const rawUnread = res.unread || {}
        const rawMentions = res.mentions || {}
        const viewing = viewingChatroomRef.current
        const prevUnread = prevUnreadRef.current
        const prevMentions = prevMentionsRef.current
        const nextUnread = {}
        const nextMentions = {}
        let shouldPlay = false

        const allIds = new Set([...Object.keys(rawUnread), ...Object.keys(rawMentions)])
        for (const id of allIds) {
          const count = rawUnread[id] || 0
          const mentions = rawMentions[id] || 0
          if (id === viewing) {
            nextUnread[id] = 0
            nextMentions[id] = 0
            if (count > 0 || mentions > 0) markChatroomRead(id)
            continue
          }
          nextUnread[id] = count
          nextMentions[id] = mentions
          if (
            (prevUnread && count > (prevUnread[id] ?? 0)) ||
            (prevMentions && mentions > (prevMentions[id] ?? 0))
          ) {
            shouldPlay = true
          }
        }

        prevUnreadRef.current = nextUnread
        prevMentionsRef.current = nextMentions
        setUnreadCounts(nextUnread)
        setMentionCounts(nextMentions)
        if (shouldPlay) playNotificationSound()
      } catch (err) {
        console.error(err)
      }
    }
    poll()
    const timer = window.setInterval(poll, 4000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [assignmentId, markChatroomRead])

  // Refresh chatroom access every 10s, so a tag change made by a leader takes effect without a reload.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') reloadSubmodules()
    }, 10000)
    return () => window.clearInterval(timer)
  }, [assignmentId])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const key = `newly_created_room_${assignmentId}`
    const shouldShow = Boolean(location.state?.newlyCreated || sessionStorage.getItem(key) === '1')
    setShowInviteTooltip(shouldShow)
  }, [assignmentId, location.state])

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([
      api(`/assignments/${assignmentId}`),
      api(`/submodules/assignment/${assignmentId}`),
      api(`/tasks/assignment/${assignmentId}`),
      api(`/submissions/assignment/${assignmentId}`),
      api(`/assignments/${assignmentId}/tags`).catch(() => ({ tags: [] })),
    ])
      .then(([asgRes, subRes, taskRes, reqRes, tagRes]) => {
        if (!active) return
        setAssignment(asgRes.assignment)
        const subs = subRes.submodules || []
        setSubmodules(subs)
        setActiveChatroomId((prev) => pickAccessibleChatroomId(subs, prev))
        setTasks(taskRes.tasks || [])
        setRequirements(reqRes.requirements || [])
        setTags(tagRes.tags || [])
      })
      .catch(console.error)
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [assignmentId])

  useEffect(() => {
    if (!chatMenuOpen && !manageMenuOpen) return undefined
    const handleOutside = (e) => {
      if (chatMenuOpen && chatDropdownRef.current && !chatDropdownRef.current.contains(e.target)) {
        setChatMenuOpen(false)
      }
      if (manageMenuOpen && manageMenuRef.current && !manageMenuRef.current.contains(e.target)) {
        setManageMenuOpen(false)
      }
    }
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setChatMenuOpen(false)
        setManageMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [chatMenuOpen, manageMenuOpen])

  useEffect(() => {
    const tabParam = searchParams.get('tab')
    if (tabParam && VALID_TABS.has(tabParam)) {
      setActiveTab(tabParam)
    }
  }, [searchParams])

  const dismissInviteTooltip = () => {
    setShowInviteTooltip(false)
    sessionStorage.removeItem(`newly_created_room_${assignmentId}`)
  }

  const switchTab = (tabId) => {
    setActiveTab(tabId)
    setChatMenuOpen(false)
    if (searchParams.get('tab')) {
      setSearchParams({}, { replace: true })
    }
    if (tabId === 'members' && showInviteTooltip) {
      dismissInviteTooltip()
    }
  }

  const handleRequirementsChange = async (nextRequirements) => {
    setRequirements(nextRequirements)
    const allDone = nextRequirements.length > 0 && nextRequirements.every((r) => r.is_completed)
    const targetStatus = allDone ? 'Completed' : 'In progress'
    if (assignment && assignment.status !== targetStatus) {
      try {
        const { assignment: updated } = await api(`/assignments/${assignmentId}`, {
          method: 'PATCH',
          body: { status: targetStatus },
        })
        setAssignment(updated)
      } catch (err) {
        console.error(err)
      }
    }
  }

  const openEditModal = () => {
    if (!assignment) return
    setEditTitle(assignment.title || '')
    setEditDueDate(assignment.due_date || '')
    setEditError('')
    setManageMenuOpen(false)
    setIsEditModalOpen(true)
  }

  const handleEditSubmit = async (e) => {
    e.preventDefault()
    if (!editTitle.trim() || savingEdit) return
    if (editDueDate && editDueDate < todayStr && editDueDate !== assignment?.due_date) {
      setEditError('Due date cannot be in the past.')
      return
    }
    setEditError('')
    setSavingEdit(true)
    try {
      const { assignment: updated } = await api(`/assignments/${assignmentId}`, {
        method: 'PATCH',
        body: {
          title: editTitle.trim(),
          due_date: editDueDate || null,
        },
      })
      setAssignment(updated)
      setIsEditModalOpen(false)
    } catch (err) {
      setEditError(err.message || 'Could not update team room details.')
    } finally {
      setSavingEdit(false)
    }
  }

  const handleDeleteConfirm = async () => {
    if (deletingAssignment) return
    setDeletingAssignment(true)
    try {
      await api(`/assignments/${assignmentId}`, { method: 'DELETE' })
      sessionStorage.removeItem(`newly_created_room_${assignmentId}`)
      navigate(assignment?.subject_id ? `/assignments?subjectId=${assignment.subject_id}` : '/assignments', {
        replace: true,
      })
    } catch (err) {
      console.error(err)
      setDeletingAssignment(false)
    }
  }

  // Keeps the member list (tags, admin privileges) in sync, and refreshes the caller's own access.
  const handleMembersChange = (nextMembers) => {
    setAssignment((prev) => {
      if (!prev) return prev
      const me = nextMembers.find(
        (m) =>
          (profile?.id && m.user_id === profile.id) ||
          (profile?.email && m.email?.toLowerCase() === profile.email.toLowerCase()),
      )
      return { ...prev, members: nextMembers, role: me?.role || prev.role }
    })
    reloadSubmodules()
  }

  // Re-reads the chatroom list. Access depends on each member's current tag, so this is what
  // moves someone out of their old group chatroom and into the new one after a tag change.
  const reloadSubmodules = async () => {
    try {
      const subRes = await api(`/submodules/assignment/${assignmentId}`)
      const subs = subRes.submodules || []
      const previous = subs.find((s) => s.id === activeChatroomIdRef.current)
      if (previous && previous.can_access === false) {
        setAccessPopup(previous.deny_message || 'You are not allowed to enter this chatroom.')
      }
      setSubmodules(subs)
      setActiveChatroomId((prev) => pickAccessibleChatroomId(subs, prev))
    } catch (err) {
      console.error(err)
    }
  }

  const closeLeaveModal = () => {
    setIsLeaveOpen(false)
    setLeaveError('')
  }

  const handleLeaveAssignment = async () => {
    if (leaving) return
    setLeaving(true)
    setLeaveError('')
    try {
      await api(`/assignments/${assignmentId}/leave`, { method: 'POST' })
      sessionStorage.removeItem(`newly_created_room_${assignmentId}`)
      navigate(
        assignment?.subject_id ? `/assignments?subjectId=${assignment.subject_id}` : '/assignments',
        { replace: true },
      )
    } catch (err) {
      setLeaveError(err.message || 'Could not leave this team room.')
    } finally {
      setLeaving(false)
    }
  }

  const handleChatroomAccessDenied = (message) => {
    setAccessPopup(message || 'You are not allowed to enter this chatroom.')
    reloadSubmodules()
  }

  const handleSelectChatroom = (sub) => {
    setChatMenuOpen(false)
    if (sub.can_access === false) {
      setAccessPopup(sub.deny_message || 'You are not allowed to enter this chatroom.')
      return
    }
    setActiveChatroomId(sub.id)
    setActiveTab('chatrooms')
  }

  const handleTagsChange = async (nextTags) => {
    setTags(nextTags)
    await reloadSubmodules()
  }

  const handleMessagePosted = (chatroomId, message) => {
    setSubmodules((prev) =>
      prev.map((sub) =>
        sub.id === chatroomId
          ? {
            ...sub,
            message_count: (sub.message_count ?? 0) + 1,
            last_message: message,
          }
          : sub,
      ),
    )
  }

  if (loading) {
    return (
      <AppShell activeNavOverride="assignments">
        <div className="room-view">
          <div className="empty-state">Loading team room...</div>
        </div>
      </AppShell>
    )
  }

  if (!assignment) {
    return (
      <AppShell activeNavOverride="assignments">
        <div className="room-view">
          <button className="back-button" onClick={() => navigate('/assignments')}>
            <span>←</span> All folders
          </button>
          <div className="empty-state">Team room not found.</div>
        </div>
      </AppShell>
    )
  }

  const members = assignment.members || []
  const roleLabel = assignment.role || 'Member'
  const isAdmin = roleLabel === 'Leader' // admin privileges

  // Determine leave impact for current user
  const joinedMembers = members.filter((m) => Boolean(m.user_id))
  const otherJoinedMembers = joinedMembers.filter(
    (m) =>
      !(
        (profile?.id && m.user_id === profile.id) ||
        (profile?.email && m.email?.toLowerCase() === profile.email.toLowerCase())
      ),
  )
  const otherJoinedAdmins = otherJoinedMembers.filter((m) => m.role === 'Leader')
  const isLastJoinedMember = isAdmin && otherJoinedMembers.length === 0
  const isSoleAdminWithOthers =
    isAdmin && otherJoinedMembers.length > 0 && otherJoinedAdmins.length === 0

  const tagByLowerName = new Map(
    (tags || [])
      .filter((t) => t?.name)
      .map((t) => [t.name.trim().toLowerCase(), t]),
  )
  const generalChatrooms = submodules.filter(
    (sub) => !tagByLowerName.has(sub.name?.trim().toLowerCase() || ''),
  )
  const groupChatrooms = submodules.filter((sub) =>
    tagByLowerName.has(sub.name?.trim().toLowerCase() || ''),
  )
  const visibleSubmodules = [...generalChatrooms, ...groupChatrooms]
  const unreadFor = (id) => (id === viewingChatroomId ? 0 : unreadCounts[id] || 0)
  const mentionsFor = (id) => (id === viewingChatroomId ? 0 : mentionCounts[id] || 0)
  const totalUnread = visibleSubmodules.reduce((sum, sub) => sum + unreadFor(sub.id), 0)
  const totalMentions = visibleSubmodules.reduce((sum, sub) => sum + mentionsFor(sub.id), 0)
  const unreadLabel = (n) => (n > 9 ? '9+' : String(n))

  const isSubmitted =
    requirements.length > 0
      ? requirements.every((r) => r.is_completed)
      : assignment.status === 'Completed' || assignment.status === 'Submitted'
  const statusLabel = isSubmitted ? 'Submitted' : 'In Progress'
  const statusClass = isSubmitted ? 'completed' : 'in-progress'

  const tasksTotal = tasks.length
  const tasksDone = tasks.filter((t) => t.status === 'Done').length
  const tasksInProgress = tasks.filter((t) => t.status === 'In progress').length
  const tasksTodo = tasksTotal - tasksDone - tasksInProgress

  const exactDonePct = tasksTotal > 0 ? (tasksDone / tasksTotal) * 100 : 0
  const progressPct = Math.round(exactDonePct)
  // Partial weight (50% per in-progress task) shown as a translucent upcoming segment without counting toward solid %
  const upcomingPct =
    tasksTotal > 0
      ? Math.min(100 - exactDonePct, ((tasksInProgress * 0.5) / tasksTotal) * 100)
      : 0

  const progressStage =
    progressPct === 100
      ? '5'
      : progressPct >= 75
        ? '4'
        : progressPct >= 50
          ? '3'
          : progressPct >= 25
            ? '2'
            : '1'

  const reqsDone = requirements.filter((r) => r.is_completed).length
  const accessibleSubmodules = visibleSubmodules.filter((s) => s.can_access !== false)
  const activeChatroom =
    accessibleSubmodules.find((s) => s.id === activeChatroomId) || accessibleSubmodules[0] || null
  const { dueText, countdownText, tone } = getCountdownInfo(assignment.due_date, isSubmitted, now)
  const minEditDueDate =
    assignment.due_date && assignment.due_date < todayStr ? assignment.due_date : todayStr

  return (
    <AppShell activeNavOverride="assignments">
      <section className="room-view">
        <button
          className="back-button"
          onClick={() =>
            navigate(assignment.subject_id ? `/assignments?subjectId=${assignment.subject_id}` : '/assignments')
          }
        >
          <span>←</span> {assignment.subject_name || 'All folders'}
        </button>

        <header className="room-header-card">
          <div className="room-header-top">
            <div>
              <div className="room-eyebrow-row">
                <div className="eyebrow" style={{ marginBottom: 0 }}>
                  {assignment.subject_name || 'Team room'}
                </div>
                {isAdmin && (
                  <span className="role-badge leader admin-badge" title="You have admin privileges">
                    <AdminIcon />
                  </span>
                )}
              </div>
              <h1>{assignment.title}</h1>
            </div>

            <div className="room-controls">
              <span className={`status ${statusClass}`}>{statusLabel}</span>

              {isAdmin && (
                <div className="manage-menu-wrap" ref={manageMenuRef}>
                  <button
                    type="button"
                    className="secondary-button manage-button"
                    aria-expanded={manageMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => setManageMenuOpen((prev) => !prev)}
                  >
                    <span className="meta-icon">
                      <SlidersIcon />
                    </span>
                    <span>Manage</span>
                    <span className={`tab-chevron ${manageMenuOpen ? 'open' : ''}`}>
                      <ChevronDownIcon />
                    </span>
                  </button>

                  {manageMenuOpen && (
                    <div className="manage-dropdown-menu" role="menu" aria-label="Manage team room">
                      <button
                        type="button"
                        role="menuitem"
                        className="manage-dropdown-item"
                        onClick={openEditModal}
                      >
                        <span className="meta-icon">
                          <EditIcon />
                        </span>
                        <span>Edit Team Room Details</span>
                      </button>
                      <div className="tab-dropdown-divider" />
                      <button
                        type="button"
                        role="menuitem"
                        className="manage-dropdown-item danger"
                        onClick={() => {
                          setManageMenuOpen(false)
                          setIsDeleteModalOpen(true)
                        }}
                      >
                        <span className="meta-icon">
                          <TrashIcon />
                        </span>
                        <span>Delete Team Room</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button type="button" className="secondary-button" onClick={() => setIsLeaveOpen(true)}>
                Leave
              </button>
            </div>
          </div>

          <div className="room-meta-strip">
            <div className="due-countdown-group">
              <span className="due-date-pill">
                <span className="meta-icon">
                  <CalendarIcon />
                </span>
                {dueText}
              </span>
              {countdownText && (
                <span className={`countdown-pill ${tone}`}>
                  <span className="meta-icon">
                    <ClockIcon />
                  </span>
                  {countdownText}
                </span>
              )}
            </div>
          </div>

          <div
            className={`room-progress-card stage-${progressStage}`}
            aria-label={`Task completion ${progressPct}%`}
          >
            <div className="room-progress-head">
              <div className="room-progress-title-group">
                <span className="room-progress-pct">{progressPct}%</span>
                <div>
                  <div className="room-progress-heading">Task completion</div>
                  <div className="room-progress-sub">
                    {tasksTotal === 0
                      ? 'No tasks added yet'
                      : `${tasksDone} of ${tasksTotal} tasks completed`}
                  </div>
                </div>
              </div>

              <div className="room-progress-legend">
                <span className="legend-pill todo">
                  <span className="legend-dot" />
                  {tasksTodo} To do
                </span>
                <span className="legend-pill upcoming">
                  <span className="legend-dot" />
                  {tasksInProgress} In progress
                </span>
                <span className="legend-pill done">
                  <span className="legend-dot" />
                  {tasksDone} Done
                </span>
              </div>
            </div>

            <div className="room-progress-track">
              {exactDonePct > 0 && (
                <div
                  className="room-progress-fill"
                  style={{ width: `${exactDonePct}%` }}
                  title={`${progressPct}% completed`}
                />
              )}
              {upcomingPct > 0 && (
                <div
                  className="room-progress-upcoming"
                  style={{ width: `${upcomingPct}%` }}
                  title={`${tasksInProgress} in progress (upcoming completion)`}
                />
              )}
            </div>
          </div>
        </header>

        <nav className="tab-bar" aria-label="Team room sections">
          {/* Chatrooms (with dropdown) */}
          <div className="tab-dropdown-wrap" ref={chatDropdownRef}>
            <button
              type="button"
              className={`tab-pill ${activeTab === 'chatrooms' ? 'active' : ''}`}
              aria-expanded={chatMenuOpen}
              aria-haspopup="menu"
              onClick={() => {
                setActiveTab('chatrooms')
                setChatMenuOpen((prev) => !prev)
              }}
            >
              <span>Chatrooms</span>
              {activeChatroom && <span className="tab-channel-chip">#{activeChatroom.name}</span>}
              {totalMentions > 0 && (
                <span
                  className="unread-badge"
                  title={`${totalMentions} unread mention${totalMentions === 1 ? '' : 's'}`}
                  aria-label={`${totalMentions} unread mentions`}
                >
                  @{unreadLabel(totalMentions)}
                </span>
              )}
              {totalUnread > 0 && (
                <span className="unread-badge" aria-label={`${totalUnread} unread messages`}>
                  {unreadLabel(totalUnread)}
                </span>
              )}
              <span className={`tab-chevron ${chatMenuOpen ? 'open' : ''}`}>
                <ChevronDownIcon />
              </span>
            </button>

            {chatMenuOpen && (
              <div className="tab-dropdown-menu" role="menu" aria-label="Select chatroom">
                <div className="tab-dropdown-heading">Chatrooms ({visibleSubmodules.length})</div>
                {visibleSubmodules.length === 0 ? (
                  <div className="tab-dropdown-empty">No chatrooms yet</div>
                ) : (
                  <div className="tab-dropdown-list">
                    {generalChatrooms.map((sub) => {
                      const isSelected = activeChatroom?.id === sub.id
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          role="menuitem"
                          className={`tab-dropdown-item ${isSelected ? 'selected' : ''} ${sub.can_access === false ? 'locked' : ''}`}
                          onClick={() => handleSelectChatroom(sub)}
                        >
                          <span className="tab-dropdown-name">
                            # {sub.name}
                            {sub.can_access === false && <span className="tab-dropdown-lock"> 🔒</span>}
                          </span>
                          {mentionsFor(sub.id) > 0 && (
                            <span
                              className="unread-badge"
                              title={`${mentionsFor(sub.id)} unread mention${mentionsFor(sub.id) === 1 ? '' : 's'}`}
                            >
                              @{unreadLabel(mentionsFor(sub.id))}
                            </span>
                          )}
                          {unreadFor(sub.id) > 0 && (
                            <span className="unread-badge">{unreadLabel(unreadFor(sub.id))}</span>
                          )}
                        </button>
                      )
                    })}

                    {groupChatrooms.length > 0 && (
                      <>
                        <div className="tab-dropdown-divider" />
                        <div className="tab-dropdown-heading">
                          Group Chatrooms ({groupChatrooms.length})
                        </div>
                        {groupChatrooms.map((sub) => {
                          const isSelected = activeChatroom?.id === sub.id
                          const groupTag = tagByLowerName.get(sub.name?.trim().toLowerCase() || '')
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              role="menuitem"
                              className={`tab-dropdown-item ${isSelected ? 'selected' : ''} ${sub.can_access === false ? 'locked' : ''}`}
                              onClick={() => handleSelectChatroom(sub)}
                            >
                              <span className="tab-dropdown-name">
                                {groupTag && (
                                  <span
                                    className="tab-dropdown-dot"
                                    style={{ background: groupTag.color }}
                                    aria-hidden="true"
                                  />
                                )}
                                # {sub.name}
                                {sub.can_access === false && <span className="tab-dropdown-lock"> 🔒</span>}
                              </span>
                              {mentionsFor(sub.id) > 0 && (
                                <span
                                  className="unread-badge"
                                  title={`${mentionsFor(sub.id)} unread mention${mentionsFor(sub.id) === 1 ? '' : 's'}`}
                                >
                                  @{unreadLabel(mentionsFor(sub.id))}
                                </span>
                              )}
                              {unreadFor(sub.id) > 0 && (
                                <span className="unread-badge">{unreadLabel(unreadFor(sub.id))}</span>
                              )}
                            </button>
                          )
                        })}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Tasks & Progress */}
          <button
            type="button"
            className={`tab-pill ${activeTab === 'tasks' ? 'active' : ''}`}
            onClick={() => switchTab('tasks')}
          >
            <span>Tasks &amp; Progress</span>
            <span className="tab-count">{tasks.length}</span>
          </button>

          {/* Group Members (with onboarding tooltip on newly created room) */}
          <div className="tab-tooltip-anchor">
            <button
              type="button"
              className={`tab-pill ${activeTab === 'members' ? 'active' : ''} ${showInviteTooltip && activeTab !== 'members' ? 'tab-highlight' : ''
                }`}
              onClick={() => switchTab('members')}
            >
              <span>Group Members</span>
              <span className="tab-count">{members.length}</span>
            </button>

            {showInviteTooltip && activeTab !== 'members' && (
              <div className="invite-tooltip-pos">
                <div className="invite-tooltip" role="status" aria-live="polite">
                  <div className="invite-tooltip-arrow" aria-hidden="true" />
                  <div className="invite-tooltip-head">
                    <span className="invite-tooltip-badge">
                      <UsersIcon />
                      Room created
                    </span>
                    <button
                      type="button"
                      className="invite-tooltip-close"
                      onClick={dismissInviteTooltip}
                      aria-label="Dismiss tip"
                    >
                      <CloseIcon />
                    </button>
                  </div>
                  <p>
                    Switch to the <strong>Group Members</strong> tab to invite your team members.
                  </p>
                  <div className="invite-tooltip-actions">
                    <button
                      type="button"
                      className="invite-tooltip-cta"
                      onClick={() => switchTab('members')}
                    >
                      Go to Group Members
                    </button>
                    <button
                      type="button"
                      className="invite-tooltip-dismiss"
                      onClick={dismissInviteTooltip}
                    >
                      Got it
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Submission */}
          <button
            type="button"
            className={`tab-pill ${activeTab === 'submission' ? 'active' : ''}`}
            onClick={() => switchTab('submission')}
          >
            <span>Submission</span>
            <span className="tab-count">
              {reqsDone}/{requirements.length}
            </span>
          </button>
        </nav>

        {activeTab === 'chatrooms' && (
          <ChatroomPanel
            assignmentId={assignmentId}
            activeChatroom={activeChatroom}
            members={members}
            tags={tags}
            tasks={tasks}
            unreadCounts={unreadCounts}
            mentionCounts={mentionCounts}
            onTasksChange={setTasks}
            onMessagePosted={handleMessagePosted}
            onAccessDenied={handleChatroomAccessDenied}
          />
        )}

        {activeTab === 'tasks' && (
          <TaskBoard
            assignmentId={assignmentId}
            tasks={tasks}
            members={members}
            tags={tags}
            isAdmin={isAdmin}
            currentUserId={profile?.id}
            currentUserEmail={profile?.email}
            currentUserName={profile?.full_name}
            onTasksChange={setTasks}
          />
        )}

        {activeTab === 'members' && (
          <GroupMembersPanel
            assignmentId={assignmentId}
            assignmentTitle={assignment.title}
            members={members}
            tags={tags}
            isAdmin={isAdmin}
            currentUserId={profile?.id}
            currentUserEmail={profile?.email}
            onMembersChange={handleMembersChange}
            onTagsChange={handleTagsChange}
          />
        )}

        {activeTab === 'submission' && (
          <SubmissionChecklist
            assignmentId={assignmentId}
            requirements={requirements}
            isLeader={isAdmin}
            onRequirementsChange={handleRequirementsChange}
          />
        )}
      </section>

      {isEditModalOpen && (
        <div className="modal-backdrop" onMouseDown={() => setIsEditModalOpen(false)}>
          <form className="modal" onSubmit={handleEditSubmit} onMouseDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="close-button"
              onClick={() => setIsEditModalOpen(false)}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon teal">
              <EditIcon />
            </span>
            <h2>Edit team room details</h2>
            <p>Update the title or due date for this team room.</p>
            <label>
              Team room title
              <input
                autoFocus
                required
                value={editTitle}
                onChange={(e) => {
                  setEditTitle(e.target.value)
                  setEditError('')
                }}
                placeholder="e.g. Database normalization report"
              />
            </label>
            <label>
              Due date <span>(optional)</span>
              <input
                type="date"
                min={minEditDueDate}
                value={editDueDate}
                onChange={(e) => {
                  setEditDueDate(e.target.value)
                  setEditError('')
                }}
              />
            </label>
            {editError && (
              <div className="error-banner" style={{ marginTop: 10, marginBottom: 0 }}>
                {editError}
              </div>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setIsEditModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="primary-button" disabled={savingEdit}>
                {savingEdit ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {isLeaveOpen && (
        <div className="modal-backdrop" onMouseDown={() => !leaving && closeLeaveModal()}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="leave-assignment-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <span className="modal-icon">
              <CloseIcon />
            </span>
            <h2 id="leave-assignment-title">
              {leaveError
                ? "You can't leave yet"
                : isLastJoinedMember
                  ? 'Delete and leave this team room?'
                  : 'Leave this team room?'}
            </h2>
            {leaveError ? (
              <p>{leaveError}</p>
            ) : isLastJoinedMember ? (
              <p>
                You are the only active member in <strong>{assignment.title}</strong>. Leaving will permanently delete this team room and all its chatrooms, tasks, and submission items.
              </p>
            ) : isSoleAdminWithOthers ? (
              <p>
                You are currently the only admin in <strong>{assignment.title}</strong>. Leaving will automatically pass admin privileges to the earliest-joined member, and tasks assigned to you will become Unassigned.
              </p>
            ) : (
              <p>
                You will be removed from <strong>{assignment.title}</strong>. Tasks assigned to you will become Unassigned until they are reassigned.
              </p>
            )}
            <div className="modal-actions">
              <button type="button" className="secondary-button" disabled={leaving} onClick={closeLeaveModal}>
                {leaveError ? 'OK' : 'Cancel'}
              </button>
              {!leaveError && (
                <button type="button" className="danger-button" disabled={leaving} onClick={handleLeaveAssignment}>
                  {leaving
                    ? isLastJoinedMember
                      ? 'Deleting...'
                      : 'Leaving...'
                    : isLastJoinedMember
                      ? 'Leave & delete room'
                      : 'Leave team room'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {accessPopup && (
        <div className="modal-backdrop" onMouseDown={() => setAccessPopup('')}>
          <div
            className="modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="chat-access-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button type="button" className="close-button" onClick={() => setAccessPopup('')} aria-label="Close">
              <CloseIcon />
            </button>
            <span className="modal-icon">
              <CloseIcon />
            </span>
            <h2 id="chat-access-title">You are not allowed in this chatroom</h2>
            <p>{accessPopup}</p>
            <div className="modal-actions">
              <button type="button" className="primary-button" onClick={() => setAccessPopup('')}>
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {isDeleteModalOpen && (
        <div className="modal-backdrop" onMouseDown={() => !deletingAssignment && setIsDeleteModalOpen(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-room-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="close-button"
              onClick={() => !deletingAssignment && setIsDeleteModalOpen(false)}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon">
              <TrashIcon />
            </span>
            <h2 id="delete-room-title">Delete team room?</h2>
            <p>
              Are you sure you want to delete <strong>{assignment.title}</strong>? This will permanently
              remove all chatrooms, tasks, group members, and submission items in this room.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={deletingAssignment}
                onClick={() => setIsDeleteModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="danger-button"
                disabled={deletingAssignment}
                onClick={handleDeleteConfirm}
              >
                {deletingAssignment ? 'Deleting...' : 'Delete team room'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}