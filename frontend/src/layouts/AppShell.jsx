import { Outlet } from 'react-router'
import { AppHeader } from './AppHeader'

export function AppShell() {
  return (
    <div className="min-h-screen">
      <AppHeader />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1400px] px-4 py-6 outline-none">
        <Outlet />
      </main>
    </div>
  )
}
