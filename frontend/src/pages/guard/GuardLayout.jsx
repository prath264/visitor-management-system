import { useEffect } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { LogOut, ScanLine, Users, DoorOpen, ShieldAlert } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { useAuth } from '@/auth/AuthContext'

import { readDevice } from './device'

const TABS = [['/guard/scan', 'Scan', ScanLine], ['/guard/exit', 'Exit', DoorOpen], ['/guard/inside', 'Inside', Users]]

/** Full-screen, big-button shell for the guard app (PWA, own manifest). Location and gate are remembered on the device. */
export function GuardLayout() {
  const { user, signOut } = useAuth()
  const nav = useNavigate()
  const device = readDevice()
  useEffect(() => {
    const link = document.createElement('link')
    link.rel = 'manifest'; link.href = '/guard.webmanifest'
    document.head.appendChild(link)
    return () => link.remove()
  }, [])
  useEffect(() => { if (!device) nav('/guard', { replace: true }) }, [device, nav])
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="flex items-center gap-3 border-b border-header-line bg-card px-4 py-3">
        <Link to="/guard/scan"><Logo className="h-9 w-auto" /></Link>
        <div className="leading-tight"><p className="text-sm font-bold text-navy">Security gate</p><p className="text-xs text-muted-foreground">{device ? `${device.locationName} · ${device.gate}` : ''}{user?.securitySupervisor ? ' · Supervisor' : ''}</p></div>
        <Link to="/guard" aria-label="Change gate" className="ml-auto rounded-lg p-3 text-primary-text hover:bg-muted"><ShieldAlert className="size-6" /></Link>
        <button type="button" aria-label="Sign out" onClick={() => { signOut(); nav('/login') }} className="rounded-lg p-3 text-primary-text hover:bg-muted"><LogOut className="size-6" /></button>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-4 py-5 pb-28 outline-none"><Outlet /></main>
      <nav aria-label="Guard" className="fixed inset-x-0 bottom-0 grid grid-cols-3 border-t border-header-line bg-card">
        {TABS.map(([to, label, Icon]) => (
          <NavLink key={to} to={to} className={({ isActive }) => `flex flex-col items-center gap-1 py-3 text-sm font-semibold ${isActive ? 'text-primary-text' : 'text-muted-foreground'}`}><Icon className="size-6" aria-hidden="true" />{label}</NavLink>
        ))}
      </nav>
    </div>
  )
}
