import { useEffect, useState } from 'react'
import { ArrowLeft, CalendarClock, CircleX, MapPin, Phone, ShieldCheck, Ticket, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { canChangeVisit, getRequest } from '@/api/hostApi'
import { REJECTION_CODES } from '@/mock/host'
import { STATUS, formatStamp, formatWaiting, formatWindow } from '../lib'
import { StatusBadge, VisitorPhoto } from './Common'
import { GoodsHoldList } from './GoodsHoldList'
import { ApproveDialog, CancelDialog, RejectDialog, RescheduleDialog } from './ActionDialogs'

const SUCCESS = {
  approve: (r) => `Approved. ${r.visitor.name} will get the QR pass by email.`,
  reject: (r) => `Rejected. ${r.visitor.name} will be told by email.`,
  cancel: (r) => `Visit cancelled. ${r.visitor.name} will be told by email.`,
  reschedule: (r) => `Rescheduled. ${r.visitor.name} will get a new pass by email.`,
}

/**
 * Request detail. A side panel on desktop and a full screen on phones.
 * Opened from any list, or straight from the approval email's link (?request=…).
 */
export function RequestDetailPanel({ id, onClose, onChanged }) {
  const [state, setState] = useState({ id: null, request: null, error: null })
  const [dialog, setDialog] = useState(null) // 'approve' | 'reject' | 'cancel' | 'reschedule'

  useEffect(() => {
    let alive = true
    getRequest(id)
      .then((request) => alive && setState({ id, request, error: null }))
      .catch((error) => alive && setState({ id, request: null, error }))
    return () => { alive = false }
  }, [id])

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !dialog) onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, dialog])

  const r = state.id === id ? state.request : null
  const error = state.id === id ? state.error : null

  const done = (kind) => (updated) => {
    setDialog(null)
    setState({ id, request: updated, error: null })
    onChanged(SUCCESS[kind](updated))
  }

  const isPending = r?.status === 'PENDING_HOST_APPROVAL'
  const canChange = r && canChangeVisit(r)

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={r ? `Request ${r.id}` : 'Request detail'}
        className="flex h-full w-full flex-col bg-card shadow-2xl md:max-w-xl md:border-l md:border-border"
      >
        <header className="flex items-center gap-3 border-b border-border px-4 py-3 md:px-6">
          <button type="button" onClick={onClose} aria-label="Back" className="rounded-lg p-1.5 hover:bg-muted md:hidden">
            <ArrowLeft className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">Visit request</p>
            <p className="truncate font-semibold">{r?.id ?? id}</p>
          </div>
          {r && <StatusBadge status={r.status} overdue={r.isOverdue} />}
          <button type="button" onClick={onClose} aria-label="Close" className="hidden rounded-lg p-1.5 hover:bg-muted md:block">
            <X className="size-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-5 md:px-6">
          {error && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error.message}</p>}
          {!r && !error && <div className="h-40 animate-pulse rounded-xl bg-muted" aria-label="Loading" />}
          {r && <Detail r={r} />}
        </div>

        {r && (isPending || canChange) && (
          <footer className="grid grid-cols-2 gap-3 border-t border-border px-4 py-4 md:px-6">
            {isPending ? (
              <>
                <Button variant="outline" className="h-12 border-danger text-danger hover:bg-danger/10" onClick={() => setDialog('reject')}>
                  <CircleX className="size-5" aria-hidden="true" /> Reject
                </Button>
                <Button className="h-12" onClick={() => setDialog('approve')}>
                  <ShieldCheck className="size-5" aria-hidden="true" /> Approve
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" className="h-12 border-danger text-danger hover:bg-danger/10" onClick={() => setDialog('cancel')}>
                  Cancel visit
                </Button>
                <Button variant="outline" className="h-12" onClick={() => setDialog('reschedule')}>
                  <CalendarClock className="size-5" aria-hidden="true" /> Reschedule
                </Button>
              </>
            )}
          </footer>
        )}
      </aside>

      {r && dialog === 'approve' && <ApproveDialog request={r} onClose={() => setDialog(null)} onDone={done('approve')} />}
      {r && dialog === 'reject' && <RejectDialog request={r} onClose={() => setDialog(null)} onDone={done('reject')} />}
      {r && dialog === 'cancel' && <CancelDialog request={r} onClose={() => setDialog(null)} onDone={done('cancel')} />}
      {r && dialog === 'reschedule' && <RescheduleDialog request={r} onClose={() => setDialog(null)} onDone={done('reschedule')} />}
    </div>
  )
}

function Detail({ r }) {
  const rejection = r.rejection && REJECTION_CODES.find((c) => c.code === r.rejection.code)
  return (
    <div className="space-y-6">
      <section className="flex items-center gap-4">
        <VisitorPhoto visitor={r.visitor} size="lg" />
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-navy">{r.visitor.name}</h2>
          <p className="text-sm text-muted-foreground">{r.visitor.company}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm">
            <Phone className="size-4 text-muted-foreground" aria-hidden="true" />
            {r.visitor.mobile} <span className="text-xs text-success">OTP verified</span>
          </p>
        </div>
      </section>

      {r.status === 'PENDING_HOST_APPROVAL' && (
        <p className={`rounded-lg px-3 py-2 text-sm ${r.needsFollowUp ? 'bg-danger/10 text-danger' : 'bg-warning-soft text-warning'}`}>
          Waiting for your decision for {formatWaiting(r.waitingMin)}.
          {r.needsFollowUp && ' Reception will follow up with you.'}
        </p>
      )}
      {r.isOverdue && (
        <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">The visit window has ended and the visitor hasn't checked out.</p>
      )}

      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Item label="Purpose">{r.purpose}</Item>
        <Item label="When">{formatWindow(r)}</Item>
        <Item label="Location" icon={MapPin}>{r.location}</Item>
        {r.passId && <Item label="Pass" icon={Ticket}>{r.passId}</Item>}
        {r.remarks && <Item label="Visitor's remarks" wide>{r.remarks}</Item>}
        {rejection && (
          <Item label="Rejection reason" wide>
            {rejection.code} {rejection.label}
            {r.rejection.remarks && <span className="mt-1 block text-muted-foreground">“{r.rejection.remarks}”</span>}
          </Item>
        )}
        {r.cancelReason && <Item label="Cancellation reason" wide>{r.cancelReason}</Item>}
      </dl>

      <GoodsHoldList visitId={r.id} />

      <section>
        <h3 className="mb-3 text-sm font-semibold text-navy">Approval history</h3>
        <ol className="space-y-0">
          {[...r.history].reverse().map((h, i) => (
            <li key={i} className="relative border-l-2 border-border pb-4 pl-4 last:pb-0">
              <span className="absolute top-1 -left-[7px] size-3 rounded-full border-2 border-card bg-primary" aria-hidden="true" />
              <p className="text-sm font-medium">{h.note}</p>
              <p className="text-xs text-muted-foreground">
                {h.actor} ({h.role}) · {formatStamp(h.at)}
                {h.to && <> · {h.from ? `${STATUS[h.from]?.label ?? h.from} → ` : ''}{STATUS[h.to]?.label ?? h.to}</>}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

function Item({ label, icon: Icon, wide, children }) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <dt className="text-xs font-semibold text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-1 flex items-start gap-1.5 text-sm">
        {Icon && <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
        <span>{children}</span>
      </dd>
    </div>
  )
}
