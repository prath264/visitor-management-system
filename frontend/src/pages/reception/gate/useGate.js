import { useCallback, useEffect, useState } from 'react'
import { getGateContext, getGateSummary, listGateVisits } from '@/mock/gateApi'

const loadAll = () =>
  Promise.all([getGateSummary(), listGateVisits('arriving'), listGateVisits('on_hold'), listGateVisits('inside')])

/** Loads everything the gate front page shows. Call refresh() after any gate action. */
export function useGate(guardName) {
  const [context, setContext] = useState(null)
  const [summary, setSummary] = useState(null)
  const [lists, setLists] = useState({ arriving: null, on_hold: null, inside: null })

  const apply = useCallback(([s, arriving, onHold, inside]) => {
    setSummary(s)
    setLists({ arriving, on_hold: onHold, inside })
  }, [])

  const refresh = useCallback(() => loadAll().then(apply), [apply])

  useEffect(() => {
    let live = true
    const tick = () => loadAll().then((data) => live && apply(data))
    getGateContext(guardName).then((c) => live && setContext(c))
    tick()
    // Keep lists fresh for a screen that stays open all shift.
    const t = setInterval(tick, 60_000)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [guardName, apply])

  return { context, summary, lists, refresh }
}

/** Current time, ticking every second. */
export function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])
  return now
}

export const fmtTime = (iso) =>
  new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
