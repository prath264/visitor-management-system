import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@astryxdesign/core/Button'
import { Logo } from '@/components/brand/Logo'
import { useAuth } from '@/auth/AuthContext'
import { getLocations } from '@/api/visitorApi'
import { DEVICE_KEY, readDevice } from './device'

const FALLBACK_GATES = ['Gate 1 (Main)', 'Gate 2', 'Service gate']

/** G1. Sign in (staff) and choose this device's location and gate. Remembered on the device. */
export function GuardSignInPage() {
  const { user, ready } = useAuth()
  const nav = useNavigate()
  const saved = readDevice()
  const [locations, setLocations] = useState([])
  const [locationId, setLocationId] = useState(saved?.locationId ?? '')
  const [gate, setGate] = useState(saved?.gate ?? '')
  useEffect(() => { getLocations().then(setLocations).catch(() => setLocations([])) }, [])
  const loc = locations.find((l) => String(l.id) === String(locationId))
  const gates = loc?.gates?.length ? loc.gates : FALLBACK_GATES

  if (!ready) return null
  if (!user) return <div className="mx-auto max-w-md p-6 text-center"><Logo className="mx-auto mb-4 h-12 w-auto" /><p className="mb-4">Sign in with your Acme account to start your shift.</p><Button label="Staff sign in" variant="primary" size="lg" onClick={() => nav('/login', { state: { from: '/guard' } })} /></div>
  if (user.role !== 'reception') return <div className="mx-auto max-w-md p-6 text-center"><p>The guard app is for Security staff. You are signed in as {user.name}.</p></div>

  function start() {
    try { localStorage.setItem(DEVICE_KEY, JSON.stringify({ locationId, locationName: loc?.name ?? '', gate })) } catch { /* private mode */ }
    nav('/guard/scan')
  }
  const cls = 'h-14 w-full rounded-xl border border-border bg-card px-4 text-lg'
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 p-6">
      <Logo className="h-12 w-auto self-center" />
      <h1 className="text-center text-2xl font-bold">Start shift</h1>
      <p className="text-center text-sm text-muted-foreground">{user.name}{user.securitySupervisor ? ' · Security Supervisor' : ''}. This choice is remembered on this device.</p>
      <label className="flex flex-col gap-1 text-sm font-semibold">Location
        <select className={cls} value={locationId} onChange={(e) => setLocationId(e.target.value)}><option value="">Choose location</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-sm font-semibold">Gate
        <select className={cls} value={gate} onChange={(e) => setGate(e.target.value)}><option value="">Choose gate</option>{gates.map((g) => <option key={g}>{g}</option>)}</select></label>
      <Button label="Start" variant="primary" size="lg" isDisabled={!locationId || !gate} onClick={start} />
    </div>
  )
}
