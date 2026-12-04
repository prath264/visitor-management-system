import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

/** Rec from the plan: lists refresh on open and every 60 seconds; no live push in phase 1. */
export const REFRESH_MS = 60_000

/**
 * Loads data with `loader()` on mount, whenever `deps` change, and every 60 s.
 * Returns { data, error, loading, reload }.
 */
export function usePolling(loader, deps) {
  const [state, setState] = useState({ data: null, error: null, key: null })
  const [tick, setTick] = useState(0)
  const key = JSON.stringify(deps)

  useEffect(() => {
    let alive = true
    loader()
      .then((data) => alive && setState({ data, error: null, key }))
      .catch((error) => alive && setState((s) => ({ ...s, error, key })))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick])

  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), REFRESH_MS)
    return () => clearInterval(timer)
  }, [])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  // Loading = no answer yet for the current filters (old rows stay on screen meanwhile).
  return { data: state.data, error: state.error, loading: state.key !== key, reload }
}

/**
 * The open request lives in the URL (?request=VR-…), so the action link in the
 * approval email can open the same detail panel after SSO sign-in.
 * ASSUMPTION (Q2): the email button does not approve without signing in; it opens this panel.
 */
export function useOpenRequest() {
  const [params, setParams] = useSearchParams()
  const openId = params.get('request')
  const open = useCallback(
    (id) => setParams((p) => { const n = new URLSearchParams(p); n.set('request', id); return n }),
    [setParams],
  )
  const close = useCallback(
    () => setParams((p) => { const n = new URLSearchParams(p); n.delete('request'); return n }),
    [setParams],
  )
  return { openId, open, close }
}

/** A short confirmation message at the bottom of the screen. */
export function useToast() {
  const [message, setMessage] = useState(null)
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => setMessage(null), 5000)
    return () => clearTimeout(t)
  }, [message])
  return [message, setMessage]
}
