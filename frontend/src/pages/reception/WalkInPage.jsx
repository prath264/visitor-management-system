import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { AstryxProvider } from '@/components/astryx/AstryxProvider'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { USE_MOCK } from '@/api/http'
import { getLocations, getPolicy } from '@/api/visitorApi'
import { registerWalkIn } from '@/api/receptionApi'
import { VISIT_PURPOSES } from '@/mock/visitor'
import { inputClass } from '@/pages/host/components/Common'
import { HostSearch } from '@/pages/visitor/components/HostSearch'
import { CameraCapture } from '@/pages/visitor/components/CameraCapture'

const pad = (n) => String(n).padStart(2, '0')
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function blank() {
  const now = new Date()
  const end = new Date(now.getTime() + 60 * 60_000)
  return {
    mobile: '', fullName: '', email: '', company: '', locationId: '', building: '', gate: '',
    hostId: '', hostLabel: '', purpose: '', purposeOther: '', date: isoDate(now), startTime: hhmm(now),
    endTime: end.getDate() === now.getDate() ? hhmm(end) : '23:59', remarks: '',
  }
}

/** S3. Register a walk-in visitor at the desk. Same rules as the visitor form; the host must still approve. */
export function WalkInPage() {
  const [draft, setDraft] = useState(blank)
  const [photo, setPhoto] = useState(null)
  const [locations, setLocations] = useState([])
  const [policy, setPolicy] = useState(null)
  const [errors, setErrors] = useState({})
  const [state, setState] = useState({ phase: 'form', result: null, error: '' })

  useEffect(() => { getLocations().then(setLocations).catch(() => setState((s) => ({ ...s, error: 'We could not load locations.' }))) }, [])
  useEffect(() => {
    if (!draft.locationId) return
    getPolicy(draft.locationId).then(setPolicy).catch(() => setPolicy(null))
  }, [draft.locationId])

  const set = (patch) => { setDraft((d) => ({ ...d, ...patch })); setErrors((e) => { const n = { ...e }; Object.keys(patch).forEach((k) => delete n[k]); return n }) }
  const bind = (key) => ({ value: draft[key], onChange: (e) => set({ [key]: e.target.value }) })

  function validate() {
    const e = {}
    if (!/^[6-9]\d{9}$/.test(draft.mobile.replace(/\s/g, ''))) e.mobile = 'Enter a 10-digit Indian mobile number.'
    if (!/^[A-Za-z][A-Za-z .'-]{1,79}$/.test(draft.fullName.trim())) e.fullName = "Enter the visitor's full name (letters only)."
    if (!draft.locationId) e.locationId = 'Choose a location.'
    if (policy?.fields.email.required && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(draft.email)) e.email = 'Enter a valid email address.'
    if (policy?.fields.company.required && !draft.company.trim()) e.company = 'Enter the company, or "Individual".'
    if (policy?.fields.photo.required && !photo) e.photo = 'Take the visitor’s live photo.'
    if (!draft.hostId) e.hostId = 'Choose the host.'
    if (!draft.purpose) e.purpose = 'Choose the purpose.'
    if (draft.purpose === 'Other' && !draft.purposeOther.trim()) e.purposeOther = 'Say what the visit is for.'
    if (draft.endTime <= draft.startTime) e.endTime = 'The end time must be after the start time.'
    return e
  }

  async function submit(ev) {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    setState({ phase: 'saving', result: null, error: '' })
    try {
      const result = await registerWalkIn({ ...draft, mobile: draft.mobile.replace(/\s/g, ''), fullName: draft.fullName.trim() }, photo)
      setState({ phase: 'done', result, error: '' })
    } catch (err) {
      setState({ phase: 'form', result: null, error: err.message })
    }
  }

  function again() { setDraft(blank()); setPhoto(null); setPolicy(null); setErrors({}); setState({ phase: 'form', result: null, error: '' }) }

  if (state.phase === 'done') {
    const { result } = state
    return (
      <AstryxProvider>
        <div className="mx-auto flex max-w-xl flex-col gap-4">
          <Banner status="success" title={`Registered: ${result.id}`}
            description={result.status === 'PENDING_HOST_APPROVAL'
              ? 'The host has been emailed. The visitor must wait outside until the host approves.'
              : 'No host approval is needed at this location. The pass is ready.'} />
          {result.passToken && <Card className="flex justify-center p-6"><QRCodeSVG value={result.passToken} size={192} /></Card>}
          <Button label="Register another visitor" variant="primary" onClick={again} />
        </div>
      </AstryxProvider>
    )
  }

  const f = policy?.fields
  return (
    <AstryxProvider>
      <form onSubmit={submit} noValidate className="mx-auto flex max-w-3xl flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy">Register walk-in visitor</h1>
          <p className="text-sm text-muted-foreground">The host still has to approve. Security cannot approve for the host.</p>
        </div>
        {state.error && <Banner status="error" title="Could not register" description={state.error} />}

        <Card className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="Visitor mobile" required error={errors.mobile}>{(a) => <Input {...a} inputMode="numeric" maxLength={10} {...bind('mobile')} />}</Field>
          <Field label="Full name" required error={errors.fullName}>{(a) => <Input {...a} {...bind('fullName')} />}</Field>
          <Field label="Email" required={!!f?.email.required} error={errors.email}>{(a) => <Input {...a} type="email" {...bind('email')} />}</Field>
          <Field label="Company" required={!!f?.company.required} error={errors.company}>{(a) => <Input {...a} {...bind('company')} />}</Field>
          <Field label="Location" required error={errors.locationId}>
            {(a) => (
              <select {...a} className={inputClass} value={draft.locationId} onChange={(e) => { set({ locationId: e.target.value, building: '', gate: '' }); setPolicy(null) }}>
                <option value="">Select…</option>
                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            )}
          </Field>
          {f?.gate.show && (
            <Field label="Gate" required={f.gate.required}>
              {(a) => <select {...a} className={inputClass} {...bind('gate')}><option value="">Select…</option>{f.gate.options.map((o) => <option key={o}>{o}</option>)}</select>}
            </Field>
          )}
          <Field label="Host" required error={errors.hostId} className="sm:col-span-2">
            {(a) => (
              <HostSearch token={USE_MOCK ? 'mock.desk' : undefined} value={draft.hostId} label={draft.hostLabel} fieldProps={a}
                onSelect={(h) => set({ hostId: h?.id ?? '', hostLabel: h ? `${h.name}, ${h.department}` : '' })} />
            )}
          </Field>
          <Field label="Purpose" required error={errors.purpose}>
            {(a) => <select {...a} className={inputClass} {...bind('purpose')}><option value="">Select…</option>{VISIT_PURPOSES.map((p) => <option key={p}>{p}</option>)}</select>}
          </Field>
          {draft.purpose === 'Other' && <Field label="Other purpose" required error={errors.purposeOther}>{(a) => <Input {...a} {...bind('purposeOther')} />}</Field>}
          <Field label="Date" required>{(a) => <Input {...a} type="date" {...bind('date')} />}</Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="From" required>{(a) => <Input {...a} type="time" {...bind('startTime')} />}</Field>
            <Field label="To" required error={errors.endTime}>{(a) => <Input {...a} type="time" {...bind('endTime')} />}</Field>
          </div>
          <Field label="Remarks" className="sm:col-span-2">{(a) => <Input {...a} {...bind('remarks')} />}</Field>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold text-navy">Live photo{f?.photo.required ? ' (required)' : ''}</h2>
          <CameraCapture value={photo} onChange={(p) => { setPhoto(p); setErrors((e) => ({ ...e, photo: undefined })) }} error={errors.photo} />
        </Card>

        <Button label="Register visitor" type="submit" variant="primary" size="lg" isLoading={state.phase === 'saving'} />
      </form>
    </AstryxProvider>
  )
}
