import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, RefreshCw, VideoOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Alert } from './Alert'

/*
  Live photo only, no gallery upload (Agreed: a live photo is enough; plan
  recommends camera-only). ASSUMPTION (Q9): taken on the visitor's phone at
  registration; reception can retake it on arrival.
*/
export function CameraCapture({ value, onChange, error }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [state, setState] = useState('idle') // idle | starting | live | denied | unavailable
  const [facing, setFacing] = useState('user')

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  useEffect(() => stop, [stop])

  async function start(mode = facing) {
    stop()
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('unavailable')
      return
    }
    setState('starting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      })
      streamRef.current = stream
      setState('live')
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play().catch(() => {})
        }
      })
    } catch (err) {
      setState(err?.name === 'NotAllowedError' ? 'denied' : 'unavailable')
    }
  }

  function capture() {
    const v = videoRef.current
    if (!v?.videoWidth) return
    const size = Math.min(v.videoWidth, v.videoHeight)
    const canvas = document.createElement('canvas')
    canvas.width = 480
    canvas.height = 480
    const ctx = canvas.getContext('2d')
    if (facing === 'user') {
      ctx.translate(480, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(v, (v.videoWidth - size) / 2, (v.videoHeight - size) / 2, size, size, 0, 0, 480, 480)
    onChange(canvas.toDataURL('image/jpeg', 0.85))
    stop()
    setState('idle')
  }

  function flip() {
    const next = facing === 'user' ? 'environment' : 'user'
    setFacing(next)
    start(next)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative mx-auto aspect-square w-full max-w-72 overflow-hidden rounded-2xl border-2 border-dashed border-header-line bg-muted">
        {state === 'live' || state === 'starting' ? (
          <video ref={videoRef} playsInline muted aria-label="Camera preview"
            className={`size-full object-cover ${facing === 'user' ? '-scale-x-100' : ''}`} />
        ) : value ? (
          <img src={value} alt="Your captured photo" className="size-full object-cover" />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground">
            {state === 'denied' || state === 'unavailable'
              ? <VideoOff className="size-10" aria-hidden="true" />
              : <Camera className="size-10 text-primary" aria-hidden="true" />}
            <span className="text-sm">Face the camera in good light. Remove sunglasses or a mask.</span>
          </div>
        )}
        {state === 'live' && (
          <div className="pointer-events-none absolute inset-[12%] rounded-full border-2 border-white/80" aria-hidden="true" />
        )}
      </div>

      {state === 'denied' && (
        <Alert tone="danger">Camera access was blocked. Allow camera access for this site in your browser settings, then try again.</Alert>
      )}
      {state === 'unavailable' && (
        <Alert tone="danger">We could not open a camera on this device. Try another phone, or ask reception to take your photo when you arrive.</Alert>
      )}
      {error && state !== 'live' && <p role="alert" className="text-center text-xs font-semibold text-danger">{error}</p>}

      <div className="flex justify-center gap-2">
        {state === 'live' ? (
          <>
            <Button size="lg" onClick={capture}><Camera className="size-4" aria-hidden="true" /> Take photo</Button>
            <Button size="lg" variant="outline" onClick={flip} aria-label="Switch camera"><RefreshCw className="size-4" aria-hidden="true" /></Button>
          </>
        ) : (
          <Button size="lg" variant={value ? 'outline' : 'default'} onClick={() => start()} disabled={state === 'starting'}>
            <Camera className="size-4" aria-hidden="true" />
            {value ? 'Retake photo' : state === 'denied' || state === 'unavailable' ? 'Try again' : 'Open camera'}
          </Button>
        )}
      </div>
    </div>
  )
}
