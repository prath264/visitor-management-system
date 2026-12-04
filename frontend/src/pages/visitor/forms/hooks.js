import { useEffect, useState } from 'react'
import { getLocations } from '@/api/visitorApi'

/** Long forms keep a local draft in this browser (tech stack note T5), so an expired OTP session loses nothing. Never stores ID digits or photos. */
export function useDraft(key, initial) {
  const [draft, setDraft] = useState(() => { try { return { ...initial, ...JSON.parse(sessionStorage.getItem(key)) } } catch { return initial } })
  useEffect(() => { try { sessionStorage.setItem(key, JSON.stringify(draft)) } catch { /* private mode */ } }, [key, draft])
  const patch = (p) => setDraft((d) => ({ ...d, ...(typeof p === 'function' ? p(d) : p) }))
  const clear = () => { setDraft(initial); try { sessionStorage.removeItem(key) } catch { /* private mode */ } }
  return [draft, patch, clear]
}

export function useLocations() {
  const [locations, setLocations] = useState([])
  useEffect(() => { getLocations().then(setLocations).catch(() => setLocations([])) }, [])
  return locations
}
