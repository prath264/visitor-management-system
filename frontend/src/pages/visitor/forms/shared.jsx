import { Link } from 'react-router'
import { CheckCircle2, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { DEPARTMENTS } from '@/mock/admin'
import { inputClass } from '@/pages/host/components/Common'
import { HostSearch } from '../components/HostSearch'
import { OtpVerify } from '../components/OtpVerify'
import { Alert } from '../components/Alert'
import { useVisitorSession } from '../VisitorSession'
import { isPan, cleanLast4 } from './idRules'

/** Shows the OTP step until the visitor has verified, then the form. */
export function OtpGate({ title, children, hostRaised = false }) {
  const { session, signIn } = useVisitorSession()
  if (hostRaised) return children({ token: null, onBehalf: true })
  if (session) return children(session)
  return (
    <Card className="p-5">
      <h1 className="mb-1 text-xl font-bold text-navy">{title}</h1>
      <p className="mb-4 text-sm text-muted-foreground">Verify your mobile number first. Nothing is saved until you do.</p>
      <OtpVerify onVerified={signIn} />
    </Card>
  )
}

export function LocationSelect({ value, onChange, locations, error }) {
  return (
    <Field label="Location" required error={error}>
      {(a) => <select {...a} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}><option value="">Select…</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
    </Field>
  )
}

/** Employee (M365 search) or department (routes to the Department Approver). Department is never guessed. */
export function DeliverTo({ token, draft, patch, error }) {
  return (
    <div className="flex flex-col gap-3 sm:col-span-2">
      <fieldset className="flex gap-4 text-sm">
        <legend className="mb-1 text-sm font-semibold text-navy">Deliver to</legend>
        {[['employee', 'An employee'], ['department', 'A department']].map(([v, l]) => (
          <label key={v} className="flex items-center gap-2"><input type="radio" name="deliverMode" checked={draft.deliverMode === v} onChange={() => patch({ deliverMode: v, hostId: '', hostLabel: '', department: '' })} />{l}</label>
        ))}
      </fieldset>
      {draft.deliverMode === 'employee' ? (
        <Field label="Employee" required error={error}>
          {(a) => <HostSearch token={token} value={draft.hostId} label={draft.hostLabel} fieldProps={a} onSelect={(h) => patch({ hostId: h?.id ?? '', hostLabel: h ? `${h.name}, ${h.department}` : '', department: h?.department ?? '' })} />}
        </Field>
      ) : (
        <Field label="Department" required error={error}>
          {(a) => <select {...a} className={inputClass} value={draft.department} onChange={(e) => patch({ department: e.target.value, hostLabel: `${e.target.value} department` })}><option value="">Select…</option>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</select>}
        </Field>
      )}
      {draft.deliverMode === 'employee' && draft.hostId && !draft.department && (
        <Alert tone="warning">Department missing for this employee in Microsoft 365. Ask them to fix it, or choose their department instead.</Alert>
      )}
    </div>
  )
}

/** ID type and last 4 characters only. The full Aadhaar or PAN number is never asked for or stored (D4). */
export function IdFields({ idType, last4, onChange, errors = {}, required }) {
  return (
    <>
      <Field label="ID type" required={required} error={errors.idType}>
        {(a) => <select {...a} className={inputClass} value={idType} onChange={(e) => onChange({ idType: e.target.value, last4: cleanLast4(e.target.value, last4) })}><option value="">Select…</option>{['Aadhaar', 'PAN', 'Driving Licence', 'Passport', 'Voter ID'].map((t) => <option key={t}>{t}</option>)}</select>}
      </Field>
      <Field label={isPan(idType) ? 'Last 4 characters' : 'Last 4 digits'} required={required} hint={isPan(idType) ? 'PAN: last 3 digits and the final letter. Never type the full number.' : 'Only the last 4. Never type the full number.'} error={errors.last4}>
        {(a) => <Input {...a} inputMode={isPan(idType) ? 'text' : 'numeric'} maxLength={4} value={last4} onChange={(e) => onChange({ last4: cleanLast4(idType, e.target.value) })} />}
      </Field>
    </>
  )
}

/** Repeating rows. `columns`: [{ key, label, type?, options?, width? }]. */
export function RowsEditor({ title, rows, onChange, columns, blank, addLabel = 'Add row', error }) {
  const set = (i, patch) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  return (
    <div className="flex flex-col gap-2 sm:col-span-2">
      <h2 className="text-sm font-semibold text-navy">{title}</h2>
      {rows.map((r, i) => (
        <div key={i} className="grid gap-2 rounded-lg bg-muted p-3 sm:grid-cols-[repeat(auto-fit,minmax(130px,1fr))_auto]">
          {columns.map((c) => (
            <label key={c.key} className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">{c.label}
              {c.options ? (
                <select className={inputClass} value={r[c.key] ?? ''} onChange={(e) => set(i, { [c.key]: e.target.value })}><option value="">Select…</option>{c.options.map((o) => <option key={o}>{o}</option>)}</select>
              ) : c.type === 'checkbox' ? (
                <input type="checkbox" className="size-5" checked={!!r[c.key]} onChange={(e) => set(i, { [c.key]: e.target.checked })} />
              ) : (
                <input className={inputClass} type={c.type ?? 'text'} min={c.type === 'number' ? 1 : undefined} value={r[c.key] ?? ''} onChange={(e) => set(i, { [c.key]: c.type === 'number' ? Number(e.target.value) : e.target.value })} />
              )}
            </label>
          ))}
          <button type="button" aria-label="Remove row" disabled={rows.length === 1} onClick={() => onChange(rows.filter((_, j) => j !== i))} className="self-end rounded p-2 text-danger disabled:opacity-30"><Trash2 className="size-4" /></button>
        </div>
      ))}
      {error && <p role="alert" className="text-xs font-semibold text-danger">{error}</p>}
      <div><Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, { ...blank }])}><Plus className="size-4" aria-hidden="true" /> {addLabel}</Button></div>
    </div>
  )
}

export function SubmitResult({ id, text, linkTo = '/visit/my', linkLabel = 'See my requests' }) {
  return (
    <Card className="flex flex-col items-center gap-3 p-8 text-center">
      <CheckCircle2 className="size-10 text-success" aria-hidden="true" />
      <h1 className="text-xl font-bold text-navy">Request {id} sent</h1>
      <p className="text-sm text-muted-foreground">{text}</p>
      <Link to={linkTo} className="font-semibold text-primary-text underline">{linkLabel}</Link>
    </Card>
  )
}

/** ASSUMPTION (Q8): a host can raise a goods or contractor request for a vendor. No OTP; the vendor's live photo is taken at the gate. */
export function HostRaisedNote() {
  return <p className="rounded-lg bg-info-soft px-3 py-2 text-sm text-info">You are raising this for a vendor. Assumption (Q8): the vendor does not verify by OTP, and their live photo is taken at the gate. You approve it yourself as the host.</p>
}
