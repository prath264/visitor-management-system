import { useEffect, useRef, useState } from 'react'
import { QrCode, ScanLine } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DEV_SAMPLE_TOKENS } from '@/mock/gateApi'
import { ScanResult } from './ScanResult'

/**
 * The fixed USB scanner acts as a keyboard: it types the pass token and presses Enter.
 * The scan box keeps focus, and any typing while nothing else has focus is sent to it,
 * so a scan is never lost. The same box takes a pass code typed by hand.
 */
export function ScanPanel({ result, error, busy, onScan, onReadyChange, onCheckIn, onCheckOut, onHold, onClear }) {
  const inputRef = useRef(null)
  const [value, setValue] = useState('')

  useEffect(() => {
    const onKey = (e) => {
      const el = document.activeElement
      const idle = !el || el === document.body
      if (idle && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Back to the scan box after every finished action.
  useEffect(() => {
    if (!busy) inputRef.current?.focus()
  }, [busy, result])

  const submit = (e) => {
    e.preventDefault()
    const token = value.trim()
    if (!token) return
    setValue('')
    onScan(token)
  }

  return (
    <Card className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <QrCode className="size-6" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-lg font-bold text-navy">Scan Pass</h2>
          <p className="text-sm text-muted-foreground">Scan the visitor&apos;s QR pass. If the scan fails, type the pass code and press Enter.</p>
        </div>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="pass-input" className="sr-only">Pass code</label>
        <div className="relative flex-1">
          <ScanLine className="pointer-events-none absolute top-1/2 left-4 size-6 -translate-y-1/2 text-primary" aria-hidden="true" />
          <input
            id="pass-input"
            ref={inputRef}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onFocus={() => onReadyChange(true)}
            onBlur={() => onReadyChange(false)}
            placeholder="Waiting for scan…"
            className="h-16 w-full rounded-xl border-2 border-primary/60 bg-background pr-4 pl-13 text-lg font-semibold tracking-wide outline-none placeholder:font-medium placeholder:text-muted-foreground focus:border-primary focus:ring-4 focus:ring-primary/20"
          />
        </div>
        <Button type="submit" size="lg" className="h-16 sm:w-40" disabled={busy || !value.trim()}>
          Check pass
        </Button>
      </form>

      {import.meta.env.DEV && (
        <label className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          Dev only, try a mock pass:
          <select
            className="rounded-md border border-border bg-card px-2 py-1 text-foreground"
            value=""
            onChange={(e) => e.target.value && onScan(e.target.value)}
          >
            <option value="">Choose…</option>
            {DEV_SAMPLE_TOKENS.map((t) => (
              <option key={t.token} value={t.token}>{t.label}</option>
            ))}
          </select>
        </label>
      )}

      {error && (
        <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm font-semibold text-danger">
          {error}
        </p>
      )}

      {busy && !result && <p className="text-sm text-muted-foreground">Checking pass…</p>}

      {result ? (
        <ScanResult
          key={`${result.visit.id}:${result.visit.status}`}
          result={result}
          busy={busy}
          onCheckIn={onCheckIn}
          onCheckOut={onCheckOut}
          onHold={onHold}
          onClear={onClear}
        />
      ) : (
        !error && !busy && (
          <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            The visit, the photo and any goods list appear here after a scan.
          </p>
        )
      )}
    </Card>
  )
}
