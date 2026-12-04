import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { CalendarClock, Loader2, MapPin, UserRound, XCircle } from 'lucide-react'
import { Link } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { CAN_CANCEL, CAN_RESCHEDULE, PASS_VISIBLE, START_NEW, VISIT_STATUS } from '@/mock/visitor'
import { cancelVisit, getPolicy, mockSetStatus, rescheduleVisit } from '@/api/visitorApi'
import { USE_MOCK } from '@/api/http'
import { validateSchedule } from '@/lib/schedule'
import { Alert } from './Alert'
import { formatDate } from '../validation'

const BADGE = { info: 'info', success: 'success', muted: 'muted', danger: 'danger' }

/** Status card per doc section 15. The QR appears only for APPROVED / PASS_ISSUED. */
export function PassCard({ visit, token, onChanged }) {
  const status = VISIT_STATUS[visit.status] ?? { label: visit.status, tone: 'muted', message: '' }
  const showQr = PASS_VISIBLE.includes(visit.status) && visit.passToken
  const [mode, setMode] = useState(null) // cancel | reschedule
  const [reason, setReason] = useState('')
  const [re, setRe] = useState({ date: visit.date, startTime: visit.startTime, endTime: visit.endTime })
  const [busy, setBusy] = useState(false)
  const [policy, setPolicy] = useState(null) // location policy for the reschedule checks
  const [error, setError] = useState('')

  // Same location rules as a new request (doc 11, 24.9). The mock API re-checks them.
  const reErrors = mode === 'reschedule' && policy ? validateSchedule(re, policy) : {}
  const canReschedule = !busy && policy && !Object.keys(reErrors).length && reason.trim()

  function openReschedule() {
    setMode('reschedule')
    setError('')
    getPolicy(visit.locationId).then(setPolicy).catch((err) => setError(err.message))
  }

  async function run(fn) {
    setBusy(true)
    setError('')
    try {
      onChanged(await fn())
      setMode(null)
      setReason('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <p className="text-xs text-muted-foreground">Request ID</p>
          <p className="text-lg font-bold text-navy">{visit.id}</p>
        </div>
        <Badge variant={BADGE[status.tone]}>{status.label}</Badge>
      </div>

      <div className="flex flex-col gap-4 p-5">
        <p className={cn('text-base font-semibold', status.tone === 'danger' ? 'text-danger' : 'text-foreground')}>{status.message}</p>

        {visit.status === 'REJECTED' && visit.rejectionReason && (
          <Alert tone="warning">Reason: {visit.rejectionReason}</Alert>
        )}

        {showQr && (
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-white p-5">
            <QRCodeSVG value={visit.passToken} size={220} level="M" marginSize={1} title={`QR pass for ${visit.id}`} />
            <p className="text-xs font-semibold text-slate-600">Single entry · show at the security gate</p>
          </div>
        )}

        <dl className="grid gap-2.5 text-sm">
          <div className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <dd>
              <span className="font-semibold text-navy">{visit.location}</span>
              {(visit.building || visit.gate) && (
                <span className="block text-muted-foreground">{[visit.building, visit.gate].filter(Boolean).join(' · ')}</span>
              )}
            </dd>
          </div>
          <div className="flex items-start gap-2.5">
            <CalendarClock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <dd><span className="font-semibold text-navy">{formatDate(visit.date)}</span>
              <span className="block text-muted-foreground">{visit.startTime} to {visit.endTime}</span></dd>
          </div>
          {visit.host && (
            <div className="flex items-start gap-2.5">
              <UserRound className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <dd><span className="font-semibold text-navy">{visit.host.name}</span>
                <span className="block text-muted-foreground">{visit.host.department}</span></dd>
            </div>
          )}
        </dl>

        {showQr && (
          <ul className="list-disc space-y-1 rounded-xl bg-muted py-3 pr-3 pl-8 text-sm text-muted-foreground">
            <li>Arrive within your time window and carry a photo ID.</li>
            <li>The pass works for one entry only.</li>
            <li>A copy of this pass has been sent to {visit.email || 'your email'}.</li>
          </ul>
        )}

        {error && <Alert tone="danger">{error}</Alert>}

        {mode === 'cancel' && (
          <div className="grid gap-3 rounded-xl bg-muted/60 p-4">
            <Field label="Reason for cancelling" required>
              {(a) => <Textarea {...a} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />}
            </Field>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setMode(null)} disabled={busy}>Keep visit</Button>
              <Button className="flex-1 bg-danger hover:bg-danger/90" disabled={busy || !reason.trim()}
                onClick={() => run(() => cancelVisit(token, visit.id, reason))}>
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Cancel visit
              </Button>
            </div>
          </div>
        )}

        {mode === 'reschedule' && (
          <div className="grid gap-3 rounded-xl bg-muted/60 p-4">
            <p className="text-sm text-muted-foreground">Your host will need to approve the new time. This pass stops working once you reschedule.</p>
            <Field label="New date" required error={reErrors.date}>
              {(a) => <Input {...a} type="date" value={re.date} onChange={(e) => setRe({ ...re, date: e.target.value })} />}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start time" required error={reErrors.startTime}>
                {(a) => <Input {...a} type="time" value={re.startTime} onChange={(e) => setRe({ ...re, startTime: e.target.value })} />}
              </Field>
              <Field label="End time" required error={reErrors.endTime}>
                {(a) => <Input {...a} type="time" value={re.endTime} onChange={(e) => setRe({ ...re, endTime: e.target.value })} />}
              </Field>
            </div>
            <Field label="Reason for rescheduling" required>
              {(a) => <Input {...a} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />}
            </Field>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setMode(null)} disabled={busy}>Back</Button>
              <Button className="flex-1" disabled={!canReschedule}
                onClick={() => run(() => rescheduleVisit(token, visit.id, { ...re, reason }))}>
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Request new time
              </Button>
            </div>
          </div>
        )}

        {!mode && (
          <div className="flex flex-wrap gap-2">
            {CAN_RESCHEDULE.includes(visit.status) && (
              <Button variant="outline" onClick={openReschedule}><CalendarClock className="size-4" aria-hidden="true" /> Reschedule</Button>
            )}
            {CAN_CANCEL.includes(visit.status) && (
              <Button variant="outline" className="text-danger" onClick={() => setMode('cancel')}><XCircle className="size-4" aria-hidden="true" /> Cancel visit</Button>
            )}
            {START_NEW.includes(visit.status) && (
              <Link to="/visit/register" className={cn(buttonVariants())}>Start a new request</Link>
            )}
          </div>
        )}

        {USE_MOCK && (
          <label className="flex items-center gap-2 rounded-lg border border-dashed border-warning px-3 py-2 text-xs text-warning">
            Mock only, preview status:
            <select className="rounded border border-border bg-card px-1 py-0.5 text-foreground" value={visit.status}
              onChange={(e) => run(() => mockSetStatus(token, visit.id, e.target.value))}>
              {Object.keys(VISIT_STATUS).map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        )}
      </div>
    </Card>
  )
}
