import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { AstryxProvider } from '@/components/astryx/AstryxProvider'

/** Page frame: Astryx theme, heading, demo-data notice, error with retry. */
export function AdminPage({ title, subtitle, state, reload, actions, children }) {
  return (
    <AstryxProvider>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-navy">{title}</h1>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {actions}
        </div>
        {state.demo && (
          <Banner status="warning" title="Demo data"
            description="The backend for this page is not built yet, so what you see and change here is not saved to the server." />
        )}
        {state.phase === 'error' && (
          <Banner status="error" title="We could not load this page" description={state.error}
            endContent={<Button label="Try again" onClick={reload} />} />
        )}
        {state.phase === 'loading' && <p className="text-sm text-muted-foreground">Loading…</p>}
        {state.phase === 'ready' && children}
      </div>
    </AstryxProvider>
  )
}
