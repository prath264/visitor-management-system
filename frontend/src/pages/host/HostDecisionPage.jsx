import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { AstryxProvider } from '@/components/astryx/AstryxProvider'
import { Card } from '@/components/ui/card'
import { decideAction, previewAction } from '@/api/hostActionApi'
import { formatWindow } from './lib'

const ERRORS = {
  ALREADY_DECIDED: ['info', 'Already decided', 'This visit is no longer waiting for your approval.'],
  TOKEN_EXPIRED: ['warning', 'This link has expired', 'Open VAMS and decide from My Approvals instead.'],
  NOT_ASSIGNED_HOST: ['error', 'Not your visit', 'Only the host named on this visit can decide it.'],
}

function Row({ label, children }) {
  return (
    <div className="flex justify-between gap-4 border-b border-border py-2 text-sm last:border-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  )
}

/**
 * H5. Email action landing: /host/decision?token=...&action=approve|reject (the link the backend puts in the email).
 * Opening the link only shows the request; nothing is decided until the host presses a button.
 */
export function HostDecisionPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [mode, setMode] = useState(params.get('action') === 'reject' ? 'reject' : 'view')
  const [state, setState] = useState({ phase: 'loading', visit: null, error: null, result: null })
  const [remarks, setRemarks] = useState('')
  const [formError, setFormError] = useState('')

  useEffect(() => {
    let live = true
    if (!token) {
      setState({ phase: 'error', visit: null, error: { code: 'BAD_LINK' }, result: null })
      return undefined
    }
    previewAction(token)
      .then((visit) => live && setState({ phase: 'ready', visit, error: null, result: null }))
      .catch((error) => live && setState({ phase: 'error', visit: null, error, result: null }))
    return () => { live = false }
  }, [token])

  async function decide(decision) {
    if (decision === 'REJECT' && remarks.trim().length < 3) return setFormError('Give a reason. The visitor will see it.')
    setFormError('')
    try {
      const result = await decideAction(token, decision, remarks.trim())
      setState((s) => ({ ...s, phase: 'done', result }))
    } catch (error) {
      setState((s) => ({ ...s, phase: 'error', error }))
    }
  }

  const { phase, visit, error, result } = state
  const [tone, title, text] = ERRORS[error?.code] ?? ['error', 'We could not open this request', error?.code === 'BAD_LINK' ? 'This link is not complete. Use the button in your email.' : (error?.message ?? 'Please try again.')]

  return (
    <AstryxProvider>
      <div className="mx-auto flex max-w-xl flex-col gap-4">
        <h1 className="text-2xl font-bold text-navy">Visitor request</h1>
        {phase === 'loading' && <p className="text-sm text-muted-foreground">Loading the request…</p>}
        {phase === 'error' && <Banner status={tone} title={title} description={text} />}
        {phase === 'done' && (
          <Banner status={result.decision === 'APPROVE' ? 'success' : 'info'}
            title={result.decision === 'APPROVE' ? 'Approved' : 'Rejected'} description={result.message} />
        )}
        {phase === 'ready' && visit && (
          <Card className="flex flex-col gap-4 p-5">
            <dl>
              <Row label="Request">{visit.requestId}</Row>
              <Row label="Visitor">{visit.visitor.name}{visit.visitor.company ? `, ${visit.visitor.company}` : ''}</Row>
              <Row label="Mobile">{visit.visitor.mobile}</Row>
              <Row label="When">{formatWindow({ date: visit.date, from: visit.startTime, to: visit.endTime })}</Row>
              <Row label="Where">{[visit.location, visit.building, visit.gate].filter(Boolean).join(', ')}</Row>
              <Row label="Purpose">{visit.purpose}</Row>
              {visit.remarks && <Row label="Remarks">{visit.remarks}</Row>}
            </dl>
            {mode === 'reject' ? (
              <div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1 text-sm font-semibold" htmlFor="reason">
                  Reason for rejecting
                  <textarea id="reason" rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)}
                    className="rounded-lg border border-border bg-card p-2 text-sm font-normal" />
                </label>
                {formError && <p className="text-sm text-danger">{formError}</p>}
                <div className="flex gap-2">
                  <Button label="Confirm reject" variant="destructive" clickAction={() => decide('REJECT')} />
                  <Button label="Back" variant="ghost" onClick={() => setMode('view')} />
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <Button label="Approve" variant="primary" clickAction={() => decide('APPROVE')} />
                <Button label="Reject…" variant="secondary" onClick={() => setMode('reject')} />
              </div>
            )}
          </Card>
        )}
      </div>
    </AstryxProvider>
  )
}
