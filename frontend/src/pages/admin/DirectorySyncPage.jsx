import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Banner } from '@astryxdesign/core/Banner'
import { AstryxProvider } from '@/components/astryx/AstryxProvider'
import { Card } from '@/components/ui/card'
import { syncDirectory } from '@/api/adminApi'

const LABELS = [
  ['seen', 'People seen in Microsoft 365'],
  ['added', 'Added'],
  ['updated', 'Updated'],
  ['reactivated', 'Reactivated'],
  ['deactivated', 'Deactivated'],
  ['skipped', 'Skipped'],
  ['active', 'Active hosts now'],
]

/** A7. Directory sync: pull staff from Microsoft 365 so visitors can find their host. */
export function DirectorySyncPage() {
  const [state, setState] = useState({ status: 'idle', result: null, error: '' })

  async function run() {
    setState({ status: 'running', result: null, error: '' })
    try {
      setState({ status: 'done', result: await syncDirectory(), error: '' })
    } catch (e) {
      setState({ status: 'error', result: null, error: e.message })
    }
  }

  return (
    <AstryxProvider>
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy">Directory sync</h1>
          <p className="text-sm text-muted-foreground">
            Staff names, emails and departments come from Microsoft 365. They are never typed by hand.
          </p>
        </div>

        {state.status === 'error' && <Banner status="error" title="The sync did not finish" description={state.error} />}
        {state.status === 'done' && <Banner status="success" title="Directory is up to date" description="Hosts can now be found by visitors." />}

        <Card className="flex flex-col gap-4 p-5">
          <Button
            label={state.status === 'running' ? 'Syncing…' : 'Sync now'}
            variant="primary"
            isLoading={state.status === 'running'}
            clickAction={run}
          />
          {state.result && (
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {LABELS.map(([key, label]) => (
                <div key={key} className="rounded-lg bg-muted p-3">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-2xl font-bold text-navy tabular-nums">{state.result[key]}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>
      </div>
    </AstryxProvider>
  )
}
