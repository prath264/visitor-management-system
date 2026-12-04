import { useState } from 'react'
import { Banner } from '@astryxdesign/core/Banner'
import { useAuth } from '@/auth/AuthContext'
import { checkIn, checkOut, getGateVisit, putOnHold, scanPass } from '@/mock/gateApi'
import { GateBar } from './gate/GateBar'
import { GateCounters } from './gate/GateCounters'
import { GateLists } from './gate/GateLists'
import { GateTiles } from './gate/GateTiles'
import { ScanPanel } from './gate/ScanPanel'
import { useGate } from './gate/useGate'

/**
 * Security / Reception front page (one gate role). The gate approves and rejects
 * nothing: it checks the visit is approved, the goods match and it is the same
 * person, then checks in, checks out or puts the visit on HOLD.
 *
 * The old dashboard parts (HeroBanner, StatCards, VisitorTrendChart, RecentActivity,
 * OperationsPanel) are kept in ./components; the trend chart moves to Reports when that page is built.
 */
export function ReceptionDashboard() {
  const { user } = useAuth()
  const gate = useGate(user?.name)
  const [scannerReady, setScannerReady] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(call, { clearOnError = false } = {}) {
    setBusy(true)
    setError('')
    if (clearOnError) setResult(null)
    try {
      setResult(await call())
      await gate.refresh()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const open = (id) => {
    run(() => getGateVisit(id), { clearOnError: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="flex flex-col gap-5">
      <Banner status="info" title="Demo data" description="The gate console runs on demo data until the gate endpoints exist." />
      <GateBar context={gate.context} scannerReady={scannerReady} />
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <ScanPanel
          result={result}
          error={error}
          busy={busy}
          onScan={(token) => run(() => scanPass(token), { clearOnError: true })}
          onReadyChange={setScannerReady}
          onCheckIn={(id, body) => run(() => checkIn(id, body))}
          onCheckOut={(id, body) => run(() => checkOut(id, body))}
          onHold={(id, body) => run(() => putOnHold(id, body))}
          onClear={() => {
            setResult(null)
            setError('')
          }}
        />
        <div className="flex flex-col gap-5 xl:self-start">
          <GateTiles />
        </div>
      </div>
      <GateCounters summary={gate.summary} />
      <GateLists lists={gate.lists} onOpen={open} />
    </div>
  )
}
