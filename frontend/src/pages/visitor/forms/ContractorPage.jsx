import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { submitRequest } from '@/api/requestsApi'
import { Alert } from '../components/Alert'
import { DeliverTo, IdFields, LocationSelect, HostRaisedNote, OtpGate, RowsEditor, SubmitResult } from './shared'
import { last4Valid } from './idRules'
import { useDraft, useLocations } from './hooks'

const WORKER = { name: '', mobile: '', idType: '', last4: '', workerId: '', tools: '' }
const MATERIAL = { name: '', category: '', qty: 1, unit: 'Nos', brand: '', serial: '', returnable: true, returnBy: '', department: '' }
const INITIAL = {
  company: '', contact: '', contactMobile: '', contactEmail: '', workOrder: '', po: '', scope: '', deliverMode: 'employee', hostId: '', hostLabel: '', department: '',
  locationId: '', from: '', to: '', startTime: '', endTime: '', vehicle: '', coordinator: '', coordinatorMobile: '', workers: [{ ...WORKER }], materials: [{ ...MATERIAL }], documents: { workOrder: '', po: '', challan: '', gatePass: '' },
}
const today = () => new Date().toISOString().slice(0, 10)
const section = 'flex flex-col gap-4'

/**
 * V7. Contractor / material visit. Approval by host or Department Approver only (D1, D2). One pass per worker for the
 * whole work window, one IN and one OUT per day (D6). ID is type + last 4 digits only (D4).
 * ASSUMPTION (Q8): the vendor raises it through OTP on the requester's mobile.
 * ASSUMPTION: document files are not uploaded yet (needs the MinIO upload endpoint); only the document reference is recorded.
 */
export function ContractorPage({ hostRaised = false }) {
  return <OtpGate title="Contractor or material work" hostRaised={hostRaised}>{(session) => <Form session={session} />}</OtpGate>
}

