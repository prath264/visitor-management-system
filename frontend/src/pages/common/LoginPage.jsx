import { Link, useLocation, useNavigate } from 'react-router'
import { Logo } from '@/components/brand/Logo'
import { Card } from '@/components/ui/card'
import { Button } from '@astryxdesign/core/Button'
import { useAuth } from '@/auth/AuthContext'
import { ALLOW_ROLE_PICKER } from '@/auth/flags'
import { ROLES } from '@/auth/roles'

/**
 * Mock sign-in. Will be replaced by Entra ID SSO for staff and an
 * OTP flow for visitors once the backend exists.
 */
export function LoginPage() {
  const { signInAs } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const choose = (role) => {
    signInAs(role)
    const from = location.state?.from
    navigate(from && from.startsWith(ROLES[role].home) ? from : ROLES[role].home, { replace: true })
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md p-8">
        <div className="mb-6 flex items-center gap-3">
          <Logo />
          <div>
            <h1 className="text-lg font-bold text-navy">Visitor Management System</h1>
            <p className="text-xs text-muted-foreground">Staff sign in with your Acme Microsoft 365 account.</p>
          </div>
        </div>
        <Button label="Sign in with Microsoft" variant="primary" size="lg" onClick={() => { window.location.href = `/api/auth/login?next=${encodeURIComponent(location.state?.from ?? '/')}` }} />
        {ALLOW_ROLE_PICKER && <p className="mt-6 mb-2 text-xs font-semibold text-muted-foreground">Development only: pick a role (mock)</p>}
        {ALLOW_ROLE_PICKER && <div className="grid gap-2">
          {/* Staff only. Visitors use the public portal with mobile OTP. */}
          {Object.entries(ROLES).filter(([id]) => id !== 'visitor').map(([id, r]) => (
            <button
              key={id}
              type="button"
              onClick={() => choose(id)}
              className="rounded-lg border border-border px-4 py-3 text-left text-sm font-semibold hover:border-primary hover:bg-primary-soft"
            >
              {r.label}
            </button>
          ))}
        </div>}
        <p className="mt-4 text-sm text-muted-foreground">
          Visiting Acme? <Link to="/visit" className="font-semibold text-primary-text hover:underline">Request or view your visitor pass</Link>
        </p>
      </Card>
    </div>
  )
}
