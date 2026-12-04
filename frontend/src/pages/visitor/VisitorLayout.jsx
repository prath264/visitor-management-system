import { Link, Outlet } from 'react-router'
import { Moon, Sun } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { useDisplayPrefs } from '@/layouts/useDisplayPrefs'
import { VisitorSessionProvider } from './VisitorSession'

/** Public, mobile-first shell for the visitor website / PWA. No staff navigation. */
export function VisitorLayout() {
  const { theme, setTheme } = useDisplayPrefs()
  const dark = theme === 'dark'
  return (
    <VisitorSessionProvider>
      <div className="flex min-h-screen flex-col">
        <header className="border-b border-header-line bg-card">
          <div className="mx-auto flex w-full max-w-xl items-center gap-3 px-4 py-3">
            <Link to="/visit" className="flex items-center gap-3 rounded-lg">
              <Logo className="h-9 w-auto" />
              <div className="leading-tight">
                <p className="text-sm font-bold text-navy">Acme Corp</p>
                <p className="text-xs text-muted-foreground">Visitor Portal</p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setTheme(dark ? 'light' : 'dark')}
              aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="ml-auto rounded-lg p-2 text-primary-text hover:bg-muted"
            >
              {dark ? <Sun className="size-5" aria-hidden="true" /> : <Moon className="size-5" aria-hidden="true" />}
            </button>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-xl flex-1 px-4 py-5 outline-none">
          <Outlet />
        </main>
        <footer className="mx-auto w-full max-w-xl px-4 pb-6 text-center text-xs text-muted-foreground">
          Need help? Contact the Acme reception desk at your visit location.
        </footer>
      </div>
    </VisitorSessionProvider>
  )
}
