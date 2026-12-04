import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { getSettings, saveSettings } from '@/api/opsApi'
import { AdminPage } from './shared'
import { useLoad } from './useLoad'

const ROWS = [
  ['otpMaxResends', 'OTP resends allowed', 'times', 0, 10, false],
  ['otpExpirySeconds', 'OTP valid for', 'seconds', 60, 900, false],
  ['otpMaxWrong', 'Wrong OTP tries before lock', 'tries', 1, 10, false],
  ['visitorSessionMinutes', 'Visitor session length', 'minutes', 5, 240, false],
  ['staffSessionMinutes', 'Staff session length', 'minutes', 30, 1440, false],
  ['noShowGraceMinutes', 'No-show grace period', 'minutes after start', 0, 480, true],
  ['reminderMinutes', 'Reminder to host before visit', 'minutes', 0, 240, true],
  ['escalationMinutes', 'Escalate unanswered request after', 'minutes', 15, 1440, true],
]

/** A10. Admin settings. Values marked "to confirm" wait on Acme's answer (plan Q6). */
export function AdminSettingsPage() {
  const [state, reload] = useLoad(getSettings)
  const [edits, setEdits] = useState({})
  const [msg, setMsg] = useState(null)
  const v = state.data ? { ...state.data, ...edits } : {}

  async function save() {
    const bad = ROWS.find(([k, , , min, max]) => !(v[k] >= min && v[k] <= max))
    if (bad) return setMsg({ tone: 'error', text: `${bad[1]} must be between ${bad[3]} and ${bad[4]}.` })
    try { await saveSettings(v); setEdits({}); setMsg({ tone: 'success', text: 'Settings saved and recorded in the audit log.' }); reload() } catch (e) { setMsg({ tone: 'error', text: e.message }) }
  }
  return (
    <AdminPage title="Settings" subtitle="Limits and timings used across the system." state={state} reload={reload}
      actions={<Button label="Save" variant="primary" isDisabled={!Object.keys(edits).length} clickAction={save} />}>
      {msg && <Banner status={msg.tone} title={msg.text} isDismissable />}
      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        {ROWS.map(([k, label, unit, , , confirm]) => (
          <Field key={k} label={label} hint={`${unit}${confirm ? ' (to confirm with Acme)' : ''}`} required>
            {(a) => <Input {...a} type="number" value={v[k] ?? ''} onChange={(e) => setEdits({ ...edits, [k]: Number(e.target.value) })} />}
          </Field>
        ))}
      </Card>
    </AdminPage>
  )
}
