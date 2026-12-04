import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { useAuth } from '@/auth/AuthContext'
import { listSites, listUsers, saveUser } from '@/api/adminApi'
import { ALL_ROLES, DEPARTMENTS } from '@/mock/admin'
import { AdminPage } from './shared'
import { useLoad } from './useLoad'

const ROLE_LABEL = Object.fromEntries(ALL_ROLES)

function Check({ label, checked, onChange }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-[var(--primary)]" />
      {label}
    </label>
  )
}
const toggle = (list, v, on) => (on ? [...new Set([...list, v])] : list.filter((x) => x !== v))

/** A2. Users and roles: assign roles, locations, Department Approver departments and the Security Supervisor flag. */
export function UsersPage() {
  const { user: me } = useAuth()
  const [state, reload] = useLoad(async () => {
    const [u, s] = await Promise.all([listUsers(), listSites()])
    return { data: { users: u.data, sites: s.data }, demo: u.demo || s.demo }
  })
  const [edit, setEdit] = useState(null)
  const [q, setQ] = useState('')
  const [msg, setMsg] = useState({ tone: '', text: '' })
  const [saving, setSaving] = useState(false)

  const isSelf = !!edit && !!me?.userId && edit.id === me.userId // Q1: nobody changes their own roles; the backend enforces it too

  async function save() {
    if (isSelf) return
    setSaving(true)
    try {
      await saveUser(edit.id, {
        roles: edit.roles, approverDepartments: edit.roles.includes('department_approver') ? edit.approverDepartments : [],
        locationIds: edit.roles.includes('security') ? edit.locationIds : [],
        securitySupervisor: edit.roles.includes('security') && edit.securitySupervisor, active: edit.active,
      })
      setMsg({ tone: 'success', text: `Saved ${edit.name}. The change is recorded in the audit log.` })
      setEdit(null)
      reload()
    } catch (e) {
      setMsg({ tone: 'error', text: e.message })
    } finally {
      setSaving(false)
    }
  }

  const users = (state.data?.users ?? []).filter((u) => !q || `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <AdminPage title="Users and roles" subtitle="Staff sign in with Microsoft 365. Admins manage roles and locations here. Nobody can change their own roles." state={state} reload={reload}>
      {msg.text && <Banner status={msg.tone} title={msg.text} isDismissable />}
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" aria-label="Search users"
        className="h-10 max-w-sm rounded-lg border border-border bg-card px-3 text-sm" />
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border text-xs text-muted-foreground">
            <tr><th className="p-3">Name</th><th className="p-3">Roles</th><th className="p-3">Scope</th><th className="p-3" /></tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-border last:border-0">
                <td className="p-3"><p className="font-semibold">{u.name}{!u.active && <span className="ml-2 text-xs text-danger">Disabled</span>}</p><p className="text-xs text-muted-foreground">{u.email} · {u.department}</p></td>
                <td className="p-3"><div className="flex flex-wrap gap-1">{u.roles.map((r) => <Badge key={r}>{ROLE_LABEL[r] ?? r}</Badge>)}{u.securitySupervisor && <Badge variant="warning">Supervisor</Badge>}</div></td>
                <td className="p-3 text-xs text-muted-foreground">
                  {u.locationIds.length > 0 && <p>Gates: {u.locationIds.join(', ')}</p>}
                  {u.approverDepartments.length > 0 && <p>Approves for: {u.approverDepartments.join(', ')}</p>}
                </td>
                <td className="p-3 text-right"><Button label="Edit" size="sm" onClick={() => setEdit(structuredClone(u))} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {edit && (
        <Card className="flex flex-col gap-4 border-primary p-5">
          <h2 className="text-lg font-bold text-navy">Edit {edit.name}</h2>
          {isSelf && <Banner status="warning" title="You cannot change your own roles or status." description="Ask another Admin to do it." />}
          <fieldset disabled={isSelf} className="contents">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">Roles</legend>
            {ALL_ROLES.map(([r, l]) => <Check key={r} label={l} checked={edit.roles.includes(r)} onChange={(on) => setEdit({ ...edit, roles: toggle(edit.roles, r, on) })} />)}
          </fieldset>
          {edit.roles.includes('security') && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-semibold">Security: locations and supervisor</legend>
              {state.data.sites.map((s) => <Check key={s.id} label={s.name} checked={edit.locationIds.includes(s.id)} onChange={(on) => setEdit({ ...edit, locationIds: toggle(edit.locationIds, s.id, on) })} />)}
              <Check label="Security Supervisor (may release identity holds)" checked={edit.securitySupervisor} onChange={(on) => setEdit({ ...edit, securitySupervisor: on })} />
            </fieldset>
          )}
          {edit.roles.includes('department_approver') && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-semibold">Approves requests for these departments</legend>
              {DEPARTMENTS.map((d) => <Check key={d} label={d} checked={edit.approverDepartments.includes(d)} onChange={(on) => setEdit({ ...edit, approverDepartments: toggle(edit.approverDepartments, d, on) })} />)}
            </fieldset>
          )}
          <Check label="Account active" checked={edit.active} onChange={(on) => setEdit({ ...edit, active: on })} />
          </fieldset>
          <div className="flex gap-2">
            <Button label="Save" variant="primary" isLoading={saving} isDisabled={isSelf} onClick={save} />
            <Button label="Cancel" variant="ghost" onClick={() => setEdit(null)} />
          </div>
        </Card>
      )}
    </AdminPage>
  )
}
