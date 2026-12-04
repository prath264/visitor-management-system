import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { getLocations, getPolicy, submitVisit, uploadPhoto } from '@/api/visitorApi'
import { Alert } from './components/Alert'
import { Stepper } from './components/Stepper'
import { DetailsStep } from './steps/DetailsStep'
import { LocationStep } from './steps/LocationStep'
import { ReviewStep } from './steps/ReviewStep'
import { VerifyMobileStep } from './steps/VerifyMobileStep'
import { VisitStep } from './steps/VisitStep'
import { validateDetails, validateLocation, validateVisit } from './validation'
import { useVisitorSession } from './VisitorSession'

const STEPS = ['Verify mobile', 'Visit and location', 'Your details', 'Host and visit', 'Review and submit']
const TITLES = [
  'Verify your mobile number',
  'Where are you visiting?',
  'Tell us about yourself',
  'Whom are you meeting, and when?',
  'Check your details',
]

/** /visit/register: the 5-step Normal Visitor wizard (Visitor Page Plan, screens 2 to 6). */
export function RegisterPage() {
  const navigate = useNavigate()
  const { session, draft, setDraft, clearDraft, photo } = useVisitorSession()
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState({})
  const [locations, setLocations] = useState([])
  const [policy, setPolicy] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [reload, setReload] = useState(0)
  const headingRef = useRef(null)

  useEffect(() => {
    getLocations().then(setLocations).catch(() => setLoadError('We could not load Acme locations. Check your connection and try again.'))
  }, [reload])

  useEffect(() => {
    if (!draft.locationId) return
    let cancelled = false
    getPolicy(draft.locationId)
      .then((p) => { if (!cancelled) { setPolicy({ ...p, locationId: draft.locationId }); setLoadError('') } })
      .catch((err) => { if (!cancelled) setLoadError(err.message) })
    return () => { cancelled = true }
  }, [draft.locationId, reload])

  // Lost the in-memory session (refresh): go back to OTP. The draft is kept.
  const current = !session ? 0 : step
  const activePolicy = policy?.locationId === draft.locationId ? policy : null

  function go(n) {
    setErrors({})
    setStep(n)
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      headingRef.current?.focus()
    })
  }

  function validate() {
    if (current === 1) return validateLocation(draft, activePolicy)
    if (current === 2) return validateDetails(draft, activePolicy, photo)
    if (current === 3) return validateVisit(draft, activePolicy)
    if (current === 4) {
      const all = { ...validateLocation(draft, activePolicy), ...validateDetails(draft, activePolicy, photo), ...validateVisit(draft, activePolicy) }
      if (activePolicy.declarationText && !draft.declarationAccepted) all.declaration = 'Please accept the declaration to submit.'
      return all
    }
    return {}
  }

  async function next() {
    if (current >= 1 && !activePolicy) {
      setErrors(validateLocation(draft, null))
      return
    }
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) {
      requestAnimationFrame(() => document.querySelector('[aria-invalid="true"], [role="alert"]')?.focus?.())
      return
    }
    if (current < 4) return go(current + 1)

    setSubmitting(true)
    setSubmitError('')
    try {
      let photoKey = null
      if (photo) photoKey = (await uploadPhoto(session.token, photo)).photoKey
      const r = await submitVisit(session.token, { ...draft, photoKey })
      clearDraft()
      navigate(`/visit/pass?id=${encodeURIComponent(r.id)}&new=1`, { replace: true })
    } catch (err) {
      setSubmitError(err.message || 'We could not submit your request. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  // Editing a field clears its error straight away.
  const clearErrors = (...keys) => setErrors((e) => {
    if (!keys.some((k) => k in e)) return e
    const n = { ...e }
    keys.forEach((k) => delete n[k])
    return n
  })
  const update = (patch) => {
    setDraft(patch)
    clearErrors(...Object.keys(patch), ...(patch.declarationAccepted !== undefined ? ['declaration'] : []))
  }
  const stepProps = { draft, setDraft: update, clearErrors, policy: activePolicy, locations, errors }
  const needsPolicy = current >= 2

  return (
    <div>
      <button type="button" onClick={() => (current > 0 ? go(current - 1) : navigate('/visit'))}
        className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-primary-text hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> Back
      </button>
      <Stepper steps={STEPS} current={current} onJump={go} />
      <Card className="p-5">
        <h1 ref={headingRef} tabIndex={-1} className="mb-4 text-xl font-bold text-navy outline-none">{TITLES[current]}</h1>

        {loadError && (
          <Alert tone="danger" className="mb-4"
            action={<button type="button" onClick={() => setReload((n) => n + 1)} className="font-bold underline">Retry</button>}>
            {loadError}
          </Alert>
        )}

        {current === 0 && <VerifyMobileStep onNext={() => go(1)} />}
        {current === 1 && <LocationStep {...stepProps} />}
        {needsPolicy && !activePolicy && !loadError && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading…</p>
        )}
        {current === 2 && activePolicy && <DetailsStep {...stepProps} />}
        {current === 3 && activePolicy && <VisitStep {...stepProps} />}
        {current === 4 && activePolicy && <ReviewStep {...stepProps} onEdit={go} />}

        {submitError && <Alert tone="danger" className="mt-4">{submitError}</Alert>}

        {current > 0 && (
          <div className="mt-6 flex gap-3">
            <Button size="lg" variant="outline" onClick={() => go(current - 1)} disabled={submitting}>Back</Button>
            <Button size="lg" className="flex-1" onClick={next} disabled={submitting || (needsPolicy && !activePolicy)}>
              {submitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {current === 4 ? 'Submit request' : 'Continue'}
            </Button>
          </div>
        )}
      </Card>
    </div>
  )
}
