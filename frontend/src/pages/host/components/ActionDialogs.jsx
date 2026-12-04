import { useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { approveRequest, cancelVisit, rejectRequest, rescheduleVisit } from '@/api/hostApi'
import { REJECTION_CODES, REMARKS_REQUIRED_CODE } from '@/mock/host'
import { formatWindow, todayIso } from '../lib'
import { Field } from '@/components/ui/field'
import { Modal, inputClass } from './Common'

/* Every action here is final in the UI: there is no Undo. [Rec]
   ASSUMPTION (Q1): changing a decision later is a separate audited action, not built in phase 1. */

function useSubmit(action, onDone) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const run = async (...args) => {
    setBusy(true)
    setError(null)
    try {
      const result = await action(...args)
      onDone(result)
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}

function ErrorNote({ error }) {
  if (!error) return null
  return (
    <p role="alert" className="flex items-start gap-2 rounded-lg bg-danger/10 px-3 py-2 text-sm font-medium text-danger">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {error}
    </p>
  )
}

const bigButton = 'h-12 sm:h-10'

export function ApproveDialog({ request, onClose, onDone }) {
  const { busy, error, run } = useSubmit(() => approveRequest(request.id), onDone)
  return (
    <Modal
      title="Approve this visit?"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="outline" className={bigButton} onClick={onClose} disabled={busy}>Go back</Button>
          <Button className={bigButton} onClick={() => run()} disabled={busy}>{busy ? 'Approving…' : 'Approve'}</Button>
        </>
      }
    >
      <p className="text-sm">
        <span className="font-semibold">{request.visitor.name}</span> ({request.visitor.company}), {formatWindow(request)}.
      </p>
      <p className="text-sm text-muted-foreground">The visitor will get a QR pass by email. There is no further approval step.</p>
      <p className="text-xs text-muted-foreground">You can't undo this. If plans change, cancel or reschedule the visit instead.</p>
      <ErrorNote error={error} />
    </Modal>
  )
}

export function RejectDialog({ request, onClose, onDone }) {
  const [code, setCode] = useState(REJECTION_CODES[0].code)
  const [remarks, setRemarks] = useState('')
  const [internalRemarks, setInternalRemarks] = useState('')
  const [touched, setTouched] = useState(false)
  const { busy, error, run } = useSubmit(() => rejectRequest(request.id, { code, remarks, internalRemarks }), onDone)

  const remarksRequired = code === REMARKS_REQUIRED_CODE
  const remarksMissing = remarksRequired && !remarks.trim()

  const submit = () => {
    setTouched(true)
    if (!remarksMissing) run()
  }

  return (
    <Modal
      title="Reject this visit"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="outline" className={bigButton} onClick={onClose} disabled={busy}>Go back</Button>
          <Button className={`${bigButton} bg-danger text-white hover:bg-danger/90`} onClick={submit} disabled={busy}>
            {busy ? 'Rejecting…' : 'Reject visit'}
          </Button>
        </>
      }
    >
      <p className="text-sm">
        <span className="font-semibold">{request.visitor.name}</span> ({request.visitor.company}), {formatWindow(request)}.
      </p>
      <Field label="Reason" required>
        <select className={inputClass} value={code} onChange={(e) => setCode(e.target.value)} disabled={busy}>
          {REJECTION_CODES.map((c) => (
            <option key={c.code} value={c.code}>{c.code} {c.label}</option>
          ))}
        </select>
      </Field>
      <Field
        label="Remarks for the visitor"
        required={remarksRequired}
        hint={remarksRequired ? 'Required for "Other". The visitor sees this.' : 'The visitor sees this.'}
        error={touched && remarksMissing ? 'Add remarks to explain "Other".' : null}
      >
        <textarea rows={3} className={inputClass} value={remarks} onChange={(e) => setRemarks(e.target.value)} disabled={busy} />
      </Field>
      <Field label="Internal remarks" hint="Never shown to the visitor.">
        <textarea rows={2} className={inputClass} value={internalRemarks} onChange={(e) => setInternalRemarks(e.target.value)} disabled={busy} />
      </Field>
      <p className="text-xs text-muted-foreground">The request stays in history with this reason. You can't undo a rejection.</p>
      <ErrorNote error={error} />
    </Modal>
  )
}

export function CancelDialog({ request, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)
  const { busy, error, run } = useSubmit(() => cancelVisit(request.id, { reason }), onDone)
  const missing = !reason.trim()

  return (
    <Modal
      title="Cancel this visit"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="outline" className={bigButton} onClick={onClose} disabled={busy}>Keep the visit</Button>
          <Button
            className={`${bigButton} bg-danger text-white hover:bg-danger/90`}
            onClick={() => { setTouched(true); if (!missing) run() }}
            disabled={busy}
          >
            {busy ? 'Cancelling…' : 'Cancel visit'}
          </Button>
        </>
      }
    >
      <p className="text-sm">
        <span className="font-semibold">{request.visitor.name}</span>, {formatWindow(request)}.
        {request.passId ? ' Their pass will stop working and they will be told by email.' : ' They will be told by email.'}
      </p>
      <Field label="Reason" required hint="The visitor sees this." error={touched && missing ? 'Give a reason for cancelling.' : null}>
        <textarea rows={3} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy} />
      </Field>
      <ErrorNote error={error} />
    </Modal>
  )
}

export function RescheduleDialog({ request, onClose, onDone }) {
  const [form, setForm] = useState({ date: request.date, from: request.from, to: request.to, reason: '' })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const { busy, error, setError, run } = useSubmit(() => rescheduleVisit(request.id, form), onDone)

  const submit = () => {
    if (!form.reason.trim()) return setError('Give a reason for rescheduling.')
    if (form.to <= form.from) return setError('The end time must be after the start time.')
    run()
  }

  return (
    <Modal
      title="Reschedule this visit"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="outline" className={bigButton} onClick={onClose} disabled={busy}>Go back</Button>
          <Button className={bigButton} onClick={submit} disabled={busy}>{busy ? 'Saving…' : 'Reschedule'}</Button>
        </>
      }
    >
      <p className="text-sm">
        Now: <span className="font-semibold">{formatWindow(request)}</span>.
        {request.passId && ' The current pass will stop working.'}
        ' The visitor gets a new pass by email.'
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Date" required>
          <input type="date" min={todayIso()} className={inputClass} value={form.date} onChange={set('date')} disabled={busy} />
        </Field>
        <Field label="From" required>
          <input type="time" className={inputClass} value={form.from} onChange={set('from')} disabled={busy} />
        </Field>
        <Field label="To" required>
          <input type="time" className={inputClass} value={form.to} onChange={set('to')} disabled={busy} />
        </Field>
      </div>
      <Field label="Reason" required hint="The visitor sees this.">
        <textarea rows={2} className={inputClass} value={form.reason} onChange={set('reason')} disabled={busy} />
      </Field>
      <ErrorNote error={error} />
    </Modal>
  )
}
