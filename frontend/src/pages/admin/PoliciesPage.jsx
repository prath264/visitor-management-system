import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { listPolicies, listSites, publishPolicy } from '@/api/adminApi'
import { AdminPage } from './shared'
import { useLoad } from './useLoad'

const FIELDS = [
  ['hoursStart', 'Visiting hours start', 'time'], ['hoursEnd', 'Visiting hours end', 'time'],
  ['maxDurationHours', 'Maximum visit (hours)', 'number'], ['maxDaysAhead', 'Book up to (days ahead)', 'number'],
  ['minLeadMinutes', 'Minimum notice (minutes)', 'number'],
]
const FLAGS = [
  ['walkInAllowed', 'Walk-ins allowed'], ['hostApprovalRequired', 'Host approval required'],
  ['photoRequired', 'Live photo required'], ['idProofRequired', 'ID type and last 4 digits required'],
]

/** A4. Location policies. Versioned: publishing adds a new version; old versions stay read-only. */
export function PoliciesPage() {
  const [sites, reloadSites] = useLoad(listSites)
  const [picked, setPicked] = useState('')
  const locationId = picked || sites.data?.[0]?.id || ''
  const [versions, reloadVersions] = useLoad(() => (locationId ? listPolicies(locationId) : Promise.resolve({ data: [], demo: false })), [locationId])
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const current = versions.data?.find((p) => ['current', 'published'].includes(p.status))
  const startDraft = () => { setError(''); setDraft({ ...current, changeReason: '' }) }

  async function publish() {
    if (draft.changeReason.trim().length < 5) return setError('Say why you are changing the policy (at least 5 characters).')
    if (draft.hoursEnd <= draft.hoursStart) return setError('Visiting hours must end after they start.')
    setSaving(true)
    try {
      const rules = Object.fromEntries(Object.entries(draft).filter(([k]) => !['version', 'status', 'effectiveFrom', 'effectiveTo', 'publishedBy', 'publishedAt'].includes(k)))
      await publishPolicy(locationId, { ...rules, changeReason: draft.changeReason.trim() })
      setDraft(null)
      reloadVersions()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const diff = draft && current ? [...FIELDS.map(([k, l]) => [k, l]), ...FLAGS].filter(([k]) => draft[k] !== current[k]) : []
  const state = sites.phase === 'ready' ? { ...versions, demo: versions.demo || sites.demo, phase: versions.phase } : sites

  return (
    <AdminPage title="Location policies" subtitle="Rules for each location. One Admin can publish. A reason is required, and the change is recorded in the audit log. Visits keep the version they were booked under." state={state} reload={() => { reloadSites(); reloadVersions() }}>
      <label className="flex max-w-sm flex-col gap-1 text-xs font-semibold text-muted-foreground">
        Location
        <select value={locationId} onChange={(e) => { setPicked(e.target.value); setDraft(null) }} className="h-10 rounded-lg border border-border bg-card px-3 text-sm text-foreground">
          {sites.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>

      {current && !draft && (
        <Card className="flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-navy">Current policy <Badge>Version {current.version}</Badge></h2>
            <Button label="Create new version" variant="primary" onClick={startDraft} />
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-muted-foreground">Hours</dt><dd className="font-semibold">{current.hoursStart} – {current.hoursEnd}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Max visit</dt><dd className="font-semibold">{current.maxDurationHours} h</dd></div>
            <div><dt className="text-xs text-muted-foreground">Book ahead / notice</dt><dd className="font-semibold">{current.maxDaysAhead} days / {current.minLeadMinutes} min</dd></div>
            <div><dt className="text-xs text-muted-foreground">Rules</dt><dd className="font-semibold">{FLAGS.filter(([k]) => current[k]).map(([, l]) => l).join(', ') || 'None'}</dd></div>
          </dl>
          <p className="text-xs text-muted-foreground">Effective from {current.effectiveFrom}. Reason: {current.changeReason}</p>
        </Card>
      )}

      {draft && (
        <Card className="flex flex-col gap-4 border-primary p-5">
          <h2 className="text-lg font-bold text-navy">New version (draft)</h2>
          {error && <Banner status="error" title={error} />}
          <div className="grid gap-4 sm:grid-cols-3">
            {FIELDS.map(([k, l, type]) => (
              <Field key={k} label={l} required>{(a) => <Input {...a} type={type} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: type === 'number' ? Number(e.target.value) : e.target.value })} />}</Field>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {FLAGS.map(([k, l]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.checked })} />{l}</label>)}
          </div>
          <Field label="Why are you changing it?" required>{(a) => <Input {...a} value={draft.changeReason} onChange={(e) => setDraft({ ...draft, changeReason: e.target.value })} />}</Field>
          <div className="rounded-lg bg-muted p-3 text-sm">
            <p className="mb-1 font-semibold">Changes from version {current?.version}</p>
            {diff.length === 0 ? <p className="text-muted-foreground">Nothing changed yet.</p> : diff.map(([k, l]) => <p key={k}>{l}: {String(current[k])} → <strong>{String(draft[k])}</strong></p>)}
          </div>
          <div className="flex gap-2">
            <Button label="Publish version" variant="primary" isLoading={saving} isDisabled={diff.length === 0} onClick={publish} />
            <Button label="Cancel" variant="ghost" onClick={() => setDraft(null)} />
          </div>
        </Card>
      )}

      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold text-navy">All versions (read-only)</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {[...(versions.data ?? [])].reverse().map((p) => (
            <li key={p.version} className="flex flex-wrap items-center gap-2">
              <Badge variant={['current', 'published'].includes(p.status) ? 'success' : 'muted'}>v{p.version} {p.status}</Badge>
              <span>{p.effectiveFrom} → {p.effectiveTo ?? 'now'}</span><span className="text-muted-foreground">{p.changeReason}{p.publishedBy ? ` · published by ${p.publishedBy}${p.publishedAt ? ` on ${new Date(p.publishedAt).toLocaleString('en-IN')}` : ''}` : ''}</span>
            </li>
          ))}
        </ul>
      </Card>
    </AdminPage>
  )
}
