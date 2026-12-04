import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { Card } from '@/components/ui/card'
import { getLists, saveLists } from '@/api/opsApi'
import { AdminPage } from './shared'
import { useLoad } from './useLoad'

const TITLES = { purposes: 'Visit purposes', goodsCategories: 'Goods categories', units: 'Units', idTypes: 'ID types (type and last 4 digits only)' }

/** A5. Lists and codes the forms draw from. */
export function ListsPage() {
  const [state, reload] = useLoad(getLists)
  const [edits, setEdits] = useState({})
  const [adding, setAdding] = useState({})
  const [msg, setMsg] = useState(null)
  const lists = state.data ? { ...state.data, ...edits } : {}

  const change = (key, next) => setEdits((e) => ({ ...e, [key]: next }))
  async function save() {
    try { await saveLists(lists); setEdits({}); setMsg({ tone: 'success', text: 'Lists saved.' }); reload() } catch (e) { setMsg({ tone: 'error', text: e.message }) }
  }
  return (
    <AdminPage title="Lists and codes" subtitle="The choices shown in the visitor and gate forms. Rejection code wording is fixed by policy." state={state} reload={reload}
      actions={<Button label="Save changes" variant="primary" isDisabled={!Object.keys(edits).length} clickAction={save} />}>
      {msg && <Banner status={msg.tone} title={msg.text} isDismissable />}
      <div className="grid gap-4 md:grid-cols-2">
        {Object.entries(TITLES).map(([key, title]) => (
          <Card key={key} className="flex flex-col gap-3 p-4">
            <h2 className="text-sm font-semibold text-navy">{title}</h2>
            <ul className="flex flex-col gap-1">
              {(lists[key] ?? []).map((v) => (
                <li key={v} className="flex items-center justify-between rounded bg-muted px-3 py-1.5 text-sm">{v}
                  <button type="button" aria-label={`Remove ${v}`} className="text-danger" onClick={() => change(key, lists[key].filter((x) => x !== v))}>Remove</button></li>
              ))}
            </ul>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = (adding[key] ?? '').trim(); if (v && !lists[key].includes(v)) change(key, [...lists[key], v]); setAdding({ ...adding, [key]: '' }) }}>
              <input value={adding[key] ?? ''} onChange={(e) => setAdding({ ...adding, [key]: e.target.value })} placeholder="Add an item" aria-label={`Add to ${title}`} className="h-9 flex-1 rounded-lg border border-border bg-card px-3 text-sm" />
              <Button label="Add" type="submit" size="sm" />
            </form>
          </Card>
        ))}
      </div>
    </AdminPage>
  )
}
