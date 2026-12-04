import { useEffect, useState } from 'react'
import { Loader2, Pencil, Smartphone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { sendOtp, verifyOtp } from '@/api/visitorApi'
import { USE_MOCK } from '@/api/http'
import { MOCK_OTP, OTP_RULES } from '@/mock/visitor'
import { Alert } from './Alert'

const MOBILE_RE = /^[6-9]\d{9}$/

function mmss(s) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Mobile number + OTP (doc section 5 and table 25.2). The number becomes read-only once the OTP is sent. */
export function OtpVerify({ onVerified, submitLabel = 'Verify and continue' }) {
  const [mobile, setMobile] = useState('')
  const [otp, setOtp] = useState('')
  const [phase, setPhase] = useState('mobile') // mobile | otp
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [expiresAt, setExpiresAt] = useState(0)
  const [resendAt, setResendAt] = useState(0)
  const [resendsLeft, setResendsLeft] = useState(OTP_RULES.maxResends)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (phase !== 'otp') return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [phase])

  const expiresIn = Math.max(0, Math.ceil((expiresAt - now) / 1000))
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000))

  async function requestOtp(e) {
    e?.preventDefault()
    setError('')
    if (!MOBILE_RE.test(mobile)) {
      setFieldError('Enter a valid 10-digit Indian mobile number.')
      return
    }
    setFieldError('')
    setBusy(true)
    try {
      const r = await sendOtp(mobile)
      const t = Date.now()
      setNow(t)
      setExpiresAt(t + r.expiresInSeconds * 1000)
      setResendAt(t + r.resendAfterSeconds * 1000)
      setResendsLeft(r.resendsLeft)
      setOtp('')
      setPhase('otp')
    } catch (err) {
      setError(err.message || 'We could not send the OTP. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function submitOtp(e) {
    e.preventDefault()
    setError('')
    if (otp.length !== OTP_RULES.length) {
      setFieldError(`Enter the ${OTP_RULES.length}-digit OTP.`)
      return
    }
    setFieldError('')
    setBusy(true)
    try {
      const r = await verifyOtp(mobile, otp)
      onVerified(mobile, r.token)
    } catch (err) {
      setError(err.message || 'We could not verify the OTP. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (phase === 'mobile') {
    return (
      <form onSubmit={requestOtp} noValidate className="flex flex-col gap-4">
        <Field label="Mobile number" required hint="We will send a one-time password (OTP) by SMS." error={fieldError}>
          {(a) => (
            <div className="flex">
              <span className="inline-flex h-12 items-center rounded-l-lg border border-r-0 border-border bg-muted px-3 text-base font-semibold text-muted-foreground">+91</span>
              <Input {...a} type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10}
                placeholder="98XXXXXXXX" className="rounded-l-none"
                value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} />
            </div>
          )}
        </Field>
        {error && <Alert tone="danger">{error}</Alert>}
        <Button type="submit" size="lg" disabled={busy} className="w-full">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Smartphone className="size-4" aria-hidden="true" />}
          Send OTP
        </Button>
      </form>
    )
  }

  return (
    <form onSubmit={submitOtp} noValidate className="flex flex-col gap-4">
      <div className="flex items-center justify-between rounded-lg bg-muted px-3 py-2.5 text-sm">
        <span>OTP sent to <strong className="text-navy">+91 {mobile}</strong></span>
        <button type="button" onClick={() => { setPhase('mobile'); setError('') }}
          className="inline-flex items-center gap-1 font-semibold text-primary-text hover:underline">
          <Pencil className="size-3.5" aria-hidden="true" /> Change
        </button>
      </div>
      <Field label="Enter OTP" required error={fieldError}
        hint={expiresIn > 0 ? `OTP expires in ${mmss(expiresIn)}` : 'This OTP has expired. Request a new one.'}>
        {(a) => (
          <Input {...a} type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={OTP_RULES.length}
            placeholder={'•'.repeat(OTP_RULES.length)} className="text-center text-xl tracking-[0.5em]"
            value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, OTP_RULES.length))} autoFocus />
        )}
      </Field>
      {USE_MOCK && (
        <p className="-mt-2 text-xs text-muted-foreground">Mock mode: use OTP <code className="font-bold">{MOCK_OTP}</code></p>
      )}
      {error && <Alert tone="danger">{error}</Alert>}
      <Button type="submit" size="lg" disabled={busy || expiresIn === 0} className="w-full">
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        {submitLabel}
      </Button>
      <div className="text-center text-sm">
        {resendsLeft <= 0 ? (
          <span className="text-muted-foreground">Resend limit reached.</span>
        ) : resendIn > 0 ? (
          <span className="text-muted-foreground">Resend OTP in {resendIn}s</span>
        ) : (
          <button type="button" onClick={requestOtp} disabled={busy} className="font-semibold text-primary-text hover:underline">
            Resend OTP ({resendsLeft} left)
          </button>
        )}
      </div>
    </form>
  )
}
