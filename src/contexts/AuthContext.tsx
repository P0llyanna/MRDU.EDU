import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../services/supabase'
import { onAuthSessionInvalidated, refreshAccessToken } from '../services/api/edgeClient'
import {
  authService,
  clearPersistedRecoveryUserId,
  getPersistedRecoveryUserId,
  setPersistedRecoveryUserId,
} from '../services/authService'
import { facultyService } from '../services/facultyService'
import type { UserProfile, UserRole, UpdateCRProfileInput } from '../types/auth'
import type { FacultyProfile } from '../types/faculty'

interface AuthContextType {
  user: User | null
  profile: UserProfile | null
  role: UserRole | null
  facultyProfile: FacultyProfile | null
  isLoading: boolean
  isAdminDev: boolean
  isPasswordRecovery: boolean
  recoveryUserId: string | null
  signIn: (identifier: string, password: string) => Promise<UserProfile | null>
  facultySignIn: (username: string, password: string) => Promise<FacultyProfile>
  signOut: () => Promise<void>
  adminLogin: (username: string, password: string) => Promise<boolean>
  adminLogout: () => void
  refreshProfile: () => Promise<UserProfile | null>
  updateProfile: (input: UpdateCRProfileInput) => Promise<UserProfile>
}

function hasRecoveryAmr(accessToken?: string): boolean {
  if (!accessToken || typeof atob !== 'function') return false
  try {
    const parts = accessToken.split('.')
    if (parts.length !== 3) return false
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const payload = JSON.parse(atob(padded)) as { amr?: Array<{ method?: string }> }
    return Array.isArray(payload.amr) && payload.amr.some((entry) => entry?.method === 'recovery')
  } catch {
    return false
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [facultyProfile, setFacultyProfile] = useState<FacultyProfile | null>(() =>
    facultyService.getCurrentFacultySession()
  )
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [recoveryUserId, setRecoveryUserId] = useState<string | null>(() =>
    getPersistedRecoveryUserId()
  )
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() =>
    Boolean(getPersistedRecoveryUserId())
  )

  // Fetch and sync profile for a given user ID
  const fetchAndSetProfile = useCallback(async (userId: string): Promise<UserProfile | null> => {
    try {
      const p = await authService.getUserProfile(userId)
      setProfile(p)
      if (p && p.role === 'faculty') {
        const fac = await facultyService.getFacultyById(p.id)
        if (fac) {
          setFacultyProfile(fac)
          facultyService.setFacultySession(fac)
        }
      }
      return p
    } catch (err) {
      console.error('Failed to load user profile in AuthContext:', err)
      return null
    }
  }, [])

  const clearLocalAuthState = useCallback(() => {
    clearPersistedRecoveryUserId()
    setRecoveryUserId(null)
    setUser(null)
    setProfile(null)
    setFacultyProfile(null)
    setIsPasswordRecovery(false)
    facultyService.clearFacultySession()
    authService.devAdminLogout()
  }, [])

  // Initialize session and listen to auth changes
  useEffect(() => {
    let isMounted = true

    const unsubscribeInvalidated = onAuthSessionInvalidated(() => {
      if (!isMounted) return
      clearLocalAuthState()
      supabase.auth.signOut({ scope: 'local' }).catch(() => {})
    })

    const initAuth = async () => {
      try {
        // 1. Check Supabase Auth session
        const { data: { session }, error } = await supabase.auth.getSession()
        if (!isMounted) return

        if (error) {
          console.warn('Session restoration check warning:', error.message)
        }

        if (session?.user) {
          // Proactively refresh if the cached access token is expired or near expiry
          const expiresAtMs = session.expires_at ? session.expires_at * 1000 : 0
          let activeSession = session
          if (!session.access_token || (expiresAtMs > 0 && expiresAtMs <= Date.now() + 30_000)) {
            const refreshedToken = await refreshAccessToken()
            if (!isMounted) return
            if (!refreshedToken) {
              clearLocalAuthState()
              supabase.auth.signOut({ scope: 'local' }).catch(() => {})
              return
            }
            const { data: refreshedData } = await supabase.auth.getSession()
            if (!isMounted) return
            if (!refreshedData.session?.user) {
              clearLocalAuthState()
              return
            }
            activeSession = refreshedData.session
          }

          // 2. Restore faculty session if present alongside a valid Supabase Auth session
          const facSession = facultyService.getCurrentFacultySession()
          if (facSession) {
            setUser(activeSession.user)
            setFacultyProfile(facSession)
            setProfile({
              id: facSession.id,
              name: facSession.name,
              username: facSession.username,
              role: 'faculty',
              is_active: facSession.isActive,
              department_ids: facSession.departmentIds,
              year_ids: facSession.yearIds,
              subject_ids: facSession.subjectIds,
              class_ids: facSession.classIds,
              created_at: facSession.createdAt,
            })
            return
          }

          const persistedId = getPersistedRecoveryUserId()
          if (persistedId === activeSession.user.id || hasRecoveryAmr(activeSession.access_token)) {
            setPersistedRecoveryUserId(activeSession.user.id)
            setRecoveryUserId(activeSession.user.id)
            setIsPasswordRecovery(true)
          } else {
            clearPersistedRecoveryUserId()
            setRecoveryUserId(null)
            setIsPasswordRecovery(false)
          }
          setUser(activeSession.user)
          await fetchAndSetProfile(activeSession.user.id)
        } else {
          clearLocalAuthState()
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
          clearLocalAuthState()
          setIsLoading(false)
          return
        }

        if (event === 'TOKEN_REFRESHED') {
          if (session?.user) {
            if (getPersistedRecoveryUserId() !== session.user.id && !hasRecoveryAmr(session.access_token)) {
              clearPersistedRecoveryUserId()
              setRecoveryUserId(null)
              setIsPasswordRecovery(false)
            }
            setUser(session.user)
          } else {
            clearLocalAuthState()
          }
          return
        }

        if (event === 'PASSWORD_RECOVERY') {
          if (session?.user) {
            setPersistedRecoveryUserId(session.user.id)
            setRecoveryUserId(session.user.id)
            setIsPasswordRecovery(true)
            setUser(session.user)
            await fetchAndSetProfile(session.user.id)
          } else {
            clearPersistedRecoveryUserId()
            setRecoveryUserId(null)
            setIsPasswordRecovery(false)
          }
          setIsLoading(false)
          return
        }

        if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
          if (event === 'USER_UPDATED') {
            clearPersistedRecoveryUserId()
            setRecoveryUserId(null)
            setIsPasswordRecovery(false)
          } else if (
            session?.user &&
            (getPersistedRecoveryUserId() === session.user.id || hasRecoveryAmr(session.access_token))
          ) {
            setPersistedRecoveryUserId(session.user.id)
            setRecoveryUserId(session.user.id)
            setIsPasswordRecovery(true)
          } else {
            clearPersistedRecoveryUserId()
            setRecoveryUserId(null)
            setIsPasswordRecovery(false)
          }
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
      unsubscribeInvalidated()
      subscription.unsubscribe()
    }
  }, [fetchAndSetProfile, clearLocalAuthState])

  const signIn = async (identifier: string, password: string): Promise<UserProfile | null> => {
    setIsLoading(true)
    try {
      clearPersistedRecoveryUserId()
      setRecoveryUserId(null)
      setIsPasswordRecovery(false)
      facultyService.clearFacultySession()
      setFacultyProfile(null)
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

  const facultySignIn = async (username: string, password: string): Promise<FacultyProfile> => {
    setIsLoading(true)
    try {
      await authService.signOut()
      authService.devAdminLogout()
      setUser(null)

      const fac = await facultyService.signIn(username, password)
      setFacultyProfile(fac)
      setProfile({
        id: fac.id,
        name: fac.name,
        username: fac.username,
        role: 'faculty',
        is_active: fac.isActive,
        department_ids: fac.departmentIds,
        year_ids: fac.yearIds,
        subject_ids: fac.subjectIds,
        class_ids: fac.classIds,
        created_at: fac.createdAt,
      })
      const { data: { user: authUser } } = await supabase.auth.getUser()
      setUser(authUser)
      return fac
    } finally {
      setIsLoading(false)
    }
  }

  const signOut = async () => {
    setIsLoading(true)
    try {
      clearPersistedRecoveryUserId()
      setRecoveryUserId(null)
      setIsPasswordRecovery(false)
      facultyService.clearFacultySession()
      setFacultyProfile(null)
      authService.devAdminLogout()
      await authService.signOut()
      setUser(null)
      setProfile(null)
    } finally {
      setIsLoading(false)
    }
  }

  const adminLogin = async (identifier: string, password: string): Promise<boolean> => {
    setIsLoading(true)
    try {
      clearPersistedRecoveryUserId()
      setRecoveryUserId(null)
      setIsPasswordRecovery(false)
      facultyService.clearFacultySession()
      setFacultyProfile(null)
      const userProfile = await authService.adminLogin(identifier, password)
      if (userProfile && userProfile.role === 'admin') {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        setUser(authUser)
        setProfile(userProfile)
        return true
      }
      return false
    } finally {
      setIsLoading(false)
    }
  }

  const adminLogout = async () => {
    await signOut()
  }

  const refreshProfile = async (): Promise<UserProfile | null> => {
    const currentFac = facultyService.getCurrentFacultySession()
    if (currentFac) {
      setFacultyProfile(currentFac)
      const p: UserProfile = {
        id: currentFac.id,
        name: currentFac.name,
        username: currentFac.username,
        role: 'faculty',
        is_active: currentFac.isActive,
        department_ids: currentFac.departmentIds,
        year_ids: currentFac.yearIds,
        subject_ids: currentFac.subjectIds,
        class_ids: currentFac.classIds,
        created_at: currentFac.createdAt,
      }
      setProfile(p)
      return p
    }

    if (!user) return null
    return fetchAndSetProfile(user.id)
  }

  const updateProfile = async (input: UpdateCRProfileInput): Promise<UserProfile> => {
    if (!user) throw new Error('Not authenticated')
    const updated = await authService.updateCRProfile(user.id, input)
    setProfile(updated)
    return updated
  }

  const computedRole: UserRole | null = facultyProfile
    ? 'faculty'
    : (profile?.role ?? null)

  const isCurrentAdmin = computedRole === 'admin' || profile?.role === 'admin'

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role: computedRole,
        facultyProfile,
        isLoading,
        isAdminDev: isCurrentAdmin,
        isPasswordRecovery,
        recoveryUserId,
        signIn,
        facultySignIn,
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
