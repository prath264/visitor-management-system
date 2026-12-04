import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '@/auth/AuthContext'
import { ROLES } from '@/auth/roles'

/**
 * Client-side guard only, for UX. The FastAPI backend enforces RBAC on every
 * request; never rely on this for security.
 */
export function RequireRole({ role }) {
  const { user, ready } = useAuth()
  const location = useLocation()

  if (!ready) return <p className="p-6 text-sm text-muted-foreground" role="status">Checking your sign-in…</p>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (user.role !== role) return <Navigate to={ROLES[user.role].home} replace />
  return <Outlet />
}
