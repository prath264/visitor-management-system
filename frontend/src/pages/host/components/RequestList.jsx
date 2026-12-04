import { ChevronRight, Clock3, Inbox } from 'lucide-react'
import { formatDay, formatTime, formatWaiting } from '../lib'
import { StatusBadge, VisitorPhoto } from './Common'

/**
 * A list of requests. Each row shows only name, company, purpose, when and status;
 * everything else is in the detail panel. Desktop: a table. Phone: cards.
 */
export function RequestList({ items, onOpen, loading, emptyText = 'Nothing here.', showWaiting = false }) {
  if (!items) return <ListSkeleton />
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-center text-muted-foreground">
        <Inbox className="size-8" aria-hidden="true" />
        <p className="text-sm">{emptyText}</p>
      </div>
    )
  }

  return (
    <div aria-busy={loading || undefined} className={loading ? 'opacity-60 transition-opacity' : undefined}>
      {/* Desktop and tablet */}
      <table className="hidden w-full text-left text-sm md:table">
        <thead className="border-b border-border text-xs text-muted-foreground uppercase">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">Visitor</th>
            <th scope="col" className="px-4 py-3 font-semibold">Purpose</th>
            <th scope="col" className="px-4 py-3 font-semibold">When</th>
            <th scope="col" className="px-4 py-3 font-semibold">Status</th>
            <th scope="col" className="px-4 py-3"><span className="sr-only">Open</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((r) => (
            <tr key={r.id} onClick={() => onOpen(r.id)} className="cursor-pointer hover:bg-muted/60">
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <VisitorPhoto visitor={r.visitor} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{r.visitor.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{r.visitor.company} · {r.id}</p>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3"><p className="line-clamp-2">{r.purpose}</p></td>
              <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                {formatDay(r.date)}
                <span className="block text-xs text-muted-foreground">{formatTime(r.from)} – {formatTime(r.to)}</span>
              </td>
              <td className="w-44 px-4 py-3">
                <StatusBadge status={r.status} overdue={r.isOverdue} />
                {showWaiting && <Waiting r={r} />}
              </td>
              <td className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onOpen(r.id) }}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-primary-text hover:bg-primary-soft"
                >
                  {r.status === 'PENDING_HOST_APPROVAL' ? 'Review' : 'View'} <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Phone */}
      <ul className="space-y-3 md:hidden">
        {items.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onOpen(r.id)}
              className="flex w-full items-start gap-3 rounded-xl bg-muted/60 p-4 text-left active:bg-muted"
            >
              <VisitorPhoto visitor={r.visitor} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{r.visitor.name}</p>
                  <StatusBadge status={r.status} overdue={r.isOverdue} className="shrink-0" />
                </div>
                <p className="text-xs text-muted-foreground">{r.visitor.company}</p>
                <p className="mt-2 text-sm">{r.purpose}</p>
                <p className="mt-1 text-sm text-muted-foreground tabular-nums">
                  {formatDay(r.date)}, {formatTime(r.from)} – {formatTime(r.to)}
                </p>
                {showWaiting && <Waiting r={r} />}
              </div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Waiting({ r }) {
  if (r.status !== 'PENDING_HOST_APPROVAL') return null
  return (
    <p className={`mt-1.5 text-xs ${r.needsFollowUp ? 'font-semibold text-danger' : 'text-muted-foreground'}`}>
      <span className="flex items-center gap-1 whitespace-nowrap">
        <Clock3 className="size-3.5 shrink-0" aria-hidden="true" /> Waiting {formatWaiting(r.waitingMin)}
      </span>
      {r.needsFollowUp && <span className="block whitespace-nowrap">Reception will follow up</span>}
    </p>
  )
}

function ListSkeleton() {
  return (
    <ul className="space-y-3" aria-label="Loading">
      {[0, 1, 2].map((i) => (
        <li key={i} className="h-16 animate-pulse rounded-xl bg-muted" />
      ))}
    </ul>
  )
}
