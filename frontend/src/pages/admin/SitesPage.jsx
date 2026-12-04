import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { listSites, saveSite } from '@/api/adminApi'
import { inputClass } from '@/pages/host/components/Common'
import { AdminPage } from './shared'
import { useLoad } from './useLoad'

const TYPES = ['office', 'station', 'depot', 'OCC', 'BCC', 'other']
const blank = () => ({ isNew: true, id: '', name: '', type: 'office', restricted: false, active: true, gates: [] })

/** A3. Sites and gates. */
export function SitesPage() {
  const [state, reload] = useLoad(listSites)
  const [edit, setEdit] = useState(null)
  const [gatesText, setGatesText] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const open = (site) => { setEdit(site); setGatesText(site.gates.join('\n')); setError('') }

  async function save() {
    if (!edit.name.trim() || !/^[A-Z0-9-]{2,32}$/.test(edit.id)) return setError('Give a name and a short code of capitals, digits and dashes (for example HO-MAIN).')
    setSaving(true)
    try {
      await saveSite({ ...edit, name: edit.name.trim(), gates: gatesText.split('\n').map((g) => g.trim()).filter(Boolean) })
      setEdit(null)
      reload()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminPage title="Sites and gates" subtitle="Every Acme location and the gates visitors can use." state={state} reload={reload}
      actions={<Button label="Add site" variant="primary" onClick={() => open(blank())} />}>
      <div className="grid gap-3 sm:grid-cols-2">
        {state.data?.map((s) => (
          <Card key={s.id} className="flex flex-col gap-2 p-4">
            <div className="flex items-start justify-between gap-2">
              <div><p className="font-semibold">{s.name}</p><p className="text-xs text-muted-foreground">{s.id} · {s.type}</p></div>
              <div className="flex gap-1">{s.restricted && <Badge variant="warning">Restricted</Badge>}{!s.active && <Badge variant="muted">Inactive</Badge>}</div>
            </div>
            <p className="text-xs text-muted-foreground">{s.gates.length ? `Gates: ${s.gates.join(', ')}` : 'No gates listed'}</p>
            <div><Button label="Edit" size="sm" onClick={() => open(structuredClone(s))} /></div>
          </Card>
        ))}
      </div>
      {edit && (
        <Card className="flex flex-col gap-4 border-primary p-5">
          <h2 className="text-lg font-bold text-navy">{edit.isNew ? 'Add site' : `Edit ${edit.name}`}</h2>
          {error && <Banner status="error" title={error} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Code" required hint="Cannot change later">{(a) => <Input {...a} disabled={!edit.isNew} value={edit.id} onChange={(e) => setEdit({ ...edit, id: e.target.value.toUpperCase() })} />}</Field>
            <Field label="Name" required>{(a) => <Input {...a} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />}</Field>
            <Field label="Type" required>{(a) => <select {...a} className={inputClass} value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>}</Field>
            <Field label="Gates" hint="One per line">{(a) => <textarea {...a} rows={3} className={`${inputClass} h-auto`} value={gatesText} onChange={(e) => setGatesText(e.target.value)} />}</Field>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={edit.restricted} onChange={(e) => setEdit({ ...edit, restricted: e.target.checked })} /> Restricted site</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active</label>
          <div className="flex gap-2"><Button label="Save" variant="primary" isLoading={saving} onClick={save} /><Button label="Cancel" variant="ghost" onClick={() => setEdit(null)} /></div>
        </Card>
      )}
    </AdminPage>
  )
}
