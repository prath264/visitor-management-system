import { CalendarDays, CircleCheck, PackageCheck, PauseCircle, Users } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

const pad = (n) => (n == null ? '--' : String(n).padStart(2, '0'))

export function GateCounters({ summary }) {
  const items = [
    { label: 'Expected Today', value: summary?.expectedToday, icon: CalendarDays, tone: 'bg-[var(--brand-blue)]' },
    { label: 'Inside Now', value: summary?.insideNow, icon: Users, tone: 'bg-[var(--brand-green)]' },
    { label: 'On Hold', value: summary?.onHold, icon: PauseCircle, tone: 'bg-[var(--brand-orange)]' },
    { label: 'Visits with Goods', value: summary?.withGoodsToday, icon: PackageCheck, tone: 'bg-[var(--brand-purple)]' },
    { label: 'Checked Out Today', value: summary?.checkedOutToday, icon: CircleCheck, tone: 'bg-[var(--brand-lime)]' },
  ]
  return (
    <ul aria-label="Today at this gate" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
      {items.map(({ label, value, icon: Icon, tone }) => (
        <li key={label}>
          <Card className={cn('flex h-full items-center gap-3 px-4 py-3 text-navy', tone)}>
            <Icon className="size-8 shrink-0" strokeWidth={1.6} aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold">{label}</p>
              <p className="text-2xl font-bold tabular-nums">{pad(value)}</p>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  )
}
