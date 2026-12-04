import { DoorOpen, MapPin, ScanLine, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useClock } from './useGate'

export function GateBar({ context, scannerReady }) {
  const now = useClock()
  return (
    <section
      aria-label="Gate details"
      className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl bg-gradient-to-r from-primary to-[#047f90] px-5 py-3 text-white shadow-sm dark:from-[#0d5660] dark:to-[#0d5660]"
    >
      <p className="flex items-center gap-2 text-sm font-semibold">
        <MapPin className="size-4 shrink-0" aria-hidden="true" />
        {context?.location ?? 'Loading…'}
      </p>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <DoorOpen className="size-4 shrink-0" aria-hidden="true" />
        {context?.gate ?? ''}
      </p>
      <p className="flex items-center gap-2 text-sm">
        <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
        On duty: <span className="font-semibold">{context?.guard ?? ''}</span>
      </p>
      <div className="ml-auto flex items-center gap-4">
        <p
          role="status"
          className={cn(
            'flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold',
            scannerReady ? 'bg-white text-success' : 'bg-black/25 text-white',
          )}
        >
          <span className={cn('size-2 rounded-full', scannerReady ? 'animate-pulse bg-success' : 'bg-warning')} aria-hidden="true" />
          <ScanLine className="size-4" aria-hidden="true" />
          {scannerReady ? 'Scanner ready' : 'Scanner paused'}
        </p>
        <time dateTime={now.toISOString()} className="text-lg font-bold tabular-nums">
          {now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
        </time>
      </div>
    </section>
  )
}
