import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import {
  Accessibility, ChevronDown, CircleUserRound, ConciergeBell, Languages, LogOut, Menu, Moon,
  Network, Search, ShieldUser, Sun, X,
} from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/auth/AuthContext'
import { ROLES } from '@/auth/roles'
import { cn } from '@/lib/utils'
import { useDisplayPrefs } from './useDisplayPrefs'

/*
  Layout (matches the Acme website header):

  wide (2xl+)   ╭──────────── utility strip ───────────╮  [search | FOR RECEPTION | FOR ADMIN]
               │                       English … A- A +A ╰──────────────────────────────────╮
               │ ─────────────────────────────────                                       │
               │ Logo  Acme name                 Home  Register …  Settings │ Reception ▾  │
               ╰─────────────────────────────────────────────────────────────────────────╯

  xl          Nav still inline.
  below xl     The nav collapses into a menu button.
  phone (<md)  The portal buttons move into the menu as well.
*/

function useClickOutside(open, setOpen) {
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, setOpen])
  return ref
}

function Divider({ className }) {
  return <span className={cn('h-5 w-px shrink-0 bg-border', className)} aria-hidden="true" />
}

function AccessibilityTools() {
  const { textSize, setTextSize, theme, setTheme } = useDisplayPrefs()
  const sizes = [
    { id: 'sm', label: 'A-', aria: 'Smaller text' },
    { id: 'md', label: 'A', aria: 'Default text size' },
    { id: 'lg', label: '+A', aria: 'Larger text' },
  ]

  return (
    <div className="flex flex-wrap items-center justify-end gap-x-2.5 gap-y-2 text-sm 2xl:flex-nowrap">
      <span className="flex items-center gap-1.5 text-primary-text" title="Only English is available">
        <Languages className="size-4" aria-hidden="true" /> English
        <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
      </span>
      <Divider />
      <a href="#main" className="font-semibold text-foreground hover:text-primary-text">Skip to main content</a>
      <Divider />
      <button type="button" className="text-foreground hover:text-primary-text" aria-label="Accessibility options">
        <Accessibility className="size-4" />
      </button>
      <Divider />
      <button type="button" className="text-foreground hover:text-primary-text" aria-label="Sitemap">
        <Network className="size-4" />
      </button>
      <Divider />
      <div className="flex gap-1" role="group" aria-label="Text size">
        {sizes.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-label={s.aria}
            aria-pressed={textSize === s.id}
            onClick={() => setTextSize(s.id)}
            className={cn(
              'min-w-7 rounded px-1.5 py-0.5 text-xs font-semibold',
              textSize === s.id ? 'bg-primary-soft text-primary-text' : 'hover:bg-muted',
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-0.5" role="group" aria-label="Colour theme">
        {[
          { id: 'light', icon: Sun, label: 'Light theme' },
          { id: 'dark', icon: Moon, label: 'Dark theme' },
        ].map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            type="button" aria-label={label} aria-pressed={theme === id}
            onClick={() => setTheme(id)}
            className={cn('rounded p-1', theme === id ? 'bg-primary text-primary-foreground' : 'text-primary-text')}
          >
            <Icon className="size-4" />
          </button>
        ))}
      </div>
    </div>
  )
}

function usePortalSwitch() {
  const { user, signInAs } = useAuth()
  const navigate = useNavigate()
  return {
    active: user?.role,
    go: (role) => navigate(ROLES[signInAs(role).role].home),
  }
}

function PortalButtons({ className, block = false }) {
  const { active, go } = usePortalSwitch()
  const portals = [
    { role: 'reception', label: 'FOR RECEPTION', icon: ConciergeBell },
    { role: 'admin', label: 'FOR ADMIN', icon: ShieldUser },
  ]
  return (
    <div className={cn('flex items-center gap-3', className)}>
      {portals.map(({ role, label, icon: Icon }) => (
        <Button
          key={role}
          variant={active === role ? 'default' : 'outline'}
          onClick={() => go(role)}
          className={cn(block ? 'flex-1' : 'min-w-36', active !== role && 'text-muted-foreground')}
        >
          <Icon className="size-4" aria-hidden="true" /> {label}
        </Button>
      ))}
    </div>
  )
}

function UserMenu() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useClickOutside(open, setOpen)

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-label={`Account: ${ROLES[user.role].label}`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold whitespace-nowrap hover:bg-muted"
      >
        <CircleUserRound className="size-5" aria-hidden="true" />
        <span className="hidden sm:inline">{ROLES[user.role].label}</span>
        <ChevronDown className="hidden size-4 sm:block" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-56 rounded-xl bg-card p-1 shadow-lg">
          <div className="px-3 py-2 text-xs text-muted-foreground">
            Signed in as <span className="font-semibold text-foreground">{user.name}</span>
          </div>
          <button
            type="button" role="menuitem"
            onClick={() => { signOut(); navigate('/login') }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-muted"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  )
}

function navClass({ isActive }) {
  return cn(
    'relative px-2 py-2 text-sm whitespace-nowrap text-foreground/80 hover:text-primary-text',
    isActive &&
      'font-medium text-foreground before:absolute before:top-0 before:left-1/2 before:h-[3px] before:w-5 before:-translate-x-1/2 before:rounded before:bg-navy',
  )
}

function MobileMenu({ nav }) {
  const [open, setOpen] = useState(false)
  const ref = useClickOutside(open, setOpen)
  const location = useLocation()

  // Close after navigating.
  const [lastPath, setLastPath] = useState(location.pathname)
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname)
    setOpen(false)
  }

  return (
    <div ref={ref} className="xl:hidden">
      <button
        type="button"
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="rounded-lg p-2 text-primary hover:bg-muted"
      >
        {open ? <X className="size-6" /> : <Menu className="size-6" />}
      </button>
      {open && (
        <div className="absolute inset-x-0 top-full z-30 mt-2 rounded-xl bg-card p-3 shadow-lg">
          <nav aria-label="Main" className="grid gap-1">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn('rounded-lg px-3 py-2.5 text-sm hover:bg-muted', isActive && 'bg-primary-soft font-semibold text-primary-text')
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-3 border-t border-border pt-3 md:hidden">
            <PortalButtons block />
          </div>
        </div>
      )}
    </div>
  )
}

