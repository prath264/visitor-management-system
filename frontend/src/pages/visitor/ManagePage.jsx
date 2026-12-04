import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { getManageVisit } from '@/api/requestsApi'
import { Alert } from './components/Alert'
import { OtpVerify } from './components/OtpVerify'
import { useVisitorSession } from './VisitorSession'

const TODAY = { NOT_ENTERED: ['Not entered today', 'muted'], INSIDE: ['Inside', 'success'], DONE: ['Done for today', 'default'] }

/** V11. Contractor manager page. ASSUMPTION (Q9): opens only after OTP to the coordinator's mobile. Never shows full ID numbers. */
export function ManagePage() {
  const { id } = useParams()
  const { session, signIn } = useVisitorSession()
  const [state, setState] = useState({ phase: 'loading', data: null, error: '' })

  useEffect(() => {
    if (!session) return undefined
    let live = true
    getManageVisit(session.token, id)
      .then((r) => live && setState({ phase: 'ready', data: r.data, demo: r.demo, error: '' }))
      .catch((e) => live && setState({ phase: 'error', data: null, error: e.message }))
    return () => { live = false }
  }, [session, id])

  if (!session) return <Card className="p-5"><h1 className="mb-1 text-xl font-bold text-navy">Contractor visit {id}</h1><p className="mb-4 text-sm text-muted-foreground">Verify the coordinator’s mobile number to continue.</p><OtpVerify onVerified={signIn} /></Card>
  if (state.phase === 'error') return <Alert tone="danger">{state.error}</Alert>
  if (state.phase === 'loading') return <p className="text-sm text-muted-foreground">Loading…</p>
  const v = state.data
  return (
    <div className="flex flex-col gap-4">
      {state.demo && <Alert tone="warning">Demo data: the backend for this page is not built yet.</Alert>}
      <Card className="flex flex-col gap-1 p-5">
        <div className="flex items-center justify-between"><h1 className="text-xl font-bold text-navy">{v.company}</h1><Badge variant="success">{v.status}</Badge></div>
        <p className="text-sm text-muted-foreground">{v.id} · {v.workOrder} · {v.scope}</p>
        <p className="text-sm">{v.location}, {v.from} to {v.to}. One IN and one OUT per worker per day.</p>
      </Card>
      <Card className="p-5"><h2 className="mb-2 text-sm font-semibold text-navy">Workers</h2>
        <ul className="flex flex-col gap-2">{v.workers.map((w) => <li key={w.id} className="flex flex-wrap items-center justify-between text-sm"><span className="font-semibold">{w.name} <span className="font-normal text-muted-foreground">{w.idType} ••••{w.last4}</span></span><Badge variant={TODAY[w.today][1]}>{TODAY[w.today][0]}</Badge></li>)}</ul></Card>
      <Card className="p-5"><h2 className="mb-2 text-sm font-semibold text-navy">Materials</h2>
        <ul className="flex flex-col gap-2">{v.materials.map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between text-sm"><span>{m.name}, {m.qty} {m.unit} <span className="text-muted-foreground">{m.returnable ? `return by ${m.returnBy}` : `to ${m.department}`}</span></span><Badge variant={m.status === 'HELD' ? 'warning' : 'success'}>{m.status === 'HELD' ? 'Held' : 'Approved'}</Badge></li>)}</ul></Card>
    </div>
  )
}
