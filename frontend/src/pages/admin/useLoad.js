import { useEffect, useRef, useState } from 'react'

/** Loads { data, demo } from an adminApi call, with loading and error states and a reload. Reloads when `deps` change. */
export function useLoad(fn, deps = []) {
  const [s, setS] = useState({ phase: 'loading', data: null, demo: false, error: '' })
  const [tick, setTick] = useState(0)
  const latest = useRef(fn)
  useEffect(() => { latest.current = fn })
  const key = JSON.stringify(deps)
  useEffect(() => {
    let live = true
    latest.current()
      .then((r) => live && setS({ phase: 'ready', data: r.data, demo: r.demo, error: '' }))
      .catch((e) => live && setS({ phase: 'error', data: null, demo: false, error: e.message }))
    return () => { live = false }
  }, [key, tick])
  return [s, () => setTick((t) => t + 1)]
}

export const stamp = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })
