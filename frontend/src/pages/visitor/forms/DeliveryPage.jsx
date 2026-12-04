import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { submitRequest } from '@/api/requestsApi'
import { uploadPhoto } from '@/api/visitorApi'
import { Alert } from '../components/Alert'
import { CameraCapture } from '../components/CameraCapture'
import { useVisitorSession } from '../VisitorSession'
import { DeliverTo, IdFields, LocationSelect, HostRaisedNote, OtpGate, RowsEditor, SubmitResult } from './shared'
import { last4Valid, last4Message } from './idRules'
import { useDraft, useLocations } from './hooks'

const INITIAL = { fullName: '', company: '', idType: '', last4: '', deliverMode: 'employee', hostId: '', hostLabel: '', department: '', locationId: '', date: '', startTime: '', endTime: '', items: [{ name: '', qty: 1 }] }
const today = () => new Date().toISOString().slice(0, 10)

/** V4. Goods delivery where the person enters. Approved by the host or Department Approver only (D1, D3). ASSUMPTION (Q8): the vendor raises it through OTP. */
export function DeliveryPage({ hostRaised = false }) {
  return <OtpGate title="Delivery with goods: you will enter the premises" hostRaised={hostRaised}>{(session) => <Form session={session} />}</OtpGate>
}

function Form({ session }) {
  const { photo, setPhoto } = useVisitorSession()
  const locations = useLocations()
  const [d, patch, clear] = useDraft('vms.draft.delivery', INITIAL)
  const [errors, setErrors] = useState({})
  const [state, setState] = useState({ busy: false, error: '', result: null })

  function validate() {
    const e = {}
    if (!/^[A-Za-z][A-Za-z .'-]{1,79}$/.test(d.fullName.trim())) e.fullName = 'Enter your full name (letters only).'
    if (!d.company.trim()) e.company = 'Enter the company.'
    if (d.last4 && !last4Valid(d.idType, d.last4)) e.last4 = last4Message(d.idType)
    if (!d.idType !== !d.last4) e.idType = 'Give both the ID type and the last 4 digits, or neither.'
    if (d.deliverMode === 'employee' ? !d.hostId : !d.department) e.deliverTo = 'Choose who the delivery is for.'
    if (d.deliverMode === 'employee' && d.hostId && !d.department) e.deliverTo = 'Department missing: choose their department instead.'
    if (!d.locationId) e.locationId = 'Choose the location.'
    if (!d.date || d.date < today()) e.date = 'Choose today or a later date.'
    if (!d.startTime || !d.endTime || d.endTime <= d.startTime) e.time = 'Choose a start time and a later end time.'
    if (d.items.some((i) => !i.name.trim() || !(i.qty > 0))) e.items = 'Every item needs a name and a quantity above zero.'
    if (!photo && !session.onBehalf) e.photo = 'Take your live photo.'
    return e
  }

  async function submit(ev) {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    setState({ busy: true, error: '', result: null })
    try {
      const { photoKey } = session.onBehalf ? { photoKey: undefined } : await uploadPhoto(session.token, photo)
      const result = await submitRequest(session.token, 'delivery', { ...d, raisedBy: session.onBehalf ? 'host' : 'visitor', deliverToLabel: d.hostLabel, photoKey })
      clear(); setPhoto(null)
      setState({ busy: false, error: '', result })
    } catch (err) {
      setState({ busy: false, error: err.message, result: null })
    }
  }

  if (state.result) return <SubmitResult id={state.result.id} text={session.onBehalf ? 'Sent. You approve it yourself from your Approvals page.' : "Your host or department approver has been asked. You will get your QR pass once they approve. Do not come before that."} {...(session.onBehalf ? { linkTo: '/host', linkLabel: 'Back to my home' } : {})} />
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {session.onBehalf && <HostRaisedNote />}
      <h1 className="text-xl font-bold text-navy">Delivery with goods: you will enter</h1>
      {!session.onBehalf && <Alert tone="info">Mobile +91 {session.mobile} is verified. Security checks you and the goods at the gate against this list.</Alert>}
      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Full name" required error={errors.fullName}>{(a) => <Input {...a} value={d.fullName} onChange={(e) => patch({ fullName: e.target.value })} />}</Field>
        <Field label="Company" required error={errors.company}>{(a) => <Input {...a} value={d.company} onChange={(e) => patch({ company: e.target.value })} />}</Field>
        <IdFields idType={d.idType} last4={d.last4} onChange={patch} errors={errors} />
        <DeliverTo token={session.token} draft={d} patch={patch} error={errors.deliverTo} />
        <LocationSelect value={d.locationId} locations={locations} onChange={(v) => patch({ locationId: v })} error={errors.locationId} />
        <Field label="Date" required error={errors.date}>{(a) => <Input {...a} type="date" min={today()} value={d.date} onChange={(e) => patch({ date: e.target.value })} />}</Field>
        <Field label="From" required error={errors.time}>{(a) => <Input {...a} type="time" value={d.startTime} onChange={(e) => patch({ startTime: e.target.value })} />}</Field>
        <Field label="To" required>{(a) => <Input {...a} type="time" value={d.endTime} onChange={(e) => patch({ endTime: e.target.value })} />}</Field>
        <RowsEditor title="Material list" rows={d.items} onChange={(items) => patch({ items })} blank={{ name: '', qty: 1 }} addLabel="Add item" error={errors.items}
          columns={[{ key: 'name', label: 'Item' }, { key: 'qty', label: 'Quantity', type: 'number' }]} />
      </Card>
      {!session.onBehalf && (
      <Card className="p-5"><h2 className="mb-3 text-sm font-semibold text-navy">Your live photo</h2><CameraCapture value={photo} onChange={setPhoto} error={errors.photo} /></Card>
      )}
      {state.error && <Alert tone="danger">{state.error}</Alert>}
      <Button size="lg" type="submit" disabled={state.busy}>{state.busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Send request</Button>
    </form>
  )
}
