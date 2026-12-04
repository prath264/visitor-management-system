import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { useAuth } from '@/auth/AuthContext'
import { contractorAction, getContractorVisit } from '@/api/requestsApi'
import { AdminPage } from '@/pages/admin/shared'
import { useLoad } from '@/pages/admin/useLoad'

const TODAY = { NOT_ENTERED: ['Not entered today', 'muted'], INSIDE: ['Inside', 'success'], DONE: ['Done for today', 'default'] }

/**
 * S6. Contractor gate check. One IN and one OUT per worker per day (D6). No verbal approval (D1): missing or changed
 * workers or items wait for host or department approval. A quantity that differs from the approved list puts the item on hold.
 */
export function ContractorCheckPage() {
  const { user } = useAuth()
  const { id } = useParams()
  const navigate = useNavigate()
  const [lookup, setLookup] = useState('')
  const [state, reload] = useLoad(() => getContractorVisit(id), [id])
  const [actual, setActual] = useState({})
  const [msg, setMsg] = useState(null)
  const v = state.data

  async function run(action, body) { try { await contractorAction(id, action, body); setMsg(null); reload() } catch (e) { setMsg({ tone: 'error', text: e.message }) } }
  if (!id) return (
    <AdminPage title="Contractor gate check" subtitle="Scan the manager QR or type the Request ID." state={{ phase: 'ready', demo: false }}>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (lookup.trim()) navigate(`/reception/contractor/${lookup.trim().toUpperCase()}`) }}>
        <input autoFocus aria-label="Request ID" placeholder="VR-2026-000201" value={lookup} onChange={(e) => setLookup(e.target.value)} className="h-10 flex-1 rounded-lg border border-border bg-card px-3 text-sm" />
        <Button label="Open" type="submit" variant="primary" />
      </form>
    </AdminPage>
  )
  const inside = v?.workers.filter((w) => w.today === 'INSIDE').length ?? 0
  return (
    <AdminPage title={v ? `${v.company}: ${v.id}` : 'Contractor gate check'} subtitle={v ? `${v.scope}. Pass valid ${v.from} to ${v.to}, one IN and one OUT a day.` : ''} state={state} reload={reload}>
      {msg && <Banner status={msg.tone} title={msg.text} />}
      {v && (
        <>
          <Banner status="info" title={`${inside} of ${v.workers.length} workers inside now`} description="Scan each worker’s pass or press IN. If the number of people differs from the roster, hold the group and wait for the host or department approver." />
          <Card className="p-5"><h2 className="mb-2 text-sm font-semibold text-navy">Workers</h2>
            <ul className="flex flex-col gap-2">{v.workers.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-semibold">{w.name} <span className="font-normal text-muted-foreground">{w.idType} ••••{w.last4}</span></span>
                <span className="flex items-center gap-2"><Badge variant={TODAY[w.today][1]}>{TODAY[w.today][0]}</Badge>
                  {w.missingOut && <Badge variant="danger">Missing OUT {w.missingOutDate}</Badge>}
                  {w.missingOut && user?.securitySupervisor && <Button label="Clear (Supervisor)" size="sm" onClick={() => run('clear-missing-out', { workerId: w.id })} />}
                  <Button label="Worker IN" size="sm" isDisabled={w.today !== 'NOT_ENTERED' || w.missingOut} tooltip={w.missingOut ? 'Blocked: no OUT yesterday. A Security Supervisor must clear it. ASSUMPTION (Q13)' : undefined} onClick={() => run('worker-in', { workerId: w.id })} />
                  <Button label="Worker OUT" size="sm" isDisabled={w.today !== 'INSIDE'} onClick={() => run('worker-out', { workerId: w.id })} /></span>
              </li>))}</ul></Card>
          <Card className="p-5"><h2 className="mb-2 text-sm font-semibold text-navy">Materials and tools</h2>
            <ul className="flex flex-col gap-2">{v.materials.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{m.name}: approved {m.qty} {m.unit} <span className="text-muted-foreground">{m.returnable ? `returnable by ${m.returnBy}` : `not returned, to ${m.department}`}</span></span>
                <span className="flex items-center gap-2">
                  {m.status === 'HELD' && <Badge variant="warning">Held: quantity differs</Badge>}
                  <input type="number" min={0} aria-label={`Actual quantity of ${m.name}`} value={actual[m.id] ?? m.actualQty ?? m.qty} onChange={(e) => setActual({ ...actual, [m.id]: Number(e.target.value) })} className="h-9 w-20 rounded-lg border border-border bg-card px-2" />
                  <Button label="Goods IN" size="sm" onClick={() => run('goods-in', { materialId: m.id, actualQty: actual[m.id] ?? m.qty })} /></span>
              </li>))}</ul></Card>
        </>
      )}
    </AdminPage>
  )
}
