import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Card } from '@/components/ui/card'
import { useAuth } from '@/auth/AuthContext'
import { listHolds, listInside, releaseHold } from '@/api/guardApi'
import { useLoad, stamp } from '@/pages/admin/useLoad'
import { AdminPage } from '@/pages/admin/shared'

/** G5. Inside now, and Holds. A Security Supervisor releases identity holds; goods holds need host/department OK noted by Security. */
export function GuardInsidePage() {
  const { user } = useAuth()
  const [tab, setTab] = useState('inside')
  const [inside, reloadIn] = useLoad(listInside)
  const [holds, reloadHolds] = useLoad(listHolds)
  const [msg, setMsg] = useState(null)
  const state = tab === 'inside' ? inside : holds
  const rows = state.data ?? []

  async function release(v) { try { await releaseHold(v); setMsg(null); reloadHolds() } catch (e) { setMsg({ tone: 'error', text: e.message }) } }
  return (
    <AdminPage title="Inside now" subtitle={`${inside.data?.length ?? 0} inside · ${holds.data?.length ?? 0} on hold`} state={state} reload={() => { reloadIn(); reloadHolds() }}>
      {msg && <Banner status={msg.tone} title={msg.text} />}
      <div role="tablist" className="grid grid-cols-2 gap-2">{[['inside', 'Inside'], ['holds', 'Holds']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`h-12 rounded-xl text-base font-bold ${tab === k ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>{l}</button>)}</div>
      {rows.length === 0 && <Card className="p-6 text-center text-muted-foreground">Nothing here.</Card>}
      {rows.map((v) => (
        <Card key={v.id} className="flex flex-col gap-2 p-4">
          <p className="text-xl font-bold">{v.visitorName}</p>
          <p className="text-sm text-muted-foreground">{v.company} · host {v.host?.name} · {v.id}{v.checkedInAt ? ` · in ${stamp(v.checkedInAt)}` : ''}</p>
          {tab === 'holds' && (
            <>
              <p className="text-sm font-semibold">{v.holdKind === 'GOODS' ? 'Goods hold' : v.holdKind === 'MISSING_OUT' ? 'Missing OUT' : 'Identity hold'}: {v.holdReason}</p>
              {v.holdKind === 'GOODS'
                ? <p className="text-sm">Needs the host or department OK. Add it as a call note on the visit, then allow in from Scan.</p>
                : user?.securitySupervisor ? <Button label="Release hold" variant="primary" size="lg" onClick={() => release(v)} /> : <p className="text-sm font-semibold text-warning">Waiting for supervisor</p>}
            </>
          )}
        </Card>
      ))}
    </AdminPage>
  )
}
