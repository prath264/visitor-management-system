import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Search, X } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { listRequests } from '@/api/hostApi'
import { usePolling, useOpenRequest, useToast } from './hooks'
import { FilterTabs, PageTitle, Toast, inputClass } from './components/Common'
import { RequestList } from './components/RequestList'
import { RequestDetailPanel } from './components/RequestDetailPanel'

const APPROVAL_TABS = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'all', label: 'All' },
]

const VISIT_TABS = [
  { id: 'all', label: 'All' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'inside', label: 'Inside' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'expired', label: 'Expired' },
  { id: 'no_show', label: 'No-show' },
]

const PAGES = {
  approvals: {
    title: 'My Approvals',
    subtitle: 'Visit requests where you are the approver.',
    tabs: APPROVAL_TABS,
    defaultFilter: 'pending',
    empty: { pending: "You're all caught up. No requests are waiting for you." },
  },
  visits: {
    title: 'My Visitors',
    subtitle: 'Every visit that names you as host: your visit history.',
    tabs: VISIT_TABS,
    defaultFilter: 'all',
    empty: {},
  },
}

/** My Approvals and My Visitors: [Doc] 18. Filters, search by name or Request ID, date range. */
export function HostListPage({ view }) {
  const page = PAGES[view]
  const [params, setParams] = useSearchParams()
  const filter = page.tabs.some((t) => t.id === params.get('filter')) ? params.get('filter') : page.defaultFilter
  const [q, setQ] = useState('')
  const [range, setRange] = useState({ from: '', to: '' })
  const { openId, open, close } = useOpenRequest()
  const [toast, setToast] = useToast()

  const list = usePolling(() => listRequests({ view, filter, q, ...range }), [view, filter, q, range.from, range.to])

  const setFilter = (id) =>
    setParams((p) => { const n = new URLSearchParams(p); n.set('filter', id); return n })

  const hasFilters = q || range.from || range.to

  return (
    <>
      <PageTitle title={page.title} subtitle={page.subtitle} />

      <Card className="p-4 md:p-5">
        <div className="mb-4 space-y-3">
          <FilterTabs label={`${page.title} filter`} options={page.tabs} value={filter} onChange={setFilter} />
          <div className="flex flex-col gap-3 md:flex-row md:items-end">
            <label className="relative flex-1">
              <span className="sr-only">Search by visitor name, company or Request ID</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search name, company or Request ID"
                className={`${inputClass} pl-9`}
              />
            </label>
            <div className="grid grid-cols-2 gap-3 md:flex">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-muted-foreground">From</span>
                <input type="date" value={range.from} max={range.to || undefined} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} className={inputClass} />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-muted-foreground">To</span>
                <input type="date" value={range.to} min={range.from || undefined} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} className={inputClass} />
              </label>
            </div>
            {hasFilters && (
              <button
                type="button"
                onClick={() => { setQ(''); setRange({ from: '', to: '' }) }}
                className="inline-flex h-10 items-center gap-1 self-start rounded-lg px-3 text-sm font-semibold text-primary-text hover:bg-primary-soft md:self-end"
              >
                <X className="size-4" aria-hidden="true" /> Clear
              </button>
            )}
          </div>
        </div>

        <RequestList
          items={list.data}
          loading={list.loading}
          onOpen={open}
          showWaiting={view === 'approvals'}
          emptyText={hasFilters ? 'No requests match your search.' : page.empty[filter] ?? 'No requests here.'}
        />
      </Card>

      {openId && (
        <RequestDetailPanel
          id={openId}
          onClose={close}
          onChanged={(message) => { setToast(message); list.reload() }}
        />
      )}
      <Toast message={toast} onDismiss={() => setToast(null)} />
    </>
  )
}
