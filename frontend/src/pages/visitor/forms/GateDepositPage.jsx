import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { submitRequest } from '@/api/requestsApi'
import { Alert } from '../components/Alert'
import { DeliverTo, LocationSelect, HostRaisedNote, OtpGate, RowsEditor, SubmitResult } from './shared'
import { useDraft, useLocations } from './hooks'

const INITIAL = { company: '', awb: '', deliverMode: 'employee', hostId: '', hostLabel: '', department: '', locationId: '', gate: '', date: '', senderName: '', senderMobile: '', items: [{ name: '', qty: 1 }] }
const today = () => new Date().toISOString().slice(0, 10)

/**
 * V5. Leave goods at the Security gate. No visitor pass: the delivery person never enters. Replaces the courier flow (D5).
 * ASSUMPTION (Q10): Security can also receive goods with no request in advance (see S4).
 */
export function GateDepositPage({ hostRaised = false }) {
  return <OtpGate title="Leave goods at the Security gate" hostRaised={hostRaised}>{(session) => <Form session={session} />}</OtpGate>
}

function Form({ session }) {
  const locations = useLocations()
  const [d, patch, clear] = useDraft('vms.draft.deposit', INITIAL)
  const [errors, setErrors] = useState({})
  const [state, setState] = useState({ busy: false, error: '', result: null })

  async function submit(ev) {
    ev.preventDefault()
    const e = {}
    if (!d.company.trim()) e.company = 'Enter the company.'
    if (d.deliverMode === 'employee' ? !d.hostId : !d.department) e.deliverTo = 'Choose who the goods are for.'
    if (d.deliverMode === 'employee' && d.hostId && !d.department) e.deliverTo = 'Department missing: choose their department instead.'
    if (!d.locationId) e.locationId = 'Choose the location.'
    if (!d.date || d.date < today()) e.date = 'Choose today or a later date.'
    if (d.senderMobile && !/^[6-9]\d{9}$/.test(d.senderMobile)) e.senderMobile = 'Enter a 10-digit mobile number.'
    if (d.items.some((i) => !i.name.trim() || !(i.qty > 0))) e.items = 'Every item needs a name and a quantity above zero.'
    setErrors(e)
    if (Object.keys(e).length) return
    setState({ busy: true, error: '', result: null })
    try {
      const result = await submitRequest(session.token, 'gate-deposit', { ...d, raisedBy: session.onBehalf ? 'host' : 'visitor', deliverToLabel: d.hostLabel })
      clear()
      setState({ busy: false, error: '', result })
    } catch (err) { setState({ busy: false, error: err.message, result: null }) }
  }

  if (state.result) return <SubmitResult id={state.result.id} text={session.onBehalf ? 'Sent. You approve it yourself from your Approvals page.' : "Show this reference number at the Security gate. You do not need a pass and will not enter the premises."} {...(session.onBehalf ? { linkTo: '/host', linkLabel: 'Back to my home' } : {})} />
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {session.onBehalf && <HostRaisedNote />}
      <h1 className="text-xl font-bold text-navy">Leave goods at the Security gate</h1>
      <Alert tone="info">No pass is made. Security records what arrives and hands it to the receiver.</Alert>
      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Company" required error={errors.company}>{(a) => <Input {...a} value={d.company} onChange={(e) => patch({ company: e.target.value })} />}</Field>
        <Field label="AWB / tracking number" hint="If you have one">{(a) => <Input {...a} value={d.awb} onChange={(e) => patch({ awb: e.target.value })} />}</Field>
        <DeliverTo token={session.token} draft={d} patch={patch} error={errors.deliverTo} />
        <LocationSelect value={d.locationId} locations={locations} onChange={(v) => patch({ locationId: v })} error={errors.locationId} />
        <Field label="Gate"><Input value={d.gate} onChange={(e) => patch({ gate: e.target.value })} /></Field>
        <Field label="Expected date" required error={errors.date}>{(a) => <Input {...a} type="date" min={today()} value={d.date} onChange={(e) => patch({ date: e.target.value })} />}</Field>
        <Field label="Delivery person name"><Input value={d.senderName} onChange={(e) => patch({ senderName: e.target.value })} /></Field>
        <Field label="Delivery person mobile" error={errors.senderMobile}>{(a) => <Input {...a} inputMode="numeric" maxLength={10} value={d.senderMobile} onChange={(e) => patch({ senderMobile: e.target.value.replace(/\D/g, '') })} />}</Field>
        <RowsEditor title="Material list" rows={d.items} onChange={(items) => patch({ items })} blank={{ name: '', qty: 1 }} addLabel="Add item" error={errors.items}
          columns={[{ key: 'name', label: 'Item' }, { key: 'qty', label: 'Quantity', type: 'number' }]} />
      </Card>
      {state.error && <Alert tone="danger">{state.error}</Alert>}
      <Button size="lg" type="submit" disabled={state.busy}>{state.busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Send request</Button>
    </form>
  )
}
