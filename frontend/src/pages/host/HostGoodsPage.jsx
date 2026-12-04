import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { hostGoodsAction, listHostGoods } from '@/api/requestsApi'
import { AdminPage } from '@/pages/admin/shared'
import { stamp, useLoad } from '@/pages/admin/useLoad'

const PROBLEMS = ['Damaged', 'Wrong items', 'Not mine']

/** H6. Goods waiting for me, left at the gate for me or my department. */
export function HostGoodsPage() {
  const [state, reload] = useLoad(listHostGoods)
  const [form, setForm] = useState({})
  const [msg, setMsg] = useState(null)
  async function act(id, action, body) {
    try { await hostGoodsAction(id, action, body); setMsg(null); reload() } catch (e) { setMsg({ tone: 'error', text: e.message }) }
  }
  return (
    <AdminPage title="Goods waiting for me" subtitle="Goods left at the Security gate for you or your department." state={state} reload={reload}>
      {msg && <Banner status={msg.tone} title={msg.text} />}
      {(state.data ?? []).length === 0 && <Card className="p-6 text-center text-sm text-muted-foreground">Nothing is waiting for you.</Card>}
      {(state.data ?? []).map((g) => {
        const f = form[g.id] ?? { name: '', remarks: '' }
        const set = (p) => setForm({ ...form, [g.id]: { ...f, ...p } })
        return (
          <Card key={g.id} className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="font-semibold">{g.company} {g.awb && <span className="text-xs font-normal text-muted-foreground">AWB {g.awb}</span>}</p><p className="text-xs text-muted-foreground">{g.id} · {g.gate} · received {g.receivedAt ? stamp(g.receivedAt) : '–'}</p></div>
              <Badge variant={g.status === 'RECEIVED' ? 'warning' : g.status === 'ACK' ? 'success' : 'danger'}>{g.status === 'RECEIVED' ? 'Waiting' : g.status === 'ACK' ? 'Acknowledged' : 'Problem reported'}</Badge>
            </div>
            <ul className="text-sm">{g.items.map((i) => <li key={i.name}>{i.name}: {i.receivedQty} received of {i.qty} expected</li>)}</ul>
            {g.status === 'RECEIVED' && (
              <div className="flex flex-wrap items-end gap-2">
                <input aria-label="Your name" placeholder="Your name" value={f.name} onChange={(e) => set({ name: e.target.value })} className="h-9 rounded-lg border border-border bg-card px-3 text-sm" />
                <input aria-label="Remarks" placeholder="Remarks (optional)" value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} className="h-9 min-w-40 flex-1 rounded-lg border border-border bg-card px-3 text-sm" />
                <Button label="Acknowledge receipt" variant="primary" size="sm" isDisabled={!f.name.trim()} onClick={() => act(g.id, 'acknowledge', { receiver: f.name.trim(), remarks: f.remarks, at: new Date().toISOString() })} />
                {PROBLEMS.map((p) => <Button key={p} label={p} size="sm" onClick={() => act(g.id, 'problem', { problem: p })} />)}
              </div>
            )}
          </Card>
        )
      })}
    </AdminPage>
  )
}
