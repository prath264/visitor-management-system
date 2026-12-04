import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { createGateGoods, gateGoodsAction, listGateGoods } from '@/api/requestsApi'
import { AdminPage } from '@/pages/admin/shared'
import { stamp, useLoad } from '@/pages/admin/useLoad'
import { inputClass } from '@/pages/host/components/Common'

const TABS = [['receive', 'Receive'], ['waiting', 'Awaiting collection'], ['handover', 'Hand over'], ['problems', 'Problems']]
const ageMin = (iso) => Math.round((Date.now() - new Date(iso).getTime()) / 60_000)

/**
 * S4. Goods at the gate. Receive, hold until collected, hand over, and report problems.
 * ASSUMPTION (Q10): Security can receive goods with no request in advance ("Receive unplanned goods").
 */
export function GateGoodsPage() {
  const [state, reload] = useLoad(listGateGoods)
  const [tab, setTab] = useState('receive')
  const [qty, setQty] = useState({})
  const [receiver, setReceiver] = useState({})
  const [adhoc, setAdhoc] = useState({ company: '', deliverToLabel: '', itemName: '', qty: 1 })
  const [msg, setMsg] = useState(null)
  const rows = state.data ?? []

  async function run(fn) { try { await fn(); setMsg(null); reload() } catch (e) { setMsg({ tone: 'error', text: e.message }) } }
  const list = { receive: rows.filter((g) => g.status === 'EXPECTED'), waiting: rows.filter((g) => g.status === 'RECEIVED'), handover: rows.filter((g) => g.status === 'RECEIVED' || g.status === 'ACK'), problems: rows.filter((g) => g.status === 'PROBLEM') }[tab]

  return (
    <AdminPage title="Goods at the gate" subtitle="Record what arrives, keep it until collected, and hand it over." state={state} reload={reload}>
      {msg && <Banner status={msg.tone} title={msg.text} />}
      <div role="tablist" className="flex flex-wrap gap-2">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === k ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>{l}</button>)}</div>
      {list.length === 0 && <Card className="p-6 text-center text-sm text-muted-foreground">Nothing here.</Card>}
      {list.map((g) => (
        <Card key={g.id} className="flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="font-semibold">{g.company} → {g.deliverTo}</p><p className="text-xs text-muted-foreground">{g.id}{g.awb ? ` · AWB ${g.awb}` : ''}{g.receivedAt ? ` · waiting ${ageMin(g.receivedAt)} min (received ${stamp(g.receivedAt)})` : ''}</p></div>
            <Badge variant={g.status === 'PROBLEM' ? 'danger' : g.status === 'EXPECTED' ? 'info' : 'warning'}>{g.status.replace('_', ' ')}</Badge>
          </div>
          {tab === 'receive' && (
            <>
              {g.items.map((it, i) => (
                <label key={it.name} className="flex items-center gap-3 text-sm">{it.name} (expected {it.qty})
                  <input type="number" min={0} aria-label={`Actual quantity of ${it.name}`} className="h-9 w-24 rounded-lg border border-border bg-card px-2" value={qty[`${g.id}-${i}`] ?? it.qty} onChange={(e) => setQty({ ...qty, [`${g.id}-${i}`]: Number(e.target.value) })} /></label>
              ))}
              <div><Button label="Record received" variant="primary" size="sm" onClick={() => run(() => gateGoodsAction(g.id, 'receive', { quantities: g.items.map((it, i) => qty[`${g.id}-${i}`] ?? it.qty) }))} /></div>
            </>
          )}
          {tab === 'handover' && (
            <div className="flex flex-wrap items-end gap-2">
              <input aria-label="Receiver name" placeholder="Receiver name" value={receiver[g.id] ?? ''} onChange={(e) => setReceiver({ ...receiver, [g.id]: e.target.value })} className="h-9 rounded-lg border border-border bg-card px-3 text-sm" />
              <Button label="Hand over" variant="primary" size="sm" isDisabled={!(receiver[g.id] ?? '').trim()} onClick={() => run(() => gateGoodsAction(g.id, 'handover', { receiver: receiver[g.id].trim(), at: new Date().toISOString() }))} />
            </div>
          )}
          {tab === 'waiting' && <div className="flex gap-2">{['Damaged', 'Unclaimed', 'Disputed'].map((p) => <Button key={p} label={p} size="sm" onClick={() => run(() => gateGoodsAction(g.id, 'problem', { problem: p }))} />)}</div>}
          {tab === 'problems' && g.notes.map((n, i) => <p key={i} className="rounded bg-muted px-3 py-1.5 text-xs">{stamp(n.at)}: {n.text}</p>)}
        </Card>
      ))}
      {tab === 'receive' && (
        <Card className="flex flex-col gap-3 border-dashed p-4">
          <h2 className="text-sm font-semibold text-navy">Receive unplanned goods (no request in advance)</h2>
          <div className="grid gap-2 sm:grid-cols-4">
            <input aria-label="Company" placeholder="Company" className={inputClass} value={adhoc.company} onChange={(e) => setAdhoc({ ...adhoc, company: e.target.value })} />
            <input aria-label="For (employee or department)" placeholder="For (employee or department)" className={inputClass} value={adhoc.deliverToLabel} onChange={(e) => setAdhoc({ ...adhoc, deliverToLabel: e.target.value })} />
            <input aria-label="Item" placeholder="Item" className={inputClass} value={adhoc.itemName} onChange={(e) => setAdhoc({ ...adhoc, itemName: e.target.value })} />
            <input aria-label="Quantity" type="number" min={1} className={inputClass} value={adhoc.qty} onChange={(e) => setAdhoc({ ...adhoc, qty: Number(e.target.value) })} />
          </div>
          <div><Button label="Record goods" size="sm" isDisabled={!adhoc.company.trim() || !adhoc.deliverToLabel.trim() || !adhoc.itemName.trim() || !(adhoc.qty > 0)} onClick={() => run(async () => { await createGateGoods({ company: adhoc.company.trim(), deliverToLabel: adhoc.deliverToLabel.trim(), items: [{ name: adhoc.itemName.trim(), qty: adhoc.qty }] }); setAdhoc({ company: '', deliverToLabel: '', itemName: '', qty: 1 }); setTab('waiting') })} /></div>
        </Card>
      )}
    </AdminPage>
  )
}
