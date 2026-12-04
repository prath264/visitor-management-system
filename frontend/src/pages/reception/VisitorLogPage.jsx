import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { AstryxProvider } from '@/components/astryx/AstryxProvider'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { listLog } from '@/api/receptionApi'
import { STATUS, formatDay, formatStamp, formatTime } from '@/pages/host/lib'
import { inputClass } from '@/pages/host/components/Common'

const STATUS_FILTERS = [
  ['', 'All'],
  ['PENDING_HOST_APPROVAL', 'Waiting for host'],
  ['APPROVED', 'Approved'],
  ['CHECKED_IN', 'Inside'],
  ['CHECKED_OUT', 'Completed'],
  ['REJECTED', 'Rejected'],
  ['CANCELLED', 'Cancelled'],
  ['NO_SHOW', 'No-show'],
]
const PAGE_SIZE = 25

/** S7. Visitor log: every visit at my locations, searchable by name, mobile, company or Request ID. */
export function VisitorLogPage() {
  const [filters, setFilters] = useState({ q: '', date: '', status: '' })
  const [page, setPage] = useState(1)
  const [data, setData] = useState({ phase: 'loading', rows: [], total: 0, error: '' })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let live = true
    const timer = setTimeout(() => {
      setData((d) => ({ ...d, phase: 'loading' }))
      listLog({ q: filters.q, date: filters.date, status: filters.status ? [filters.status] : [], page, pageSize: PAGE_SIZE })
        .then((r) => live && setData({ phase: 'ready', rows: r.items, total: r.total, error: '' }))
        .catch((e) => live && setData({ phase: 'error', rows: [], total: 0, error: e.message }))
    }, filters.q ? 300 : 0)
    return () => { live = false; clearTimeout(timer) }
  }, [filters, page, tick])

  const set = (key) => (e) => { setPage(1); setFilters((f) => ({ ...f, [key]: e.target.value })) }
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE))

  return (
    <AstryxProvider>
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy">Visitor log</h1>
          <p className="text-sm text-muted-foreground">Every visit at your locations. Mobile numbers and ID numbers are shown masked.</p>
        </div>

        <Card className="flex flex-wrap items-end gap-3 p-4">
          <label className="relative flex min-w-56 flex-1 flex-col gap-1 text-xs font-semibold text-muted-foreground">
            Search
            <Search className="pointer-events-none absolute bottom-2.5 left-3 size-4" aria-hidden="true" />
            <input className={`${inputClass} pl-9`} placeholder="Name, mobile, company or request ID" value={filters.q} onChange={set('q')} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
            Date
            <input type="date" className={inputClass} value={filters.date} onChange={set('date')} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
            Status
            <select className={inputClass} value={filters.status} onChange={set('status')}>
              {STATUS_FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </Card>

        {data.phase === 'error' && (
          <Banner status="error" title="We could not load the log" description={data.error}
            endContent={<Button label="Try again" onClick={() => setTick((t) => t + 1)} />} />
        )}

        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-border text-xs text-muted-foreground">
              <tr>
                <th className="p-3">Visitor</th><th className="p-3">Host</th><th className="p-3">When</th>
                <th className="p-3">Gate times</th><th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.phase === 'loading' && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">Loading…</td></tr>}
              {data.phase === 'ready' && data.rows.length === 0 && (
                <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">No visits match these filters.</td></tr>
              )}
              {data.phase === 'ready' && data.rows.map((r) => (
                <tr key={r.id} className="border-b border-border last:border-0">
                  <td className="p-3">
                    <p className="font-semibold">{r.visitorName}</p>
                    <p className="text-xs text-muted-foreground">{r.company ? `${r.company} · ` : ''}{r.id}</p>
                  </td>
                  <td className="p-3">{r.host.name}<p className="text-xs text-muted-foreground">{r.host.department}</p></td>
                  <td className="p-3">{formatDay(r.date)}<p className="text-xs text-muted-foreground">{formatTime(r.startTime)} – {formatTime(r.endTime)}</p></td>
                  <td className="p-3 text-xs">
                    {r.checkedInAt ? <>In {formatStamp(r.checkedInAt)}</> : <span className="text-muted-foreground">Not in yet</span>}
                    {r.checkedOutAt && <p>Out {formatStamp(r.checkedOutAt)}</p>}
                  </td>
                  <td className="p-3"><Badge variant={STATUS[r.status]?.variant ?? 'muted'}>{STATUS[r.status]?.label ?? r.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{data.total} visit{data.total === 1 ? '' : 's'}</span>
          <div className="flex items-center gap-2">
            <Button label="Previous" size="sm" isDisabled={page <= 1} onClick={() => setPage((p) => p - 1)} />
            <span>Page {page} of {pages}</span>
            <Button label="Next" size="sm" isDisabled={page >= pages} onClick={() => setPage((p) => p + 1)} />
          </div>
        </div>
      </div>
    </AstryxProvider>
  )
}
