import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { getMuster, setMusterState } from '@/api/opsApi'
import { AdminPage } from '@/pages/admin/shared'
import { useLoad } from '@/pages/admin/useLoad'

const LABEL = { inside: ['Inside', 'default'], safe: ['Safe', 'success'], missing: ['Not accounted for', 'danger'], left: ['Left site', 'muted'] }

/** E1. Muster roll: everyone recorded inside, with a way to mark each person during an incident. */
export function MusterPage() {
  const [state, reload] = useLoad(getMuster)
  const [error, setError] = useState('')
  async function mark(id, s) { try { await setMusterState(id, s); setError(''); reload() } catch (e) { setError(e.message) } }
  const rows = state.data ?? []
  const count = (s) => rows.filter((r) => r.state === s).length
  return (
    <AdminPage title="Muster roll" subtitle="Gates working offline may be missing entries. Reload for the latest." state={state} reload={reload}>
      {error && <Banner status="error" title={error} />}
      <div className="flex flex-wrap gap-2">{Object.entries(LABEL).map(([k, [l, v]]) => <Badge key={k} variant={v}>{l}: {count(k)}</Badge>)}</div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border text-xs text-muted-foreground"><tr><th className="p-3">Name</th><th className="p-3">Host</th><th className="p-3">Location</th><th className="p-3">Last event</th><th className="p-3">Status</th><th className="p-3" /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0">
                <td className="p-3"><p className="font-semibold">{r.name}</p><p className="text-xs text-muted-foreground">{r.type}</p></td>
                <td className="p-3">{r.host}</td><td className="p-3">{r.location}</td><td className="p-3 text-xs">{r.lastEvent}</td>
                <td className="p-3"><Badge variant={LABEL[r.state][1]}>{LABEL[r.state][0]}</Badge></td>
                <td className="p-3"><div className="flex gap-1"><Button label="Safe" size="sm" onClick={() => mark(r.id, 'safe')} /><Button label="Not accounted" size="sm" onClick={() => mark(r.id, 'missing')} /><Button label="Left" size="sm" onClick={() => mark(r.id, 'left')} /></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </AdminPage>
  )
}
