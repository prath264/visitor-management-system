import { Link } from 'react-router'
import { ArrowRight, UserRound } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'

const STATUS = {
  checked_in: { label: 'Checked In', variant: 'success' },
  checked_out: { label: 'Checked Out', variant: 'info' },
  pending: { label: 'Pending', variant: 'warning' },
}

export function RecentActivity({ items }) {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Recent Visitor Activity</CardTitle>
        <Link to="/reception/log" className="flex items-center gap-1 text-sm font-semibold text-primary-text hover:underline">
          View All <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </CardHeader>
      <ul className="divide-y divide-border px-5 pb-3">
        {items.map((v) => {
          const s = STATUS[v.status]
          return (
            <li key={v.id} className="grid grid-cols-[auto_1fr_auto] sm:grid-cols-[auto_1fr_auto_auto] items-center gap-3 py-2.5">
              <span className="flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <UserRound className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{v.name}</p>
                <p className="truncate text-xs text-muted-foreground">{v.purpose}</p>
              </div>
              <time className="hidden text-sm text-muted-foreground tabular-nums sm:block">{v.time}</time>
              <Badge variant={s.variant} className="w-28 justify-center">{s.label}</Badge>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
