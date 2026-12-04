import { useState } from 'react'
import { Card } from '@/components/ui/card'
import { listAudit } from '@/api/adminApi'
import { AdminPage } from './shared'
import { stamp, useLoad } from './useLoad'

/** A8. Audit log: append-only, read-only. */
export function AuditPage() {
  const [q, setQ] = useState('')
  const [action, setAction] = useState('')
  const [state, reload] = useLoad(() => listAudit({ q, action }), [q, action])
  const actions = [...new Set((state.data ?? []).map((e) => e.action))]
  return (
    <AdminPage title="Audit log" subtitle="Every action, who did it and when. Nothing here can be edited or deleted." state={state} reload={reload}>
      <div className="flex flex-wrap gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search person or ID" aria-label="Search audit log" className="h-10 min-w-56 rounded-lg border border-border bg-card px-3 text-sm" />
        <select value={action} onChange={(e) => setAction(e.target.value)} aria-label="Filter by action" className="h-10 rounded-lg border border-border bg-card px-3 text-sm">
          <option value="">All actions</option>{actions.map((a) => <option key={a}>{a}</option>)}
        </select>
      </div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border text-xs text-muted-foreground"><tr><th className="p-3">When</th><th className="p-3">Who</th><th className="p-3">Action</th><th className="p-3">On</th><th className="p-3">Status change</th><th className="p-3">Source</th></tr></thead>
          <tbody>
            {(state.data ?? []).length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No entries match.</td></tr>}
            {(state.data ?? []).map((e) => (
              <tr key={e.id} className="border-b border-border last:border-0">
                <td className="p-3 whitespace-nowrap">{stamp(e.at)}</td>
                <td className="p-3">{e.actorName}<p className="text-xs text-muted-foreground">{e.actorRole}</p></td>
                <td className="p-3 font-semibold">{e.action}</td>
                <td className="p-3">{e.entityType} {e.entityId}</td>
                <td className="p-3 text-xs">{e.oldStatus || e.newStatus ? `${e.oldStatus ?? '–'} → ${e.newStatus ?? '–'}` : ''}</td>
                <td className="p-3 text-xs text-muted-foreground">{e.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </AdminPage>
  )
}
