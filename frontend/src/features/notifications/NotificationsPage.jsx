import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/shared/api.js'
import { useAuth } from '@/shared/AuthContext.jsx'
import AppShell from '@/shared/AppShell.jsx'
import {
  BellIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  TrashIcon,
  UsersIcon,
} from '@/shared/Icons.jsx'

function getNotificationMeta(item) {
  const title = (item?.title || '').toLowerCase()
  if (title.includes('left folder') || title.includes('left subject')) {
    return { kind: 'member', label: 'Left folder', Icon: UsersIcon }
  }
  if (title.includes('left team room') || title.includes('left assignment')) {
    return { kind: 'member', label: 'Left team room', Icon: UsersIcon }
  }
  if (title.includes('project due')) {
    return { kind: 'project', label: 'Project deadline', Icon: CalendarIcon }
  }
  if (title.includes('task due')) {
    return { kind: 'due', label: 'Task deadline', Icon: ClockIcon }
  }
  if (title.includes('assigned')) {
    return { kind: 'task', label: 'Task assigned', Icon: CheckIcon }
  }
  return { kind: 'general', label: 'Update', Icon: BellIcon }
}

function formatTimestamp(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  const isSameDay = date.toDateString() === now.toDateString()
  const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (isSameDay) return `Today, ${timeStr}`
  return `${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${timeStr}`
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([])
  const [filter, setFilter] = useState('all') // 'all' | 'unread'
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyAction, setBusyAction] = useState(false)
  const { setUnreadCount } = useAuth()
  const navigate = useNavigate()

  const syncUnread = (list) => {
    setUnreadCount(list.filter((n) => !n.is_read).length)
  }

  const load = async () => {
    setError('')
    try {
      const data = await api('/notifications')
      const list = data.notifications || []
      setNotifications(list)
      syncUnread(list)
    } catch (err) {
      setError(err.message || 'Could not load notifications.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const openNotification = async (item) => {
    if (!item.is_read) {
      await api(`/notifications/${item.id}/read`, { method: 'PATCH' }).catch(() => {})
      const next = notifications.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      setNotifications(next)
      syncUnread(next)
    }
    if (item.link) navigate(item.link)
  }

  const markAllRead = async () => {
    if (busyAction) return
    setBusyAction(true)
    setError('')
    try {
      await api('/notifications/read-all', { method: 'POST' })
      const next = notifications.map((n) => ({ ...n, is_read: true }))
      setNotifications(next)
      setUnreadCount(0)
    } catch (err) {
      setError(err.message || 'Could not mark notifications as read.')
    } finally {
      setBusyAction(false)
    }
  }

  const deleteNotification = async (e, id) => {
    e.stopPropagation()
    setError('')
    try {
      await api(`/notifications/${id}`, { method: 'DELETE' })
      const next = notifications.filter((n) => n.id !== id)
      setNotifications(next)
      syncUnread(next)
    } catch (err) {
      setError(err.message || 'Could not delete notification.')
    }
  }

  const clearRead = async () => {
    if (busyAction) return
    setBusyAction(true)
    setError('')
    try {
      await api('/notifications/read', { method: 'DELETE' })
      const next = notifications.filter((n) => !n.is_read)
      setNotifications(next)
      syncUnread(next)
    } catch (err) {
      setError(err.message || 'Could not clear read notifications.')
    } finally {
      setBusyAction(false)
    }
  }

  const unreadTotal = useMemo(() => notifications.filter((n) => !n.is_read).length, [notifications])
  const readTotal = notifications.length - unreadTotal

  const visibleNotifications = useMemo(() => {
    if (filter === 'unread') return notifications.filter((n) => !n.is_read)
    return notifications
  }, [notifications, filter])

  return (
    <AppShell activeNavOverride="notifications">
      <section className="notifications-view">
        <header className="page-header" style={{ marginBottom: 28 }}>
          <div>
            <div className="eyebrow">Activity &amp; deadlines</div>
            <h1>Notifications</h1>
          </div>

          <div className="notif-header-actions">
            {unreadTotal > 0 && (
              <button
                type="button"
                className="secondary-button"
                disabled={busyAction}
                onClick={markAllRead}
              >
                Mark all as read
              </button>
            )}
            {readTotal > 0 && (
              <button
                type="button"
                className="secondary-button"
                disabled={busyAction}
                onClick={clearRead}
              >
                Clear read
              </button>
            )}
          </div>
        </header>

        <div className="notif-filter-bar">
          <button
            type="button"
            className={`notif-filter-pill ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            <span>All</span>
            <strong>{notifications.length}</strong>
          </button>
          <button
            type="button"
            className={`notif-filter-pill ${filter === 'unread' ? 'active' : ''}`}
            onClick={() => setFilter('unread')}
          >
            <span>Unread</span>
            <strong>{unreadTotal}</strong>
          </button>
        </div>

        {error && <div className="error-banner">{error}</div>}

        {loading ? (
          <div className="empty-state">Loading notifications...</div>
        ) : visibleNotifications.length === 0 ? (
          <div className="empty-state">
            {filter === 'unread'
              ? 'No unread notifications right now.'
              : 'You are all caught up! No notifications right now.'}
          </div>
        ) : (
          <div className="notif-list">
            {visibleNotifications.map((item) => {
              const { kind, label, Icon } = getNotificationMeta(item)
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  className={`notif-card kind-${kind} ${item.is_read ? 'read' : 'unread'}`}
                  onClick={() => openNotification(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      openNotification(item)
                    }
                  }}
                >
                  <div className={`notif-icon-badge kind-${kind}`}>
                    <Icon />
                  </div>

                  <div className="notif-body">
                    <div className="notif-title-row">
                      <h3>{item.title}</h3>
                      <span className={`notif-category-pill kind-${kind}`}>{label}</span>
                      {!item.is_read && <span className="notif-unread-pill">New</span>}
                    </div>
                    <p>{item.message}</p>
                    <span className="notif-time">{formatTimestamp(item.created_at)}</span>
                  </div>

                  <button
                    type="button"
                    className="notif-delete-btn"
                    onClick={(e) => deleteNotification(e, item.id)}
                    aria-label={`Delete notification: ${item.title}`}
                    title="Delete notification"
                  >
                    <TrashIcon />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </AppShell>
  )
}
