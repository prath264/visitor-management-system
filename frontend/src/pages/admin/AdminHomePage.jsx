import { Link } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { getHealth } from '@/api/opsApi'
import { AdminPage } from './shared'
import { useLoad } from './useLoad'

/** A1. Admin home: today's totals and whether each integration is healthy. */
const FILL = ['bg-[var(--brand-green)]','bg-[var(--brand-blue)]','bg-[var(--brand-orange)]','bg-[var(--brand-purple)]','bg-[var(--brand-lime)]','bg-[var(--brand-yellow)]']

export function AdminHomePage() {
  const [state, reload] = useLoad(getHealth)
  const d = state.data
  return (
    <AdminPage title="Admin home" subtitle="Today at a glance and the health of every connection." state={state} reload={reload}>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {d?.totals.map(([l, v], i) => <li key={l}><Card className={`p-4 ${FILL[i % FILL.length]}`}><p className="text-xs font-semibold text-navy">{l}</p><p className="text-3xl font-bold text-navy tabular-nums">{v}</p></Card></li>)}
      </ul>
      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold text-navy">Connections</h2>
        <ul className="flex flex-col gap-2">
          {d?.checks.map((c) => (
            <li key={c.name} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold">{c.name}</span>
              <span className="text-xs text-muted-foreground">{c.detail}</span>
              <Badge variant={c.ok ? 'success' : 'danger'}>{c.ok ? 'Working' : 'Needs attention'}</Badge>
            </li>
          ))}
        </ul>
      </Card>
      <p className="text-sm text-muted-foreground">Jump to <Link className="font-semibold text-primary-text underline" to="/admin/users">Users</Link>, <Link className="font-semibold text-primary-text underline" to="/admin/policies">Policies</Link> or the <Link className="font-semibold text-primary-text underline" to="/admin/audit">Audit log</Link>.</p>
    </AdminPage>
  )
}
