import { Field } from '@/components/ui/field'
import { Input, Select } from '@/components/ui/input'
import { CameraCapture } from '../components/CameraCapture'
import { useVisitorSession } from '../VisitorSession'

/** Step 3. Fields from tables 25.1 and 25.2, shown as the location policy says. */
export function DetailsStep({ draft, setDraft, clearErrors, policy, errors }) {
  const { session, photo, setPhoto } = useVisitorSession()
  const f = policy.fields

  return (
    <div className="flex flex-col gap-4">
      <Field label="Mobile number" required hint="Verified by OTP. To change it, go back to step 1.">
        {(a) => <Input {...a} value={`+91 ${session.mobile}`} readOnly />}
      </Field>

      <Field label="Full name" required error={errors.fullName} hint="As printed on your photo ID.">
        {(a) => <Input {...a} autoComplete="name" value={draft.fullName} maxLength={80}
          onChange={(e) => setDraft({ fullName: e.target.value })} />}
      </Field>

      {f.email.show && (
        <Field label="Email" required={f.email.required} error={errors.email} hint="Your visitor pass is sent to this email.">
          {(a) => <Input {...a} type="email" autoComplete="email" inputMode="email" value={draft.email}
            onChange={(e) => setDraft({ email: e.target.value })} />}
        </Field>
      )}

      {f.company.show && (
        <Field label="Company / organisation" required={f.company.required} error={errors.company}
          hint='Not visiting for a company? Enter "Individual".'>
          {(a) => <Input {...a} autoComplete="organization" value={draft.company} maxLength={120}
            onChange={(e) => setDraft({ company: e.target.value })} />}
        </Field>
      )}

      {f.idProof.show && (
        <div className="grid gap-4 rounded-xl bg-muted/60 p-4">
          <p className="text-sm text-muted-foreground">This location asks for a photo ID. Carry the same ID on the day of your visit.</p>
          <Field label="ID proof type" required={f.idProof.required} error={errors.idProofType}>
            {(a) => (
              <Select {...a} value={draft.idProofType} onChange={(e) => setDraft({ idProofType: e.target.value })}>
                <option value="">Select</option>
                {f.idProof.types.map((t) => <option key={t}>{t}</option>)}
              </Select>
            )}
          </Field>
          <Field label="ID number" required={f.idProof.required} error={errors.idProofNumber}>
            {(a) => <Input {...a} value={draft.idProofNumber} maxLength={30} autoComplete="off"
              onChange={(e) => setDraft({ idProofNumber: e.target.value.toUpperCase() })} />}
          </Field>
        </div>
      )}

      {f.photo.show && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-semibold text-navy">
            Live photo{f.photo.required && <span className="ml-0.5 text-danger" aria-hidden="true">*</span>}
          </legend>
          <p className="text-xs text-muted-foreground">Security uses this photo to recognise you at the gate.</p>
          <CameraCapture value={photo} onChange={(p) => { setPhoto(p); clearErrors('photo') }} error={errors.photo} />
        </fieldset>
      )}
    </div>
  )
}
