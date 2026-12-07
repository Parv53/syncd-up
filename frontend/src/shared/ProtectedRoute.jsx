import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext.jsx'

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth()
  const location = useLocation()
  if (loading) {
    return (
      <div className="auth-loading-screen">
        <div className="brand" style={{ color: '#17262b' }}>
          <span className="brand-mark">
            <span />
            <span />
            <span />
          </span>
          <span>
            SYNCD<span className="brand-accent">-UP</span>
          </span>
        </div>
      </div>
    )
  }
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />
  return children
}
