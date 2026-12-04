import { Link } from 'react-router'
import { AlarmClock, ArrowRight, BellRing, CalendarDays, Clock3, Users } from 'lucide-react'
import { useAuth } from '@/auth/AuthContext'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { getSummary, listRequests } from '@/api/hostApi'
import { cn } from '@/lib/utils'
import { formatTime } from './lib'
import { usePolling, useOpenRequest, useToast } from './hooks'
import { PageTitle, StatusBadge, Toast, VisitorPhoto } from './components/Common'
import { RequestList } from './components/RequestList'
import { RequestDetailPanel } from './components/RequestDetailPanel'

const pad = (n) => String(n).padStart(2, '0')

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/** Host Home: [Doc] 18. Stat cards, "Needs your decision" (oldest first) and today's visitors. */
const FILL = { orange: 'bg-[var(--brand-orange)]', blue: 'bg-[var(--brand-blue)]', green: 'bg-[var(--brand-green)]', red: 'bg-[var(--brand-red)]' }

export function HostHome() {
  const { user } = useAuth()
  const { openId, open, close } = useOpenRequest()
  const [toast, setToast] = useToast()

  const summary = usePolling(getSummary, [])
  const pending = usePolling(() => listRequests({ view: 'approvals', filter: 'pending' }), [])
  const today = usePolling(() => listRequests({ view: 'today' }), [])

  const refreshAll = (message) => {
    setToast(message)
    summary.reload(); pending.reload(); today.reload()
  }

  const s = summary.data
  const stats = [
    { label: 'Pending approvals', value: s?.pending, icon: Clock3, tone: 'orange', to: '/host/approvals' },
    { label: 'Expected today', value: s?.expectedToday, icon: CalendarDays, tone: 'blue', to: '/host/visits?filter=upcoming' },
    { label: 'Inside now', value: s?.insideNow, icon: Users, tone: 'green', to: '/host/visits?filter=inside' },
    { label: 'Overdue / no-show', value: s?.overdueOrNoShow, icon: AlarmClock, tone: 'red', to: '/host/visits?filter=no_show' },
  ]

  return (
    <>
      <PageTitle title={`${greeting()}, ${user.name.split(' ')[0]}`} subtitle="Approve visit requests and see who is coming to meet you.">
        <Link to="/host/settings" className="inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-border bg-card px-3 py-2 text-sm font-semibold hover:bg-muted">
          <BellRing className="size-4 text-primary" aria-hidden="true" /> Alert settings
        </Link>
      </PageTitle>

      <ul className="mb-6 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, tone, to }) => (
          <li key={label}>
            <Link to={to} className="block h-full">
              <Card className={cn('flex h-full items-center gap-3 rounded-[var(--radius-card)] px-4 py-4 text-navy transition-transform hover:-translate-y-0.5', FILL[tone])}>
                <Icon className="size-8 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold">{label}</p>
                  <p className="text-2xl font-bold tabular-nums">
                    {value == null ? '–' : pad(value)}
                  </p>
                </div>
              </Card>
            </Link>
          </li>
        ))}
      </ul>

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card className="rounded-[var(--radius-card)]">
          <CardHeader>
            <CardTitle>Needs your decision</CardTitle>
            <Link to="/host/approvals" className="flex items-center gap-1 text-sm font-semibold text-primary-text hover:underline">
              All approvals <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </CardHeader>
          <div className="px-2 pb-3 md:px-1">
            <RequestList
              items={pending.data}
              loading={pending.loading}
              onOpen={open}
              showWaiting
              emptyText="You're all caught up. No requests are waiting for you."
            />
          </div>
        </Card>

        <Card className="rounded-[var(--radius-card)]">
          <CardHeader>
            <CardTitle>Today's visitors</CardTitle>
            <Link to="/host/visits" className="flex items-center gap-1 text-sm font-semibold text-primary-text hover:underline">
              My visitors <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </CardHeader>
          <TodayTimeline items={today.data} onOpen={open} />
        </Card>
      </div>

      {openId && <RequestDetailPanel id={openId} onClose={close} onChanged={refreshAll} />}
      <Toast message={toast} onDismiss={() => setToast(null)} />
    </>
  )
}

function TodayTimeline({ items, onOpen }) {
  if (!items) return <div className="mx-5 mb-5 h-32 animate-pulse rounded-xl bg-muted" />
  if (items.length === 0) return <p className="px-5 pb-6 text-sm text-muted-foreground">No visitors for you today.</p>
  return (
    <ol className="px-5 pb-4">
      {items.map((r) => (
        <li key={r.id} className="grid grid-cols-[4.5rem_1fr] gap-3">
          <time className="pt-3 text-right text-xs font-semibold text-muted-foreground tabular-nums">{formatTime(r.from)}</time>
          <button
            type="button"
            onClick={() => onOpen(r.id)}
            className="my-1 flex items-center gap-3 rounded-xl border-l-4 border-primary bg-background px-3 py-2 text-left hover:bg-muted"
          >
            <VisitorPhoto visitor={r.visitor} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{r.visitor.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{r.purpose}</span>
            </span>
            <StatusBadge status={r.status} overdue={r.isOverdue} className="shrink-0" />
          </button>
        </li>
      ))}
    </ol>
  )
}
