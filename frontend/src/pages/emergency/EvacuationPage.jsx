import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Card } from '@/components/ui/card'
import { closeIncident, getIncident, getMuster, getSites, startIncident } from '@/api/opsApi'
import { AdminPage } from '@/pages/admin/shared'
import { useLoad } from '@/pages/admin/useLoad'
import { inputClass } from '@/pages/host/components/Common'

/** E2. Incident and evacuation: start an incident, watch the muster progress, close it. */
export function EvacuationPage() {
  const [state, reload] = useLoad(async () => {
    const [i, m, s] = await Promise.all([getIncident(), getMuster(), getSites()])
    return { data: { incident: i.data, muster: m.data, sites: s.data }, demo: i.demo || m.demo }
  })
  const [form, setForm] = useState({ locationId: '', reason: '' })
  const [error, setError] = useState('')
  const d = state.data

  async function start() {
    if (!form.locationId || form.reason.trim().length < 5) return setError('Choose the location and say what happened (at least 5 characters).')
    try { await startIncident({ locationId: form.locationId, reason: form.reason.trim() }); setError(''); reload() } catch (e) { setError(e.message) }
  }
  const safe = d?.muster.filter((m) => m.state === 'safe' || m.state === 'left').length ?? 0

  return (
    <AdminPage title="Incident and evacuation" subtitle="Start an incident to track who is accounted for." state={state} reload={reload}>
      {error && <Banner status="error" title={error} />}
      {d?.incident ? (
        <Card className="flex flex-col gap-3 border-danger p-5">
          <Banner status="warning" title={`Incident in progress: ${d.incident.reason}`} description={`Started ${new Date(d.incident.startedAt).toLocaleTimeString('en-IN')}`} />
          <p className="text-2xl font-bold text-navy tabular-nums">{safe} of {d.muster.length} accounted for</p>
          <div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-success" style={{ width: `${d.muster.length ? (safe / d.muster.length) * 100 : 0}%` }} /></div>
          <div><Button label="Close incident" variant="destructive" clickAction={async () => { await closeIncident(); reload() }} /></div>
        </Card>
      ) : (
        <Card className="flex flex-col gap-3 p-5">
          <label className="flex flex-col gap-1 text-sm font-semibold">Location
            <select value={form.locationId} onChange={(e) => setForm({ ...form, locationId: e.target.value })} className={inputClass}><option value="">Select…</option>{d?.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label className="flex flex-col gap-1 text-sm font-semibold">What happened?<input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className={inputClass} /></label>
          <div><Button label="Start incident" variant="destructive" onClick={start} /></div>
        </Card>
      )}
    </AdminPage>
  )
}
