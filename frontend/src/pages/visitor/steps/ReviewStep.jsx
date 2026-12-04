import { Pencil } from 'lucide-react'
import { VISIT_TYPES } from '@/mock/visitor'
import { useVisitorSession } from '../VisitorSession'
import { formatDate } from '../validation'

function Section({ title, step, onEdit, rows }) {
  return (
    <section className="rounded-xl bg-muted/60">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <h3 className="text-sm font-bold text-navy">{title}</h3>
        <button type="button" onClick={() => onEdit(step)} className="inline-flex items-center gap-1 text-sm font-semibold text-primary-text hover:underline">
          <Pencil className="size-3.5" aria-hidden="true" /> Edit
        </button>
      </div>
      <dl className="divide-y divide-border">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 px-4 py-2 text-sm">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="font-semibold break-words text-foreground">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Step 5. Read-only summary with Edit links (doc 24.2). */
export function ReviewStep({ draft, setDraft, policy, locations, onEdit, errors }) {
  const { session, photo } = useVisitorSession()
  const location = locations.find((l) => l.id === draft.locationId)

  return (
    <div className="flex flex-col gap-4">
      <Section title="Visit and location" step={1} onEdit={onEdit} rows={[
        ['Visit type', VISIT_TYPES.find((t) => t.id === draft.visitType)?.label],
        ['Location', location?.name],
        ['Building', draft.building],
        ['Gate', draft.gate],
      ]} />
      <section className="rounded-xl bg-muted/60">
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <h3 className="text-sm font-bold text-navy">Your details</h3>
          <button type="button" onClick={() => onEdit(2)} className="inline-flex items-center gap-1 text-sm font-semibold text-primary-text hover:underline">
            <Pencil className="size-3.5" aria-hidden="true" /> Edit
          </button>
        </div>
        <div className="flex gap-4 p-4">
          {photo && <img src={photo} alt="Your photo" className="size-20 shrink-0 rounded-xl object-cover" />}
          <dl className="grid min-w-0 gap-1 text-sm">
            <dd className="font-bold text-navy">{draft.fullName}</dd>
            <dd className="text-muted-foreground">+91 {session.mobile}</dd>
            {draft.email && <dd className="break-all text-muted-foreground">{draft.email}</dd>}
            {draft.company && <dd className="text-muted-foreground">{draft.company}</dd>}
            {draft.idProofType && <dd className="text-muted-foreground">{draft.idProofType}: {draft.idProofNumber}</dd>}
          </dl>
        </div>
      </section>
      <Section title="Host and visit" step={3} onEdit={onEdit} rows={[
        ['Host', draft.hostLabel],
        ['Purpose', draft.purpose === 'Other' ? draft.purposeOther : draft.purpose],
        ['Date', formatDate(draft.date)],
        ['Time', draft.startTime && `${draft.startTime} to ${draft.endTime}`],
        ['Remarks', draft.remarks],
      ]} />

      {policy.declarationText && (
        <label className="flex items-start gap-3 rounded-xl bg-muted p-4 text-sm">
          <input type="checkbox" className="mt-0.5 size-5 accent-[var(--primary)]" checked={draft.declarationAccepted}
            onChange={(e) => setDraft({ declarationAccepted: e.target.checked })} />
          <span>{policy.declarationText}</span>
        </label>
      )}
      {errors.declaration && <p role="alert" className="text-xs font-semibold text-danger">{errors.declaration}</p>}

      <p className="text-sm text-muted-foreground">
        After you submit, your host is asked to approve. Once approved, your QR pass appears on the My Pass page and is sent to your email.
      </p>
    </div>
  )
}
