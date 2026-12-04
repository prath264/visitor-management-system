import { Field } from '@/components/ui/field'
import { Select } from '@/components/ui/input'
import { VISIT_TYPES } from '@/mock/visitor'
import { Alert } from '../components/Alert'

/** Step 2. Location comes before personal details because its policy decides the fields (doc section 3, stage 2). */
export function LocationStep({ draft, setDraft, locations, policy, policyError, errors }) {
  const allowedTypes = VISIT_TYPES.filter((t) => !policy || policy.visitTypes.includes(t.id))
  const f = policy?.fields

  return (
    <div className="flex flex-col gap-4">
      <Field label="Acme location / site" required error={errors.locationId}>
        {(a) => (
          <Select {...a} value={draft.locationId}
            onChange={(e) => setDraft({ locationId: e.target.value, building: '', gate: '', idProofType: '', idProofNumber: '' })}>
            <option value="">Select a location</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
        )}
      </Field>

      {policyError && <Alert tone="danger">{policyError}</Alert>}

      <Field label="Visit type" required error={errors.visitType}
        hint="Only Normal Visitor is available online for now.">
        {(a) => (
          <Select {...a} value={draft.visitType} onChange={(e) => setDraft({ visitType: e.target.value })}>
            {allowedTypes.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </Select>
        )}
      </Field>

      {f?.building.show && (
        <Field label="Building / station / depot / office" required={f.building.required} error={errors.building}>
          {(a) => (
            <Select {...a} value={draft.building} onChange={(e) => setDraft({ building: e.target.value })}>
              <option value="">Select</option>
              {f.building.options.map((o) => <option key={o}>{o}</option>)}
            </Select>
          )}
        </Field>
      )}

      {f?.gate.show && (
        <Field label="Gate / security desk" required={f.gate.required} error={errors.gate}>
          {(a) => (
            <Select {...a} value={draft.gate} onChange={(e) => setDraft({ gate: e.target.value })}>
              <option value="">Select</option>
              {f.gate.options.map((o) => <option key={o}>{o}</option>)}
            </Select>
          )}
        </Field>
      )}
    </div>
  )
}
