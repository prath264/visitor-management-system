import { Field } from '@/components/ui/field'
import { Input, Select, Textarea } from '@/components/ui/input'
import { VISIT_PURPOSES } from '@/mock/visitor'
import { HostSearch } from '../components/HostSearch'
import { useVisitorSession } from '../VisitorSession'
import { dateBounds } from '../validation'

/** Step 4. Host, purpose, date and time window (tables 25.1, 25.2). */
export function VisitStep({ draft, setDraft, policy, errors }) {
  const { session } = useVisitorSession()
  const { min, max } = dateBounds(policy)

  return (
    <div className="flex flex-col gap-4">
      <Field label="Host name" required error={errors.hostId}
        hint="Search Acme staff by name. Your host approves your visit.">
        {(a) => (
          <HostSearch token={session.token} value={draft.hostId} label={draft.hostLabel} fieldProps={a}
            onSelect={(h) => setDraft(h ? { hostId: h.id, hostLabel: `${h.name} · ${h.department}` } : { hostId: '', hostLabel: '' })} />
        )}
      </Field>

      <Field label="Purpose of visit" required error={errors.purpose}>
        {(a) => (
          <Select {...a} value={draft.purpose} onChange={(e) => setDraft({ purpose: e.target.value })}>
            <option value="">Select</option>
            {VISIT_PURPOSES.map((p) => <option key={p}>{p}</option>)}
          </Select>
        )}
      </Field>
      {draft.purpose === 'Other' && (
        <Field label="Describe the purpose" required error={errors.purposeOther}>
          {(a) => <Input {...a} value={draft.purposeOther} maxLength={120} onChange={(e) => setDraft({ purposeOther: e.target.value })} />}
        </Field>
      )}

      <Field label="Visit date" required error={errors.date}
        hint={policy.booking.sameDayAllowed ? `Up to ${policy.booking.maxDaysAhead} days ahead.` : `Same-day visits are not allowed here. Up to ${policy.booking.maxDaysAhead} days ahead.`}>
        {(a) => <Input {...a} type="date" min={min} max={max} value={draft.date} onChange={(e) => setDraft({ date: e.target.value })} />}
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Start time" required error={errors.startTime}>
          {(a) => <Input {...a} type="time" min={policy.hours.start} max={policy.hours.end} step={900}
            value={draft.startTime} onChange={(e) => setDraft({ startTime: e.target.value })} />}
        </Field>
        <Field label="End time" required error={errors.endTime}>
          {(a) => <Input {...a} type="time" min={policy.hours.start} max={policy.hours.end} step={900}
            value={draft.endTime} onChange={(e) => setDraft({ endTime: e.target.value })} />}
        </Field>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">
        Visiting hours {policy.hours.start} to {policy.hours.end}, up to {policy.maxDurationHours} hours.
      </p>

      <Field label="Additional remarks" error={errors.remarks}>
        {(a) => <Textarea {...a} value={draft.remarks} maxLength={500} onChange={(e) => setDraft({ remarks: e.target.value })} />}
      </Field>
    </div>
  )
}
