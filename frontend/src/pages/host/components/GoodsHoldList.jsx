import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { decideGoodsHold, listGoodsHolds } from '@/api/requestsApi'
import { stamp, useLoad } from '@/pages/admin/useLoad'

/**
 * Held goods waiting for the host or department approver (D7, Q12): "Approve release" or "Keep on hold", with remarks.
 * Used on the host request detail (H4, filtered to one visit) and on the department page (H8, all).
 */
export function GoodsHoldList({ visitId }) {
  const [state, reload] = useLoad(listGoodsHolds)
  const [remarks, setRemarks] = useState({})
  const [msg, setMsg] = useState(null)
  const rows = (state.data ?? []).filter((h) => !visitId || h.visitId === visitId)
  if (state.phase !== 'ready' || rows.length === 0) return null

  async function decide(h, decision) {
    try { await decideGoodsHold(h.id, decision, (remarks[h.id] ?? '').trim()); setMsg(null); reload() } catch (e) { setMsg({ tone: 'error', text: e.message }) }
  }
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-navy">Goods on hold{state.demo ? ' (demo data)' : ''}</h3>
      {msg && <Banner status={msg.tone} title={msg.text} />}
      {rows.map((h) => (
        <Card key={h.id} className="flex flex-col gap-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">{h.visitor} <span className="text-xs font-normal text-muted-foreground">{h.visitId}</span></p>
            <Badge variant={h.status === 'HELD' ? 'warning' : h.status === 'RELEASE_APPROVED' ? 'success' : 'danger'}>{h.status === 'HELD' ? 'Needs your decision' : h.status === 'RELEASE_APPROVED' ? 'Release approved' : 'Kept on hold'}</Badge>
          </div>
          <p className="text-sm">{h.reason}</p>
          <ul className="text-sm">{h.items.map((i) => <li key={i.name}>{i.name}: approved {i.qty}, brought {i.actual}</li>)}</ul>
          {h.notes.map((n, i) => <p key={i} className="rounded bg-muted px-3 py-1.5 text-xs">{stamp(n.at)}: {n.text}</p>)}
          {h.status === 'HELD' && (
            <div className="flex flex-wrap items-center gap-2">
              <input aria-label="Remarks" placeholder="Remarks" value={remarks[h.id] ?? ''} onChange={(e) => setRemarks({ ...remarks, [h.id]: e.target.value })} className="h-9 min-w-40 flex-1 rounded-lg border border-border bg-card px-3 text-sm" />
              <Button label="Approve release" variant="primary" size="sm" onClick={() => decide(h, 'RELEASE')} />
              <Button label="Keep on hold" size="sm" onClick={() => decide(h, 'KEEP')} />
            </div>
          )}
        </Card>
      ))}
    </section>
  )
}
