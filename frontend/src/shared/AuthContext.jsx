import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from './api.js'
import { supabase } from './supabase.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [profile, setProfile] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false)

  const clearSessionState = useCallback(() => {
    setProfile(null)
    setUnreadCount(0)
    setIsAuthenticated(false)
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!supabase) {
      clearSessionState()
      setLoading(false)
      return
    }

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!session || !session.user?.email_confirmed_at) {
        clearSessionState()
        return
      }

      const [{ profile: p }, { notifications }] = await Promise.all([
        api('/auth/me'),
        api('/notifications').catch(() => ({ notifications: [] })),
      ])

      if (p) {
        setProfile(p)
        setUnreadCount((notifications || []).filter((n) => !n.is_read).length)
        setIsAuthenticated(true)
      } else {
        clearSessionState()
      }
    } catch {
      clearSessionState()
    } finally {
      setLoading(false)
    }
  }, [clearSessionState])

  useEffect(() => {
    refreshProfile()

    if (!supabase) return undefined

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true)
        setIsAuthenticated(false)
        setLoading(false)
        return
      }

      if (event === 'SIGNED_OUT' || !session) {
        setIsPasswordRecovery(false)
        clearSessionState()
        setLoading(false)
        return
      }

      if (session.user?.email_confirmed_at && !isPasswordRecovery) {
        refreshProfile()
      }
    })

    return () => subscription.unsubscribe()
  }, [refreshProfile, clearSessionState, isPasswordRecovery])

  useEffect(() => {
    if (!isAuthenticated) return undefined

    const syncUnreadCount = async () => {
      try {
        const { notifications } = await api('/notifications')
        setUnreadCount((notifications || []).filter((n) => !n.is_read).length)
      } catch {
        // Ignore transient polling failures
      }
    }

    const timer = window.setInterval(syncUnreadCount, 30000)
    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        syncUnreadCount()
      }
    }
    window.addEventListener('focus', syncUnreadCount)
    document.addEventListener('visibilitychange', handleFocus)

    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', syncUnreadCount)
      document.removeEventListener('visibilitychange', handleFocus)
    }
  }, [isAuthenticated])

  const login = async ({ email, password }) => {
    if (!supabase) throw new Error('Supabase is not configured. Please check frontend/.env.')

    const normalizedEmail = String(email || '').trim().toLowerCase()
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    })

    if (error) {
      if (error.message?.toLowerCase().includes('email not confirmed')) {
        const unverifiedErr = new Error('Your email is not verified yet. Enter the 6-digit OTP sent to your email.')
        unverifiedErr.code = 'EMAIL_NOT_CONFIRMED'
        unverifiedErr.email = normalizedEmail
        throw unverifiedErr
      }
      throw error
    }

    if (!data.session?.user?.email_confirmed_at) {
      const unverifiedErr = new Error('Please verify your email address before signing in.')
      unverifiedErr.code = 'EMAIL_NOT_CONFIRMED'
      unverifiedErr.email = normalizedEmail
      throw unverifiedErr
    }

    setIsPasswordRecovery(false)
    await refreshProfile()
  }

  const register = async ({ full_name, matric_number, email, password }) => {
    if (!supabase) throw new Error('Supabase is not configured. Please check frontend/.env.')

    const normalizedEmail = String(email || '').trim().toLowerCase()
    const normalizedMatric = String(matric_number || '').trim().toUpperCase()
    const trimmedName = String(full_name || '').trim()

    if (!trimmedName || !normalizedMatric || !normalizedEmail || !password) {
      throw new Error('All fields are required.')
    }
    if (password.length < 8) {
      throw new Error('Password must be at least 8 characters long.')
    }

    await api('/auth/check-availability', {
      method: 'POST',
      body: { email: normalizedEmail, matric_number: normalizedMatric },
    })

    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: {
        data: {
          full_name: trimmedName,
          matric_number: normalizedMatric,
        },
      },
    })

    if (error) throw error

    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('An account with this email already exists. Please sign in.')
    }

    if (data?.session && data.user?.email_confirmed_at) {
      await refreshProfile()
      return { email: normalizedEmail, needsVerification: false }
    }

    return { email: normalizedEmail, needsVerification: true }
  }

  const verifyOtp = async ({ email, token }) => {
    if (!supabase) throw new Error('Supabase is not configured. Please check frontend/.env.')

    const normalizedEmail = String(email || '').trim().toLowerCase()
    const cleanToken = String(token || '').replace(/\s+/g, '')

    const { error } = await supabase.auth.verifyOtp({
      email: normalizedEmail,
      token: cleanToken,
      type: 'signup',
    })
    if (error) throw error

    setIsPasswordRecovery(false)
    await refreshProfile()
  }

  const resendOtp = async ({ email }) => {
    if (!supabase) throw new Error('Supabase is not configured. Please check frontend/.env.')

    const normalizedEmail = String(email || '').trim().toLowerCase()
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: normalizedEmail,
    })
    if (error) throw error
  }

  const requestPasswordReset = async ({ email }) => {
    if (!supabase) throw new Error('Supabase is not configured. Please check frontend/.env.')

    const normalizedEmail = String(email || '').trim().toLowerCase()
    const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) throw error
  }

  const updatePassword = async ({ password }) => {
    if (!supabase) throw new Error('Supabase is not configured. Please check frontend/.env.')
    if (!password || password.length < 8) {
      throw new Error('Password must be at least 8 characters long.')
    }

    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw error

    setIsPasswordRecovery(false)
    await supabase.auth.signOut()
    clearSessionState()
  }

  const updateProfile = async (updates) => {
    const data = await api('/auth/me', { method: 'PATCH', body: updates })
    if (data.profile) setProfile(data.profile)
    return data.profile
  }

  const logout = async () => {
    if (supabase) {
      await supabase.auth.signOut()
    }
    setIsPasswordRecovery(false)
    clearSessionState()
  }

  return (
    <AuthContext.Provider
      value={{
        profile,
        unreadCount,
        setUnreadCount,
        loading,
        isAuthenticated,
        isPasswordRecovery,
        login,
        register,
        verifyOtp,
        resendOtp,
        requestPasswordReset,
        updatePassword,
        logout,
        updateProfile,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
