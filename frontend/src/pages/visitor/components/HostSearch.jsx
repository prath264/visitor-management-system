import { useEffect, useId, useState } from 'react'
import { Loader2, Search, UserRound, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { searchHosts } from '@/api/visitorApi'
import { cn } from '@/lib/utils'

/*
  Host search over the staff directory, synced from Microsoft 365 (backend /api/hosts/search).
  ASSUMPTION (Q5): only after OTP (needs the visitor token), 3+ characters,
  results show name and department only.
*/
export function HostSearch({ token, value, label, onSelect, fieldProps }) {
  const listId = useId()
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [status, setStatus] = useState('idle') // idle | loading | done | error
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [retry, setRetry] = useState(0)

  const term = q.trim()

  useEffect(() => {
    if (term.length < 3) return
    let cancelled = false
    const t = setTimeout(() => {
      setStatus('loading')
      searchHosts(token, term)
        .then((r) => { if (!cancelled) { setResults(r); setStatus('done'); setActive(-1) } })
        .catch(() => { if (!cancelled) setStatus('error') })
    }, 250)
    return () => { cancelled = true; clearTimeout(t) }
  }, [term, token, retry])

  if (value) {
    return (
      <div className="flex h-12 items-center gap-2 rounded-lg border border-primary bg-primary-soft px-3">
        <UserRound className="size-4 text-primary-text" aria-hidden="true" />
        <span className="flex-1 truncate font-semibold text-navy">{label}</span>
        <button type="button" onClick={() => { onSelect(null); setQ('') }} aria-label="Change host"
          className="rounded p-1 text-muted-foreground hover:bg-card">
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    )
  }

  const showList = open && term.length >= 3
  function pick(h) {
    onSelect(h)
    setOpen(false)
  }

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        {...fieldProps}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder="Type at least 3 letters of the name"
        className="pl-9"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!showList || !results.length) return
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % results.length) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a <= 0 ? results.length - 1 : a - 1)) }
          if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(results[active]) }
        }}
      />
      {showList && (
        <div id={listId} role="listbox" className="absolute z-10 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-border bg-card p-1 shadow-lg">
          {status === 'loading' && (
            <p className="flex items-center gap-2 px-3 py-2.5 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true" /> Searching…</p>
          )}
          {status === 'error' && (
            <p className="px-3 py-2.5 text-sm text-danger">
              Staff search is not available right now.{' '}
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setRetry((n) => n + 1)} className="font-semibold underline">Retry</button>
            </p>
          )}
          {status === 'done' && results.length === 0 && (
            <p className="px-3 py-2.5 text-sm text-muted-foreground">No staff found. Check the spelling, or ask your host for their full name.</p>
          )}
          {status === 'done' && results.map((h, i) => (
            <button key={h.id} type="button" role="option" aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()} onClick={() => pick(h)}
              className={cn('flex w-full flex-col items-start rounded-md px-3 py-2 text-left hover:bg-muted', i === active && 'bg-muted')}>
              <span className="font-semibold text-navy">{h.name}</span>
              <span className="text-xs text-muted-foreground">{h.department}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
