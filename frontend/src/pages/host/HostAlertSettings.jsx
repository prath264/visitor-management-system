import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { getAlertSettings, saveAlertSettings } from '@/api/hostApi'
import { PageTitle, Toast } from './components/Common'
import { useToast } from './hooks'

const OPTIONS = [
  {
    key: 'checkedIn',
    title: 'Visitor checked in',
    text: 'An email when your visitor checks in at the gate (where the location has this turned on).',
  },
  {
    key: 'overdue',
    title: 'Overdue or no-show',
    text: "An email when your visitor stays past the visit window, or doesn't arrive.",
  },
]

/** Alert settings: [Doc] 17. Email only until WhatsApp is approved. */
export function HostAlertSettings() {
  const [settings, setSettings] = useState(null)
  const [saved, setSaved] = useState(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useToast()

  useEffect(() => {
    getAlertSettings().then((s) => { setSettings(s); setSaved(s) })
  }, [])

  const dirty = settings && saved && OPTIONS.some((o) => settings[o.key] !== saved[o.key])

  const save = async () => {
    setBusy(true)
    const s = await saveAlertSettings(settings)
    setSaved(s)
    setSettings(s)
    setBusy(false)
    setToast('Alert settings saved.')
  }

  return (
    <>
      <Link to="/host" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-primary-text hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> Home
      </Link>
      <PageTitle title="Alert settings" subtitle="Choose which emails you get about your visitors." />

      <Card className="max-w-2xl divide-y divide-border">
        <div className="flex items-start gap-4 p-5">
          <Mail className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <p className="font-semibold">Approval requests</p>
            <p className="text-sm text-muted-foreground">
              Always on. You get an email with a link to review each request that needs your decision.
            </p>
          </div>
        </div>

        {OPTIONS.map((o) => (
          <label key={o.key} className="flex cursor-pointer items-start gap-4 p-5">
            <Mail className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
            <span className="flex-1">
              <span className="block font-semibold">{o.title}</span>
              <span className="block text-sm text-muted-foreground">{o.text}</span>
            </span>
            <Switch
              checked={!!settings?.[o.key]}
              disabled={!settings || busy}
              onChange={(v) => setSettings((s) => ({ ...s, [o.key]: v }))}
              label={o.title}
            />
          </label>
        ))}

        <div className="flex justify-end p-5">
          <Button className="h-12 w-full sm:h-10 sm:w-auto" onClick={save} disabled={!dirty || busy}>
            {busy ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </Card>
      <Toast message={toast} onDismiss={() => setToast(null)} />
    </>
  )
}

function Switch({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => { e.preventDefault(); onChange(!checked) }}
      className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-primary' : 'bg-muted-foreground/40'}`}
    >
      <span className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  )
}
