import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/shared/AuthContext.jsx'
import ProtectedRoute from '@/shared/ProtectedRoute.jsx'
import LoginPage from '@/features/auth/LoginPage.jsx'
import RegisterPage from '@/features/auth/RegisterPage.jsx'
import ForgotPasswordPage from '@/features/auth/ForgotPasswordPage.jsx'
import ResetPasswordPage from '@/features/auth/ResetPasswordPage.jsx'
import AssignmentListPage from '@/features/assignments/AssignmentListPage.jsx'
import CreateAssignmentPage from '@/features/assignments/CreateAssignmentPage.jsx'
import AssignmentRoomPage from '@/features/assignments/AssignmentRoomPage.jsx'
import JoinAssignmentPage from '@/features/assignments/JoinAssignmentPage.jsx'
import SubmoduleChatPage from '@/features/submodules/SubmoduleChatPage.jsx'
import NotificationsPage from '@/features/notifications/NotificationsPage.jsx'
import ProfilePage from '@/features/profile/ProfilePage.jsx'

function RootRedirect() {
  const { isAuthenticated, loading } = useAuth()
  if (loading) return null
  return <Navigate to={isAuthenticated ? '/assignments' : '/login'} replace />
}

function GuestOnlyRoute({ children }) {
  const { isAuthenticated, loading } = useAuth()
  const location = useLocation()
  if (loading) return null
  if (isAuthenticated) {
    const target = location.state?.from?.pathname
      ? `${location.state.from.pathname}${location.state.from.search || ''}`
      : '/assignments'
    return <Navigate to={target} replace />
  }
  return children
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route
          path="/login"
          element={
            <GuestOnlyRoute>
              <LoginPage />
            </GuestOnlyRoute>
          }
        />
        <Route
          path="/register"
          element={
            <GuestOnlyRoute>
              <RegisterPage />
            </GuestOnlyRoute>
          }
        />
        <Route
          path="/forgot-password"
          element={
            <GuestOnlyRoute>
              <ForgotPasswordPage />
            </GuestOnlyRoute>
          }
        />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route
          path="/assignments"
          element={
            <ProtectedRoute>
              <AssignmentListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assignments/new"
          element={
            <ProtectedRoute>
              <CreateAssignmentPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assignments/join/:assignmentId"
          element={
            <ProtectedRoute>
              <JoinAssignmentPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assignments/:assignmentId"
          element={
            <ProtectedRoute>
              <AssignmentRoomPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assignments/:assignmentId/submodules/:submoduleId"
          element={
            <ProtectedRoute>
              <SubmoduleChatPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<RootRedirect />} />
      </Routes>
    </AuthProvider>
  )
}
