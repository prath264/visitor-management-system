import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { AstryxProvider } from '@/components/astryx/AstryxProvider'
import { Card } from '@/components/ui/card'
import { CameraCapture } from '@/pages/visitor/components/CameraCapture'

const KEY = 'vms.gate'
const read = () => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } }

/** S9. Gate settings: pick my gate, test the USB scanner and the camera. Kept in this browser only. */
export function GateSettingsPage() {
  const [gate, setGate] = useState(read)
  const [scan, setScan] = useState('')
  const [photo, setPhoto] = useState(null)
  const choose = (v) => { setGate(v); try { localStorage.setItem(KEY, v) } catch { /* private mode */ } }
  return (
    <AstryxProvider>
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <h1 className="text-2xl font-bold text-navy">Gate settings</h1>
        <Card className="flex flex-col gap-2 p-5">
          <label htmlFor="gate" className="text-sm font-semibold">My gate</label>
          <input id="gate" value={gate} onChange={(e) => choose(e.target.value)} placeholder="e.g. Gate 1 (Main)" className="h-10 rounded-lg border border-border bg-card px-3 text-sm" />
          <p className="text-xs text-muted-foreground">Remembered on this computer only. Your admin sets which locations you may work at.</p>
        </Card>
        <Card className="flex flex-col gap-2 p-5">
          <label htmlFor="scan" className="text-sm font-semibold">Test the scanner</label>
          <input id="scan" value={scan} onChange={(e) => setScan(e.target.value)} placeholder="Click here, then scan any QR code" className="h-10 rounded-lg border border-border bg-card px-3 text-sm" />
          <p className="text-sm">{scan ? <>Scanner works. It typed <code className="font-bold">{scan.length > 24 ? `${scan.slice(0, 24)}…` : scan}</code></> : 'Nothing scanned yet.'}</p>
          {scan && <div><Button label="Clear" size="sm" onClick={() => setScan('')} /></div>}
        </Card>
        <Card className="p-5"><h2 className="mb-3 text-sm font-semibold">Test the camera</h2><CameraCapture value={photo} onChange={setPhoto} /></Card>
      </div>
    </AstryxProvider>
  )
}
