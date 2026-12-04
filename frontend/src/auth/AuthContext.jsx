import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { USE_MOCK, http } from '@/api/http'
import { ALLOW_ROLE_PICKER } from './flags'

/*
  MOCK auth. Staff will sign in with Entra ID (M365) SSO and visitors with
  mobile OTP; the backend issues the role. Until then the role is chosen on
  the /login page and kept in localStorage so a refresh keeps you signed in.
*/
const AuthContext = createContext(null)
const KEY = 'vms.mockUser'

/** Backend primary role -> portal role. Security staff use the reception/gate portal. */
const PORTAL_ROLE = { security: 'reception', reception: 'reception', host: 'host', admin: 'admin', emergency: 'emergency' }

const MOCK_USERS = {
  reception: { name: 'Reception Desk', role: 'reception', securitySupervisor: true },
  admin: { name: 'System Admin', role: 'admin', userId: 'u5' },
  host: { name: 'Priya Nair', role: 'host' },
  emergency: { name: 'Safety Officer', role: 'emergency' },
}

function readStored() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY))
    // Ignore a saved role that staff sign-in no longer offers (for example the old visitor role).
    return ALLOW_ROLE_PICKER && stored && MOCK_USERS[stored.role] ? stored : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStored)
  // Ready once we know whether the Microsoft session cookie is valid (/api/auth/me).
  const [ready, setReady] = useState(USE_MOCK)

  useEffect(() => {
    if (USE_MOCK) return
    let live = true
    http('/api/auth/me')
      .then((me) => {
        const role = PORTAL_ROLE[me.primaryRole] ?? PORTAL_ROLE[me.roles?.[0]]
        // securitySupervisor is not in /api/auth/me yet; stays false until the backend adds it.
        if (live && role) setUser({ userId: me.userId, name: me.name, role, roles: me.roles, locationIds: me.locationIds, allLocations: me.allLocations, securitySupervisor: !!me.securitySupervisor })
      })
      .catch(() => { /* not signed in: keep a dev picker user if there is one */ })
      .finally(() => live && setReady(true))
    return () => { live = false }
  }, [])

  const value = useMemo(
    () => ({
      user,
      ready,
      signInAs(role) {
        const u = MOCK_USERS[role]
        setUser(u)
        try { localStorage.setItem(KEY, JSON.stringify(u)) } catch { /* private mode */ }
        return u
      },
      signOut() {
        setUser(null)
        if (!USE_MOCK) http('/api/auth/logout', { method: 'POST' }).catch(() => {})
        try { localStorage.removeItem(KEY) } catch { /* private mode */ }
      },
    }),
    [user, ready],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
