import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { useAuth } from '@/auth/AuthContext'
import { holdAction, listHolds } from '@/api/opsApi'
import { AdminPage } from '@/pages/admin/shared'
import { stamp, useLoad } from '@/pages/admin/useLoad'

/**
 * S5. Holds and exceptions. Decided rules: an identity hold is released only by a Security Supervisor;
 * a goods hold is released only after the host or department approval is recorded here.
 */
export function ExceptionsPage() {
  const { user } = useAuth()
  const [state, reload] = useLoad(listHolds)
  const [notes, setNotes] = useState({})
  const [msg, setMsg] = useState(null)

  async function act(id, action, body) {
    try { await holdAction(id, action, body); setNotes((n) => ({ ...n, [id]: '' })); setMsg(null); reload() } catch (e) { setMsg({ tone: 'error', text: e.message }) }
  }

  return (
    <AdminPage title="Holds and exceptions" subtitle="Visitors and goods held at your gates. Security cannot approve for a host." state={state} reload={reload}>
      {msg && <Banner status={msg.tone} title={msg.text} isDismissable />}
      {(state.data ?? []).length === 0 && <Card className="p-6 text-center text-sm text-muted-foreground">No open holds.</Card>}
      {(state.data ?? []).map((h) => {
        const identity = h.kind !== 'GOODS' // identity and missing-OUT holds are released by a Security Supervisor only
        const canRelease = identity ? !!user?.securitySupervisor : h.approvalRecorded
        return (
          <Card key={h.id} className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="font-semibold">{h.visitor} <span className="text-xs font-normal text-muted-foreground">{h.visitId} · held since {stamp(h.raisedAt)}</span></p><p className="text-sm text-muted-foreground">{h.reason}</p></div>
              <Badge variant={identity ? 'danger' : 'warning'}>{h.kind === 'MISSING_OUT' ? 'Missing OUT' : identity ? 'Identity hold' : 'Goods hold'}</Badge>
            </div>
            {h.notes.map((n, i) => <p key={i} className="rounded bg-muted px-3 py-1.5 text-xs">{stamp(n.at)}: {n.text}</p>)}
            <div className="flex flex-wrap items-center gap-2">
              <input value={notes[h.id] ?? ''} onChange={(e) => setNotes({ ...notes, [h.id]: e.target.value })} placeholder="Add a note (e.g. call with host)" aria-label="Note" className="h-9 min-w-48 flex-1 rounded-lg border border-border bg-card px-3 text-sm" />
              <Button label="Add note" size="sm" isDisabled={!(notes[h.id] ?? '').trim()} onClick={() => act(h.id, 'note', { text: notes[h.id].trim() })} />
              {!identity && !h.approvalRecorded && <Button label="Record host / department approval" size="sm" onClick={() => act(h.id, 'record-approval')} />}
              <Button label="Release hold" size="sm" variant="primary" isDisabled={!canRelease} tooltip={canRelease ? undefined : identity ? 'Only a Security Supervisor can release this hold' : 'Record the host or department approval first'} onClick={() => act(h.id, 'release')} />
            </div>
          </Card>
        )
      })}
    </AdminPage>
  )
}
