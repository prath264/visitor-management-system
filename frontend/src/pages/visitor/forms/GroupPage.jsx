import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { submitRequest } from '@/api/requestsApi'
import { Alert } from '../components/Alert'
import { HostSearch } from '../components/HostSearch'
import { OtpGate, LocationSelect, RowsEditor, SubmitResult } from './shared'
import { useDraft, useLocations } from './hooks'

const INITIAL = { groupName: '', organiserName: '', organiserEmail: '', hostId: '', hostLabel: '', locationId: '', purpose: '', date: '', startTime: '', endTime: '', size: 2, members: [{ name: '', mobile: '', company: '' }, { name: '', mobile: '', company: '' }] }
const MAX_GROUP = 25 // ASSUMPTION: replaced by the location policy's maximum once A4 carries it
const today = () => new Date().toISOString().slice(0, 10)

/** V6. Group visit. Each member gets their own pass. ASSUMPTION: members add their own photo later through a link (needs Acme OK). */
export function GroupPage() {
  return <OtpGate title="Group visit">{(session) => <Form session={session} />}</OtpGate>
}

function Form({ session }) {
  const locations = useLocations()
  const [d, patch, clear] = useDraft('vms.draft.group', INITIAL)
  const [errors, setErrors] = useState({})
  const [state, setState] = useState({ busy: false, error: '', result: null })

  async function submit(ev) {
    ev.preventDefault()
    const e = {}
    if (!d.groupName.trim()) e.groupName = 'Give the group a name.'
    if (!/^[A-Za-z][A-Za-z .'-]{1,79}$/.test(d.organiserName.trim())) e.organiserName = 'Enter the organiser’s full name.'
    if (!d.hostId) e.hostId = 'Choose the host.'
    if (!d.locationId) e.locationId = 'Choose the location.'
    if (!d.purpose.trim()) e.purpose = 'Say what the visit is for.'
    if (!d.date || d.date < today()) e.date = 'Choose today or a later date.'
    if (!d.startTime || !d.endTime || d.endTime <= d.startTime) e.time = 'Choose a start time and a later end time.'
    if (!(d.size >= 2 && d.size <= MAX_GROUP)) e.size = `A group is 2 to ${MAX_GROUP} people.`
    else if (d.members.length !== d.size) e.members = `You said ${d.size} people but listed ${d.members.length}. They must match.`
    else if (d.members.some((m) => !m.name.trim())) e.members = 'Every member needs a name.'
    setErrors(e)
    if (Object.keys(e).length) return
    setState({ busy: true, error: '', result: null })
    try {
      const result = await submitRequest(session.token, 'group', d)
      clear()
      setState({ busy: false, error: '', result })
    } catch (err) { setState({ busy: false, error: err.message, result: null }) }
  }

  if (state.result) return <SubmitResult id={state.result.id} text="The host has been asked. Each member gets a pass once approved." />
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <h1 className="text-xl font-bold text-navy">Group visit</h1>
      <Alert tone="info">Mobile +91 {session.mobile} is verified. You are the organiser.</Alert>
      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Group name" required error={errors.groupName}>{(a) => <Input {...a} value={d.groupName} onChange={(e) => patch({ groupName: e.target.value })} />}</Field>
        <Field label="Organiser name" required error={errors.organiserName}>{(a) => <Input {...a} value={d.organiserName} onChange={(e) => patch({ organiserName: e.target.value })} />}</Field>
        <Field label="Organiser email" hint="Passes are sent here until WhatsApp is available">{(a) => <Input {...a} type="email" value={d.organiserEmail} onChange={(e) => patch({ organiserEmail: e.target.value })} />}</Field>
        <Field label="Host" required error={errors.hostId}>{(a) => <HostSearch token={session.token} value={d.hostId} label={d.hostLabel} fieldProps={a} onSelect={(h) => patch({ hostId: h?.id ?? '', hostLabel: h ? `${h.name}, ${h.department}` : '' })} />}</Field>
        <LocationSelect value={d.locationId} locations={locations} onChange={(v) => patch({ locationId: v })} error={errors.locationId} />
        <Field label="Purpose" required error={errors.purpose}>{(a) => <Input {...a} value={d.purpose} onChange={(e) => patch({ purpose: e.target.value })} />}</Field>
        <Field label="Date" required error={errors.date}>{(a) => <Input {...a} type="date" min={today()} value={d.date} onChange={(e) => patch({ date: e.target.value })} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From" required error={errors.time}>{(a) => <Input {...a} type="time" value={d.startTime} onChange={(e) => patch({ startTime: e.target.value })} />}</Field>
          <Field label="To" required>{(a) => <Input {...a} type="time" value={d.endTime} onChange={(e) => patch({ endTime: e.target.value })} />}</Field>
        </div>
        <Field label="Expected group size" required error={errors.size}>{(a) => <Input {...a} type="number" min={2} max={MAX_GROUP} value={d.size} onChange={(e) => patch({ size: Number(e.target.value) })} />}</Field>
        <RowsEditor title="Members" rows={d.members} onChange={(members) => patch({ members })} blank={{ name: '', mobile: '', company: '' }} addLabel="Add member" error={errors.members}
          columns={[{ key: 'name', label: 'Full name' }, { key: 'mobile', label: 'Mobile (optional)' }, { key: 'company', label: 'Company (optional)' }]} />
      </Card>
      {state.error && <Alert tone="danger">{state.error}</Alert>}
      <Button size="lg" type="submit" disabled={state.busy}>{state.busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Send request</Button>
    </form>
  )
}
