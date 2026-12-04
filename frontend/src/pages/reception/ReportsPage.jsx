import { Card } from '@/components/ui/card'
import { getReports } from '@/api/opsApi'
import { AdminPage } from '@/pages/admin/shared'
import { useLoad } from '@/pages/admin/useLoad'
import { StatCards } from './components/StatCards'
import { VisitorTrendChart } from './components/VisitorTrendChart'

/** S8. Reports: daily counts and the 7-day trend. The summary comes from the real reception API. */
export function ReportsPage() {
  const [state, reload] = useLoad(getReports)
  const d = state.data
  return (
    <AdminPage title="Reports" subtitle="Counts for your locations." state={state} reload={reload}>
      {d && (
        <>
          <StatCards stats={d.stats} />
          <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
            <VisitorTrendChart data={d.visitorTrend} />
            <Card className="flex flex-col gap-3 p-5">
              <h2 className="text-sm font-semibold text-navy">Exceptions today</h2>
              {[['Entries denied', d.extra.denied], ['Open holds', d.extra.holds], ['No-shows', d.extra.noShows]].map(([l, v]) => (
                <div key={l} className="flex items-center justify-between text-sm"><span>{l}</span><strong className="text-xl text-navy tabular-nums">{v}</strong></div>
              ))}
              <p className="text-xs text-muted-foreground">Exception counts are demo values until the reports endpoint exists.</p>
            </Card>
          </div>
        </>
      )}
    </AdminPage>
  )
}
