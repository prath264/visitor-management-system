import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { listLog } from '@/api/receptionApi'
import { AdminPage } from '@/pages/admin/shared'
import { STATUS, formatDay, formatTime } from '@/pages/host/lib'

/**
 * X1. Global search for Security (own locations) and Admin. Request ID, name, mobile, company.
 * Results are limited by role and location on the backend. Searches of personal data are audited there.
 * ASSUMPTION: host and vehicle-number search and smart (pgvector) search wait for backend support (Phase 2/3).
 */
export function SearchPage() {
  const [q, setQ] = useState('')
  const [state, setState] = useState({ phase: 'idle', rows: [], error: '' })
  useEffect(() => {
    if (q.trim().length < 3) return undefined
    let live = true
    const t = setTimeout(() => {
      setState((s) => ({ ...s, phase: 'loading' }))
      listLog({ q, pageSize: 50 }).then((r) => live && setState({ phase: 'ready', rows: r.items, error: '' })).catch((e) => live && setState({ phase: 'error', rows: [], error: e.message }))
    }, 300)
    return () => { live = false; clearTimeout(t) }
  }, [q])
  const shown = q.trim().length >= 3 ? state : { phase: 'idle', rows: [], error: '' }
  return (
    <AdminPage title="Search" subtitle="Find a visit or person by Request ID, name, mobile or company." state={{ phase: 'ready', demo: false }}>
      <label className="relative block max-w-xl">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type at least 3 characters" aria-label="Search" className="h-11 w-full rounded-lg border border-border bg-card pl-9 text-sm" />
      </label>
      {shown.phase === 'loading' && <p className="text-sm text-muted-foreground">Searching…</p>}
      {shown.phase === 'error' && <p className="text-sm text-danger">{shown.error}</p>}
      {shown.phase === 'ready' && shown.rows.length === 0 && <Card className="p-6 text-center text-sm text-muted-foreground">No match.</Card>}
      {shown.phase === 'ready' && shown.rows.map((r) => (
        <Card key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
          <div><p className="font-semibold">{r.visitorName}</p><p className="text-xs text-muted-foreground">{r.company ? `${r.company} · ` : ''}{r.id} · host {r.host.name}</p></div>
          <div className="text-right text-sm">{formatDay(r.date)}, {formatTime(r.startTime)}<div><Badge variant={STATUS[r.status]?.variant ?? 'muted'}>{STATUS[r.status]?.label ?? r.status}</Badge></div></div>
        </Card>
      ))}
    </AdminPage>
  )
}