export function AppHeader() {
  const { user } = useAuth()
  const nav = ROLES[user.role].nav

  return (
    <header className="mx-auto w-full max-w-[1400px] px-4 pt-3 md:pt-6 xl:pt-10">
      <div className="relative">
        {/* Top row: utility strip (tab of the outline) + portal buttons */}
        <div className="flex items-stretch">
          <div className="relative z-10 -mb-px min-w-0 flex-1 rounded-t-xl border border-b-0 border-header-line bg-card md:rounded-tr-xl">
            <div className="flex items-center justify-end gap-3 px-4 py-2.5 2xl:whitespace-nowrap">
              <AccessibilityTools />
            </div>
            <div className="mx-5 h-px bg-border" aria-hidden="true" />
            {/* inverse rounded corner joining the strip to the main bar's top edge */}
            <span className="absolute -right-px bottom-0 hidden size-3 translate-x-full bg-card md:block" aria-hidden="true" />
            <span
              className="absolute -right-px bottom-0 hidden size-3 translate-x-full rounded-bl-xl border-b border-l border-header-line bg-background md:block"
              aria-hidden="true"
            />
          </div>

          <div className="hidden shrink-0 items-center gap-3 py-1.5 pr-1 pl-5 md:flex">
            <Button variant="soft" size="icon" aria-label="Search visitors" className="text-primary">
              <Search className="size-4" />
            </Button>
            <Divider className="h-8" />
            <PortalButtons />
          </div>
        </div>

        {/* Main bar */}
        <div className="relative flex items-center gap-x-4 rounded-b-xl border border-header-line bg-card px-5 py-3 shadow-sm md:rounded-tr-xl">
          <div className="flex min-w-0 items-center gap-3 xl:shrink-0">
            <Logo />
            <div className="min-w-0 leading-tight xl:shrink-0 xl:whitespace-nowrap">
              <div className="text-[calc(13px*var(--text-scale))] font-bold text-navy sm:text-base xl:text-sm 2xl:text-base">ACME CORP</div>
              <div className="text-[calc(11px*var(--text-scale))] text-muted-foreground sm:text-sm xl:text-xs 2xl:text-sm">(JV of Govt. of India and Govt. of Maharashtra)</div>
            </div>
          </div>

          <nav aria-label="Main" className="ml-auto hidden items-center xl:flex">
            {nav.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <Divider className="ml-auto hidden h-8 sm:block xl:ml-0" />
          <div className="ml-auto sm:ml-0">
            <UserMenu />
          </div>
          <Divider className="h-8 xl:hidden" />
          <MobileMenu nav={nav} />
        </div>
      </div>
    </header>
  )
}
