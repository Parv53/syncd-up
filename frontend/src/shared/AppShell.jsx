import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext.jsx'
import { BellIcon, GridIcon, UserIcon } from './Icons.jsx'

export default function AppShell({ children, activeNavOverride }) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const { profile, unreadCount, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const activeNav =
    activeNavOverride ||
    (location.pathname.startsWith('/profile')
      ? 'profile'
      : location.pathname.startsWith('/notifications')
        ? 'notifications'
        : 'assignments')

  const handleLogout = async () => {
    setMenuOpen(false)
    await logout()
    navigate('/login')
  }

  return (
    <div className={`app-shell ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <aside className="sidebar">
        <button
          className="brand"
          onClick={() => navigate('/assignments')}
          aria-label="Go to dashboard"
        >
          <span className="brand-mark">
            <span />
            <span />
            <span />
          </span>
          <span>
            SYNCD<span className="brand-accent">-UP</span>
          </span>
        </button>

        <button
          className="sidebar-toggle"
          onClick={() => setIsSidebarCollapsed((collapsed) => !collapsed)}
          aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={isSidebarCollapsed ? 'm9 6 6 6-6 6' : 'm15 6-6 6 6 6'} />
          </svg>
        </button>

        <nav className="main-nav" aria-label="Main navigation">
          <p className="nav-label">Workspace</p>
          <button
            className={`nav-item ${activeNav === 'assignments' ? 'active' : ''}`}
            onClick={() => navigate('/assignments')}
          >
            <span className="nav-icon">
              <GridIcon />
            </span>
            Folder Directory
          </button>
          <button
            className={`nav-item ${activeNav === 'notifications' ? 'active' : ''}`}
            onClick={() => navigate('/notifications')}
          >
            <span className="nav-icon">
              <BellIcon />
            </span>
            Notifications
            {unreadCount > 0 && <span className="nav-badge">{unreadCount}</span>}
          </button>
          <button
            className={`nav-item ${activeNav === 'profile' ? 'active' : ''}`}
            onClick={() => navigate('/profile')}
          >
            <span className="nav-icon">
              <UserIcon />
            </span>
            Profile
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="avatar" title={profile?.full_name || 'Student'}>
            {profile?.avatar_initials || 'ST'}
          </div>
          <div className="footer-user-meta">
            <strong>{profile?.full_name || 'Student'}</strong>
            <span>{profile?.role_label || 'Student'}</span>
          </div>
          <button
            className="more-button"
            aria-label="Account options"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            •••
          </button>

          {menuOpen && (
            <div className="account-popover">
              <button
                onClick={() => {
                  setMenuOpen(false)
                  navigate('/profile')
                }}
              >
                Edit profile
              </button>
              <button className="danger" onClick={handleLogout}>
                Sign out
              </button>
            </div>
          )}
        </div>
      </aside>

      <main className="main-content">{children}</main>
    </div>
  )
}
