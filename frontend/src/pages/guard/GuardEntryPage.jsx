import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { addCallNote, decideEntry, lookupVisit } from '@/api/guardApi'
import { useLoad, stamp } from '@/pages/admin/useLoad'
import { AdminPage } from '@/pages/admin/shared'

const IDENT = [['PASS', 'Pass'], ['FAIL', 'Fail'], ['MANUAL_REVIEW', 'Manual review']]
const CODES = ['Identity mismatch', 'Goods not on approved list', 'Outside time window', 'Host unreachable', 'Other']

export function GoodsSteppers({ goods, qty, setQty }) {
  if (!goods.length) return <p className="text-sm text-muted-foreground">No goods declared.</p>
  return goods.map((g, i) => (
    <div key={g.name} className="flex items-center justify-between gap-3 rounded-xl bg-muted p-3">
      <span className="font-semibold">{g.name} <span className="font-normal text-muted-foreground">(declared {g.qty})</span></span>
      <span className="flex items-center gap-2">
        <button type="button" aria-label={`Less ${g.name}`} className="size-12 rounded-xl border border-border bg-card text-2xl" onClick={() => setQty({ ...qty, [i]: Math.max(0, (qty[i] ?? g.qty) - 1) })}>−</button>
        <span className="w-8 text-center text-xl font-bold" aria-live="polite">{qty[i] ?? g.qty}</span>
        <button type="button" aria-label={`More ${g.name}`} className="size-12 rounded-xl border border-border bg-card text-2xl" onClick={() => setQty({ ...qty, [i]: (qty[i] ?? g.qty) + 1 })}>+</button>
      </span>
    </div>
  ))
}

/** G3. Check the visitor and decide: Allow IN, Hold or Deny. The guard never approves for the host; a call is only noted (D1). */
export function GuardEntryPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const [state, reload] = useLoad(() => lookupVisit(id), [id])
  const v = state.data?.[0]
  const [ident, setIdent] = useState('')
  const [qty, setQty] = useState({})
  const [code, setCode] = useState('')
  const [remarks, setRemarks] = useState('')
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const needsReason = (d) => d !== 'ALLOW'

  async function decide(decision) {
    if (needsReason(decision) && !code) { setMsg({ tone: 'error', text: 'Choose a reason code first.' }); return }
    setBusy(true)
    try {
      await decideEntry(v, { decision, identityCheck: ident, code, remarks, quantities: v.goods.map((g, i) => qty[i] ?? g.qty) })
      nav('/guard/scan')
    } catch (e) { setMsg({ tone: 'error', text: e.message }) }
    setBusy(false)
  }
  async function saveNote() { if (!note.trim()) return; await addCallNote(v, note.trim()); setNote(''); reload() }

  return (
    <AdminPage title={v?.visitorName ?? 'Visitor'} subtitle={v ? `${v.company} · ${v.id}` : ''} state={state} reload={reload}>
      {v && (
        <>
          {msg && <Banner status={msg.tone} title={msg.text} />}
          <Card className="flex flex-col gap-1 p-4 text-base">
            <div className="flex items-center justify-between"><p className="font-semibold">Host: {v.host?.name} ({v.host?.department})</p><Badge variant={v.status === 'APPROVED' ? 'success' : 'warning'}>{v.status.replace('_', ' ')}</Badge></div>
            <p>Window: {v.date} {v.startTime}–{v.endTime}</p><p>Purpose: {v.purpose}</p>
            {v.status !== 'APPROVED' && <p className="font-semibold text-destructive">Not approved. Do not allow in unless the host approves.</p>}
          </Card>
          <section className="flex flex-col gap-2"><h2 className="text-lg font-bold">Identity check</h2>
            <div className="grid grid-cols-3 gap-2">{IDENT.map(([k, l]) => <button key={k} type="button" aria-pressed={ident === k} onClick={() => setIdent(k)} className={`h-14 rounded-xl border-2 text-base font-bold ${ident === k ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card'}`}>{l}</button>)}</div></section>
          <section className="flex flex-col gap-2"><h2 className="text-lg font-bold">Goods</h2><GoodsSteppers goods={v.goods} qty={qty} setQty={setQty} /></section>
          <section className="flex flex-col gap-2"><h2 className="text-lg font-bold">Reason (for Hold or Deny)</h2>
            <select aria-label="Reason code" value={code} onChange={(e) => setCode(e.target.value)} className="h-14 rounded-xl border border-border bg-card px-3 text-lg"><option value="">Reason code</option>{CODES.map((c) => <option key={c}>{c}</option>)}</select>
            <textarea aria-label="Remarks" rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Remarks" className="rounded-xl border border-border bg-card p-3" /></section>
          <section className="flex flex-col gap-2"><h2 className="text-lg font-bold">Call note</h2><p className="text-sm text-muted-foreground">Writing a call here does not approve the visit. Only the host can approve.</p>
            {v.notes.map((n, i) => <p key={i} className="rounded bg-muted px-3 py-1.5 text-sm">{stamp(n.at)}: {n.text}</p>)}
            <div className="flex gap-2"><input aria-label="Call note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Called host, no answer" className="h-12 flex-1 rounded-xl border border-border bg-card px-3" /><Button label="Add" onClick={saveNote} /></div></section>
          <div className="grid grid-cols-3 gap-2">
            <Button label="Allow IN" variant="primary" size="lg" isDisabled={busy || !ident || ident === 'FAIL' || v.status !== 'APPROVED'} onClick={() => decide('ALLOW')} />
            <Button label="Hold" size="lg" isDisabled={busy || !ident} onClick={() => decide('HOLD')} />
            <Button label="Deny" variant="danger" size="lg" isDisabled={busy || !ident} onClick={() => decide('DENY')} />
          </div>
          {ident === 'MANUAL_REVIEW' && <p className="text-sm text-muted-foreground">Manual review means Hold. A Security Supervisor releases it.</p>}
        </>
      )}
    </AdminPage>
  )
}
