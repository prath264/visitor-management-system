import { ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { OtpVerify } from '../components/OtpVerify'
import { useVisitorSession } from '../VisitorSession'

/** Step 1. OTP first, so nothing is collected from an unverified number (plan recommendation). */
export function VerifyMobileStep({ onNext }) {
  const { session, signIn, signOut } = useVisitorSession()

  if (session) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3 rounded-xl bg-success-soft px-4 py-3 text-success">
          <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
          <p className="text-sm font-semibold">Mobile +91 {session.mobile} is verified.</p>
        </div>
        <Button size="lg" className="w-full" onClick={onNext}>Continue</Button>
        <button type="button" onClick={signOut} className="text-sm font-semibold text-primary-text hover:underline">
          Use a different number
        </button>
      </div>
    )
  }

  return (
    <OtpVerify
      onVerified={(mobile, token) => {
        signIn(mobile, token)
        onNext()
      }}
    />
  )
}
