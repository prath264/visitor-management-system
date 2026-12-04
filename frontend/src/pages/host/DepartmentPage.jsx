import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { listDepartmentVisits } from '@/api/adminApi'
import { AdminPage } from '@/pages/admin/shared'
import { useLoad } from '@/pages/admin/useLoad'
import { GoodsHoldList } from './components/GoodsHoldList'
import { formatDay, formatTime } from './lib'

/**
 * H8. Department approvals. Requests addressed to a department the signed-in Department Approver covers.
 * List only for now: approve and reject reuse the host endpoints once the backend routes department requests.
 */
export function DepartmentPage() {
  const [state, reload] = useLoad(listDepartmentVisits)
  return (
    <AdminPage title="Department approvals" subtitle="Requests addressed to your department. Admins decide which departments you cover." state={state} reload={reload}>
      {(state.data ?? []).length === 0 && <Card className="p-6 text-center text-sm text-muted-foreground">Nothing is waiting for your department.</Card>}
      <div className="flex flex-col gap-3">
        {(state.data ?? []).map((r) => (
          <Card key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div><p className="font-semibold">{r.visitor?.name}{r.visitor?.company ? `, ${r.visitor.company}` : ''}</p><p className="text-xs text-muted-foreground">{r.id} · {r.department} · {r.purpose}</p></div>
            <div className="text-right text-sm">{formatDay(r.date)}, {formatTime(r.startTime)} – {formatTime(r.endTime)}<div><Badge variant="warning">Needs your decision</Badge></div></div>
          </Card>
        ))}
      </div>
      <GoodsHoldList />
    </AdminPage>
  )
}