function Form({ session }) {
  const locations = useLocations()
  const [d, patch, clear] = useDraft('vms.draft.contractor', INITIAL)
  const [errors, setErrors] = useState({})
  const [state, setState] = useState({ busy: false, error: '', result: null })
  const setWorker = (i, p) => patch({ workers: d.workers.map((w, j) => (j === i ? { ...w, ...p } : w)) })

  async function submit(ev) {
    ev.preventDefault()
    const e = {}
    if (!d.company.trim()) e.company = 'Enter the vendor company.'
    if (!d.contact.trim()) e.contact = 'Enter a contact person.'
    if (!/^[6-9]\d{9}$/.test(d.contactMobile)) e.contactMobile = 'Enter a 10-digit mobile number.'
    if (!d.workOrder.trim()) e.workOrder = 'Enter the work order number.'
    if (!d.scope.trim()) e.scope = 'Describe the work.'
    if (d.deliverMode === 'employee' ? !d.hostId : !d.department) e.deliverTo = 'Choose the host or department.'
    if (!d.locationId) e.locationId = 'Choose the location.'
    if (!d.from || d.from < today() || !d.to || d.to < d.from) e.dates = 'Choose a start date (today or later) and an end date on or after it.'
    if (!d.startTime || !d.endTime || d.endTime <= d.startTime) e.time = 'Choose daily start and end times.'
    if (!d.coordinator.trim() || !/^[6-9]\d{9}$/.test(d.coordinatorMobile)) e.coordinator = 'Give the coordinator’s name and 10-digit mobile.'
    const keys = d.workers.map((w) => `${w.idType}|${w.last4}|${w.name.trim().toLowerCase()}`)
    if (d.workers.some((w) => !w.name.trim() || !/^[6-9]\d{9}$/.test(w.mobile) || !w.idType || !last4Valid(w.idType, w.last4))) e.workers = 'Every worker needs a name, a 10-digit mobile, an ID type and the matching last 4 (PAN: 3 digits and a letter).'
    else if (new Set(keys).size !== keys.length) e.workers = 'The same worker is listed twice.'
    const bad = d.materials.find((m) => m.name.trim() && (!(m.qty > 0) || (m.returnable ? !m.returnBy : !m.department)))
    if (bad) e.materials = 'Returnable items need an expected return date; items that are not returned need the receiving department.'
    setErrors(e)
    if (Object.keys(e).length) return
    setState({ busy: true, error: '', result: null })
    try {
      const result = await submitRequest(session.token, 'contractor', { ...d, raisedBy: session.onBehalf ? 'host' : 'visitor', materials: d.materials.filter((m) => m.name.trim()) })
      clear()
      setState({ busy: false, error: '', result })
    } catch (err) { setState({ busy: false, error: err.message, result: null }) }
  }

  if (state.result) return <SubmitResult id={state.result.id} text={session.onBehalf ? 'Sent. You approve it yourself from your Approvals page.' : "The host or department approver has been asked. Each worker gets a pass valid for the whole work window, with one IN and one OUT per day."} {...(session.onBehalf ? { linkTo: '/host', linkLabel: 'Back to my home' } : {})} />
  return (
    <form onSubmit={submit} noValidate className={section}>
      {session.onBehalf && <HostRaisedNote />}
      <h1 className="text-xl font-bold text-navy">Contractor or material work</h1>
      {!session.onBehalf && <Alert tone="info">Mobile +91 {session.mobile} is verified. This form is long: what you type is kept in this browser until you send it.</Alert>}

      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="text-sm font-semibold text-navy sm:col-span-2">1. Vendor and work</h2>
        <Field label="Vendor company" required error={errors.company}>{(a) => <Input {...a} value={d.company} onChange={(e) => patch({ company: e.target.value })} />}</Field>
        <Field label="Contact person" required error={errors.contact}>{(a) => <Input {...a} value={d.contact} onChange={(e) => patch({ contact: e.target.value })} />}</Field>
        <Field label="Contact mobile" required error={errors.contactMobile}>{(a) => <Input {...a} inputMode="numeric" maxLength={10} value={d.contactMobile} onChange={(e) => patch({ contactMobile: e.target.value.replace(/\D/g, '') })} />}</Field>
        <Field label="Contact email">{(a) => <Input {...a} type="email" value={d.contactEmail} onChange={(e) => patch({ contactEmail: e.target.value })} />}</Field>
        <Field label="Work order no." required error={errors.workOrder}>{(a) => <Input {...a} value={d.workOrder} onChange={(e) => patch({ workOrder: e.target.value })} />}</Field>
        <Field label="PO no.">{(a) => <Input {...a} value={d.po} onChange={(e) => patch({ po: e.target.value })} />}</Field>
        <Field label="Scope of work" required error={errors.scope} className="sm:col-span-2">{(a) => <Input {...a} value={d.scope} onChange={(e) => patch({ scope: e.target.value })} />}</Field>
        <DeliverTo token={session.token} draft={d} patch={patch} error={errors.deliverTo} />
        <LocationSelect value={d.locationId} locations={locations} onChange={(v) => patch({ locationId: v })} error={errors.locationId} />
        <Field label="Vehicle number">{(a) => <Input {...a} value={d.vehicle} onChange={(e) => patch({ vehicle: e.target.value.toUpperCase() })} />}</Field>
        <Field label="Work starts" required error={errors.dates}>{(a) => <Input {...a} type="date" min={today()} value={d.from} onChange={(e) => patch({ from: e.target.value })} />}</Field>
        <Field label="Work ends" required>{(a) => <Input {...a} type="date" min={d.from || today()} value={d.to} onChange={(e) => patch({ to: e.target.value })} />}</Field>
        <Field label="Daily from" required error={errors.time}>{(a) => <Input {...a} type="time" value={d.startTime} onChange={(e) => patch({ startTime: e.target.value })} />}</Field>
        <Field label="Daily to" required>{(a) => <Input {...a} type="time" value={d.endTime} onChange={(e) => patch({ endTime: e.target.value })} />}</Field>
        <Field label="Coordinator name" required error={errors.coordinator}>{(a) => <Input {...a} value={d.coordinator} onChange={(e) => patch({ coordinator: e.target.value })} />}</Field>
        <Field label="Coordinator mobile" required>{(a) => <Input {...a} inputMode="numeric" maxLength={10} value={d.coordinatorMobile} onChange={(e) => patch({ coordinatorMobile: e.target.value.replace(/\D/g, '') })} />}</Field>
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        <h2 className="text-sm font-semibold text-navy">2. Workers</h2>
        {d.workers.map((w, i) => (
          <div key={i} className="grid gap-3 rounded-lg bg-muted p-3 sm:grid-cols-2">
            <Field label={`Worker ${i + 1} name`} required>{(a) => <Input {...a} value={w.name} onChange={(e) => setWorker(i, { name: e.target.value })} />}</Field>
            <Field label="Mobile" required>{(a) => <Input {...a} inputMode="numeric" maxLength={10} value={w.mobile} onChange={(e) => setWorker(i, { mobile: e.target.value.replace(/\D/g, '') })} />}</Field>
            <IdFields idType={w.idType} last4={w.last4} onChange={(p) => setWorker(i, p)} required />
            <Field label="Worker ID (vendor’s)">{(a) => <Input {...a} value={w.workerId} onChange={(e) => setWorker(i, { workerId: e.target.value })} />}</Field>
            <Field label="Personal tools" hint="One per line: name, quantity, brand or serial" className="sm:col-span-2">{(a) => <textarea {...a} rows={2} className="rounded-lg border border-border bg-card p-2 text-sm" value={w.tools} onChange={(e) => setWorker(i, { tools: e.target.value })} />}</Field>
            <div><Button type="button" variant="outline" size="sm" disabled={d.workers.length === 1} onClick={() => patch({ workers: d.workers.filter((_, j) => j !== i) })}>Remove worker</Button></div>
          </div>
        ))}
        {errors.workers && <p role="alert" className="text-xs font-semibold text-danger">{errors.workers}</p>}
        <div><Button type="button" variant="outline" size="sm" onClick={() => patch({ workers: [...d.workers, { ...WORKER }] })}>Add worker</Button></div>
      </Card>

      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <RowsEditor title="3. Materials and tools" rows={d.materials} onChange={(materials) => patch({ materials })} blank={MATERIAL} addLabel="Add item" error={errors.materials}
          columns={[{ key: 'name', label: 'Item' }, { key: 'category', label: 'Category' }, { key: 'qty', label: 'Quantity', type: 'number' }, { key: 'unit', label: 'Unit' }, { key: 'brand', label: 'Brand / model' }, { key: 'serial', label: 'Serial no.' }, { key: 'returnable', label: 'Returnable', type: 'checkbox' }, { key: 'returnBy', label: 'Return by', type: 'date' }, { key: 'department', label: 'Receiving department (if not returned)' }]} />
      </Card>

      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="text-sm font-semibold text-navy sm:col-span-2">4. Documents (reference numbers)</h2>
        {[['workOrder', 'Work order'], ['po', 'Purchase order'], ['challan', 'Challan'], ['gatePass', 'Gate pass']].map(([k, l]) => (
          <Field key={k} label={l}>{(a) => <Input {...a} value={d.documents[k]} onChange={(e) => patch({ documents: { ...d.documents, [k]: e.target.value } })} />}</Field>
        ))}
      </Card>
      {state.error && <Alert tone="danger">{state.error}</Alert>}
      <Button size="lg" type="submit" disabled={state.busy}>{state.busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Send request</Button>
    </form>
  )
}
