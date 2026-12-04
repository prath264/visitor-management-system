import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Card } from '@/components/ui/card'
import { getTemplates, saveTemplate } from '@/api/opsApi'
import { AdminPage } from './shared'
import { useLoad } from './useLoad'

const SAMPLE = { hostName: 'Priya Nair', visitorName: 'Rohan Mehta', company: 'Larsen & Toubro', date: '3 Dec', time: '11:00', requestId: 'VR-2026-000123', reason: 'Host not available' }
const render = (text) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => SAMPLE[k] ?? `{{${k}}}`)

/** A6. Notification templates with placeholders and a live preview. Sending stays with the backend: this page never sends mail. */
export function NotificationsPage() {
  const [state, reload] = useLoad(getTemplates)
  const [edit, setEdit] = useState(null)
  const [msg, setMsg] = useState(null)
  async function save() {
    const unknown = [...(edit.subject + edit.body).matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).filter((k) => !edit.placeholders.includes(k))
    if (unknown.length) return setMsg({ tone: 'error', text: `Unknown placeholder: ${[...new Set(unknown)].join(', ')}` })
    try { await saveTemplate(edit); setEdit(null); setMsg({ tone: 'success', text: 'Template saved.' }); reload() } catch (e) { setMsg({ tone: 'error', text: e.message }) }
  }
  return (
    <AdminPage title="Notification templates" subtitle="Wording of each email. Placeholders in {{double braces}} are filled in when the email is sent." state={state} reload={reload}>
      {msg && <Banner status={msg.tone} title={msg.text} isDismissable />}
      <div className="flex flex-col gap-3">
        {state.data?.map((t) => (
          <Card key={t.event} className="flex flex-col gap-2 p-4">
            <div className="flex items-center justify-between"><h2 className="font-semibold text-navy">{t.title}</h2><Button label="Edit" size="sm" onClick={() => { setMsg(null); setEdit(structuredClone(t)) }} /></div>
            <p className="text-sm"><strong>{render(t.subject)}</strong></p><p className="text-sm text-muted-foreground">{render(t.body)}</p>
          </Card>
        ))}
      </div>
      {edit && (
        <Card className="flex flex-col gap-3 border-primary p-5">
          <h2 className="text-lg font-bold text-navy">Edit: {edit.title}</h2>
          <label className="flex flex-col gap-1 text-sm font-semibold">Subject<input value={edit.subject} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} className="h-10 rounded-lg border border-border bg-card px-3 font-normal" /></label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Body<textarea rows={4} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} className="rounded-lg border border-border bg-card p-3 font-normal" /></label>
          <p className="text-xs text-muted-foreground">Placeholders you can use: {edit.placeholders.map((p) => `{{${p}}}`).join(' ')}</p>
          <div className="rounded-lg bg-muted p-3 text-sm"><p className="mb-1 text-xs font-semibold text-muted-foreground">Preview</p><p className="font-semibold">{render(edit.subject)}</p><p>{render(edit.body)}</p></div>
          <div className="flex gap-2"><Button label="Save" variant="primary" clickAction={save} /><Button label="Cancel" variant="ghost" onClick={() => setEdit(null)} /></div>
        </Card>
      )}
    </AdminPage>
  )
}
