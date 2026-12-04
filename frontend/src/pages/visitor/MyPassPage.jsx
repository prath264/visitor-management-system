import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CalendarPlus, Loader2 } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { getVisit, listMyVisits } from '@/api/visitorApi'
import { VISIT_STATUS } from '@/mock/visitor'
import { Alert } from './components/Alert'
import { OtpVerify } from './components/OtpVerify'
import { PassCard } from './components/PassCard'
import { useVisitorSession } from './VisitorSession'
import { formatDate } from './validation'

/** /visit/pass: My Pass and status (Visitor Page Plan, screen 7; doc sections 5, 15, 17). */
export function MyPassPage() {
  const { session, signIn, signOut } = useVisitorSession()
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('id')
  const justSubmitted = params.get('new') === '1'
  const [visits, setVisits] = useState(null)
  const [visit, setVisit] = useState(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  const handleError = useCallback((err) => {
    if (err.code === 'UNAUTHENTICATED') signOut()
    else setError(err.message || 'We could not load your visits. Please try again.')
  }, [signOut])

  useEffect(() => {
    if (!session) return
    listMyVisits(session.token).then(setVisits).catch(handleError)
  }, [session, reload, handleError])

  // Re-check status from the server every time a pass is opened, so a
  // cancelled or expired pass never shows a QR (doc section 20).
  const activeId = selectedId ?? visits?.[0]?.id
  useEffect(() => {
    if (!session || !activeId) return
    getVisit(session.token, activeId).then(setVisit).catch(handleError)
  }, [session, activeId, reload, handleError])

  if (!session) {
    return (
      <Card className="p-5">
        <h1 className="mb-1 text-xl font-bold text-navy">View my pass</h1>
        <p className="mb-4 text-sm text-muted-foreground">Verify the mobile number you used to request your visit.</p>
        <OtpVerify onVerified={signIn} submitLabel="Verify and view my pass" />
      </Card>
    )
  }

  const refresh = () => { setError(''); setReload((n) => n + 1) }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-navy">My pass</h1>
        <button type="button" onClick={signOut} className="text-sm font-semibold text-primary-text hover:underline">Sign out</button>
      </div>

      {justSubmitted && (
        <Alert tone="success">
          <span>Request submitted. Your Request ID is <strong>{selectedId}</strong>. We will email you when your host responds.</span>
        </Alert>
      )}
      {error && <Alert tone="danger" action={<button type="button" onClick={refresh} className="font-bold underline">Retry</button>}>{error}</Alert>}

      {visits === null && !error && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading your visits…</p>
      )}

      {visits?.length === 0 && (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm text-muted-foreground">There are no visit requests for +91 {session.mobile}.</p>
          <Link to="/visit/register" className={cn(buttonVariants({ size: 'lg' }))}>
            <CalendarPlus className="size-5" aria-hidden="true" /> Request a new visit
          </Link>
        </Card>
      )}

      {visit && visit.id === activeId && <PassCard visit={visit} token={session.token} onChanged={(v) => { setVisit(v); setReload((n) => n + 1) }} />}

      {visits?.length > 1 && (
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-bold text-navy">Your requests</h2>
          <ul className="divide-y divide-border">
            {visits.map((v) => (
              <li key={v.id}>
                <button type="button" onClick={() => setParams({ id: v.id })}
                  className={cn('flex w-full items-center justify-between gap-3 py-2.5 text-left text-sm', v.id === activeId && 'font-bold')}>
                  <span>
                    <span className="block text-navy">{v.id}</span>
                    <span className="text-xs text-muted-foreground">{formatDate(v.date)} · {v.location}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{VISIT_STATUS[v.status]?.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
