import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../services/supabase'
import { authService } from '../services/authService'
import type { UserProfile, UserRole, UpdateCRProfileInput } from '../types/auth'

interface AuthContextType {
  user: User | null
  profile: UserProfile | null
  role: UserRole | null
  isLoading: boolean
  isAdminDev: boolean
  signIn: (identifier: string, password: string) => Promise<UserProfile | null>
  signOut: () => Promise<void>
  adminLogin: (username: string, password: string) => boolean
  adminLogout: () => void
  refreshProfile: () => Promise<UserProfile | null>
  updateProfile: (input: UpdateCRProfileInput) => Promise<UserProfile>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isAdminDev, setIsAdminDev] = useState<boolean>(() => authService.isDevAdminLoggedIn())

  // Fetch and sync profile for a given user ID
  const fetchAndSetProfile = useCallback(async (userId: string): Promise<UserProfile | null> => {
    try {
      const p = await authService.getUserProfile(userId)
      setProfile(p)
      return p
    } catch (err) {
      console.error('Failed to load user profile in AuthContext:', err)
      return null
    }
  }, [])

  // Initialize session and listen to auth changes
  useEffect(() => {
    let isMounted = true

    const initAuth = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession()
        if (!isMounted) return

        if (error) {
          console.warn('Session restoration check warning:', error.message)
        }

        if (session?.user) {
          setUser(session.user)
          await fetchAndSetProfile(session.user.id)
        } else {
          setUser(null)
          setProfile(null)
        }
      } catch (err) {
        console.error('Error restoring Supabase session:', err)
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    initAuth()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!isMounted) return

        // Skip INITIAL_SESSION since initAuth handles the initial boot
        if (event === 'INITIAL_SESSION') {
          return
        }

        if (event === 'SIGNED_OUT') {
          setUser(null)
          setProfile(null)
          setIsLoading(false)
          return
        }

        if (event === 'TOKEN_REFRESHED') {
          // Token refreshed in background across tabs/sessions.
          // Update the user object quietly; preserve profile without resetting loading states.
          if (session?.user) {
            setUser(session.user)
          }
          return
        }

        if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
          if (session?.user) {
            setUser(session.user)
            await fetchAndSetProfile(session.user.id)
          }
          setIsLoading(false)
        }
      }
    )

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [fetchAndSetProfile])

  const signIn = async (identifier: string, password: string): Promise<UserProfile | null> => {
    setIsLoading(true)
    try {
      const data = await authService.signIn(identifier, password)
      if (data?.user) {
        setUser(data.user)
        const userProf = await fetchAndSetProfile(data.user.id)
        return userProf
      }
      return null
    } finally {
      setIsLoading(false)
    }
  }

  const signOut = async () => {
    setIsLoading(true)
    try {
      authService.devAdminLogout()
      setIsAdminDev(false)
      await authService.signOut()
      setUser(null)
      setProfile(null)
    } finally {
      setIsLoading(false)
    }
  }

  const adminLogin = (username: string, password: string): boolean => {
    const success = authService.devAdminLogin(username, password)
    if (success) {
      setIsAdminDev(true)
    }
    return success
  }

  const adminLogout = () => {
    authService.devAdminLogout()
    setIsAdminDev(false)
  }

  const refreshProfile = async (): Promise<UserProfile | null> => {
    if (!user) return null
    return fetchAndSetProfile(user.id)
  }

  const updateProfile = async (input: UpdateCRProfileInput): Promise<UserProfile> => {
    if (!user) throw new Error('Not authenticated')
    const updated = await authService.updateCRProfile(user.id, input)
    setProfile(updated)
    return updated
  }

  const computedRole: UserRole | null = isAdminDev
    ? 'admin'
    : profile?.role || (user ? 'cr' : null)

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role: computedRole,
        isLoading,
        isAdminDev,
        signIn,
        signOut,
        adminLogin,
        adminLogout,
        refreshProfile,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
