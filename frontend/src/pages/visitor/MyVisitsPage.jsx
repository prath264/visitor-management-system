import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { listMyVisits } from '@/api/visitorApi'
import { STATUS, formatDay, formatTime } from '@/pages/host/lib'
import { Alert } from './components/Alert'
import { OtpVerify } from './components/OtpVerify'
import { useVisitorSession } from './VisitorSession'

const PAST = ['CHECKED_OUT', 'REJECTED', 'CANCELLED', 'EXPIRED', 'NO_SHOW']

/** V9. My visits: every request made with this mobile. Open one for the pass; cancel and reschedule live on that page. */
export function MyVisitsPage() {
  const { session, signIn, signOut } = useVisitorSession()
  const [tab, setTab] = useState('upcoming')
  const [state, setState] = useState({ phase: 'loading', rows: [], error: '' })
  useEffect(() => {
    if (!session) return undefined
    let live = true
    listMyVisits(session.token).then((rows) => live && setState({ phase: 'ready', rows, error: '' }))
      .catch((e) => { if (!live) return; if (e.code === 'UNAUTHENTICATED') signOut(); else setState({ phase: 'error', rows: [], error: e.message }) })
    return () => { live = false }
  }, [session, signOut])

  if (!session) return <Card className="p-5"><h1 className="mb-1 text-xl font-bold text-navy">My visits</h1><p className="mb-4 text-sm text-muted-foreground">Verify the mobile number you used to request your visits.</p><OtpVerify onVerified={signIn} submitLabel="Verify and show my visits" /></Card>
  const rows = state.rows.filter((r) => (tab === 'past') === PAST.includes(r.status))
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold text-navy">My visits</h1>
      <div role="tablist" className="flex gap-2">{[['upcoming', 'Upcoming'], ['past', 'Past']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === k ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>{l}</button>)}</div>
      {state.phase === 'error' && <Alert tone="danger">{state.error}</Alert>}
      {state.phase === 'ready' && rows.length === 0 && <Card className="p-6 text-center text-sm text-muted-foreground">Nothing here yet.</Card>}
      {rows.map((r) => (
        <Link key={r.id} to={`/visit/pass/${encodeURIComponent(r.id)}`}>
          <Card className="flex flex-wrap items-center justify-between gap-2 p-4 transition-shadow hover:shadow-md">
            <div><p className="font-semibold">{r.id}</p><p className="text-xs text-muted-foreground">{r.location} · host {r.host.name}</p></div>
            <div className="text-right text-sm">{formatDay(r.date)}, {formatTime(r.startTime)} – {formatTime(r.endTime)}<div><Badge variant={STATUS[r.status]?.variant ?? 'muted'}>{STATUS[r.status]?.label ?? r.status}</Badge></div></div>
          </Card>
        </Link>
      ))}
    </div>
  )
}
