import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Card } from '@/components/ui/card'
import { listInside, recordExit } from '@/api/guardApi'
import { useLoad, stamp } from '@/pages/admin/useLoad'
import { AdminPage } from '@/pages/admin/shared'
import { GoodsSteppers } from './GuardEntryPage'

/** G4. Record OUT and reconcile goods (what came in vs what leaves). Pick from visitors inside, or open by id. */
export function GuardExitPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const [state, reload] = useLoad(listInside)
  const [qty, setQty] = useState({})
  const [remarks, setRemarks] = useState('')
  const [msg, setMsg] = useState(null)
  const rows = state.data ?? []
  const v = id ? rows.find((r) => r.id === id) : null

  async function out() {
    try { await recordExit(v, { quantities: v.goods.map((g, i) => qty[i] ?? g.qty), remarks }); nav('/guard/exit') ; reload() } catch (e) { setMsg({ tone: 'error', text: e.message }) }
  }
  return (
    <AdminPage title={v ? `Exit: ${v.visitorName}` : 'Record exit'} subtitle={v ? v.id : 'Choose who is leaving.'} state={state} reload={reload}>
      {msg && <Banner status={msg.tone} title={msg.text} />}
      {!v && rows.length === 0 && <Card className="p-6 text-center text-muted-foreground">Nobody is inside right now.</Card>}
      {!v && rows.map((r) => <button key={r.id} type="button" onClick={() => nav(`/guard/exit/${r.id}`)} className="rounded-2xl bg-muted/60 p-4 text-left"><p className="text-xl font-bold">{r.visitorName}</p><p className="text-sm text-muted-foreground">{r.company} · in since {r.checkedInAt ? stamp(r.checkedInAt) : '—'}</p></button>)}
      {id && !v && state.phase === 'ready' && <Banner status="warning" title="That visitor is not inside." />}
      {v && (
        <>
          <section className="flex flex-col gap-2"><h2 className="text-lg font-bold">Goods leaving</h2><p className="text-sm text-muted-foreground">Set the count leaving with the visitor. Any difference from what came in is recorded.</p><GoodsSteppers goods={v.goods} qty={qty} setQty={setQty} /></section>
          <textarea aria-label="Remarks" rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Remarks" className="rounded-xl border border-border bg-card p-3" />
          <Button label="Record OUT" variant="primary" size="lg" onClick={out} />
        </>
      )}
    </AdminPage>
  )
}
