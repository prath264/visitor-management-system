import { CalendarDays, CircleCheck, ClipboardList, Clock3, Users } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

const pad = (n) => String(n).padStart(2, '0')

export function StatCards({ stats }) {
  const items = [
    { label: 'Expected Today', value: pad(stats.expectedToday), icon: CalendarDays, tone: 'text-primary' },
    { label: 'Currently Inside', value: pad(stats.currentlyInside), icon: Users, tone: 'text-info' },
    { label: 'Pending Approvals', value: pad(stats.pendingApprovals), icon: Clock3, tone: 'text-warning' },
    { label: 'Completed Today', value: pad(stats.completedToday), icon: CircleCheck, tone: 'text-success' },
    { label: 'Total Visits', sub: '(This Month)', value: stats.totalThisMonth, icon: ClipboardList, tone: 'text-primary' },
  ]

  return (
    <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
      {items.map(({ label, sub, value, icon: Icon, tone }) => (
        <li key={label}>
          <Card className="flex h-full items-center gap-3 px-4 py-3">
            <Icon className={cn('size-8 shrink-0', tone)} strokeWidth={1.6} aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-foreground">
                {label} {sub && <span className="block text-muted-foreground">{sub}</span>}
              </p>
              <p className={cn('text-2xl font-bold tabular-nums', tone === 'text-primary' ? 'text-navy' : tone)}>{value}</p>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  )
}
