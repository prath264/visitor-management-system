import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { lookupVisit } from '@/api/guardApi'
import { parseScan } from './device'

const TONE = { APPROVED: ['bg-success/15 border-success', 'Approved. Check and let in.'], CHECKED_IN: ['bg-info/15 border-info', 'Already inside. Use Exit to record out.'], ON_HOLD: ['bg-warning/15 border-warning', 'On hold. See Inside, Holds.'] }

/** G2. Scan the pass (fixed USB scanner types into the box; camera is a later phase) or look up manually. */
export function GuardScanPage() {
  const nav = useNavigate()
  const box = useRef(null)
  const [q, setQ] = useState('')
  const [res, setRes] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function search(e) {
    e?.preventDefault()
    const term = parseScan(q)
    if (!term) return
    setBusy(true); setErr('')
    try { const r = await lookupVisit(term); setRes({ rows: r.data, demo: r.demo, term }) } catch (x) { setErr(x.message) }
    setBusy(false); setQ(''); box.current?.focus()
  }
  const rows = res?.rows ?? []
  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={search} className="flex flex-col gap-3">
        <label className="text-lg font-bold" htmlFor="scan">Scan pass, or type Request ID / last 4 digits of mobile</label>
        <input id="scan" ref={box} autoFocus autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Scan here" className="h-16 rounded-xl border-2 border-primary bg-card px-4 text-xl" />
        <Button type="submit" label={busy ? 'Looking up…' : 'Look up'} variant="primary" size="lg" isDisabled={busy || !q.trim()} />
      </form>
      {err && <Banner status="error" title={err} />}
      {res?.demo && <Banner status="info" title="Demo data. Gate lookups are not connected to the server yet." />}
      {res && rows.length === 0 && <div className="rounded-2xl border-2 border-destructive bg-destructive/10 p-6 text-center"><p className="text-2xl font-bold">No pass found</p><p className="text-sm">Nothing matches "{res.term}". Do not let in. Ask the visitor to contact their host or reception.</p></div>}
      {rows.map((v) => {
        const [cls, hint] = TONE[v.status] ?? ['bg-destructive/10 border-destructive', `Status ${v.status}. Do not let in.`]
        return (
          <button key={v.id} type="button" onClick={() => nav(`/guard/visit/${v.id}`)} className={`rounded-2xl border-2 p-5 text-left ${cls}`}>
            <p className="text-2xl font-bold">{v.visitorName}</p>
            <p>{v.company} · host {v.host?.name}</p>
            <p className="mt-1 text-sm font-semibold">{v.id} · {v.status.replace('_', ' ')}</p>
            <p className="text-sm">{hint}</p>
          </button>
        )
      })}
    </div>
  )
}
