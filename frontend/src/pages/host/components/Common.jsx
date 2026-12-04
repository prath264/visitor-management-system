import { useEffect, useId, useRef } from 'react'
import { CircleCheck, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { STATUS, initials } from '../lib'

const NOWRAP = 'whitespace-nowrap'

export function StatusBadge({ status, overdue, className }) {
  if (overdue) return <Badge variant="danger" className={cn(NOWRAP, className)}>Overdue</Badge>
  const s = STATUS[status] ?? { label: status, variant: 'muted' }
  return <Badge variant={s.variant} className={cn(NOWRAP, className)}>{s.label}</Badge>
}

/**
 * Visitor photo. The live photo comes from the visitor's registration (MinIO) once the
 * backend exists; until then this shows initials in the same frame.
 * ASSUMPTION (Q5): hosts see the visitor's live photo before approving.
 */
export function VisitorPhoto({ visitor, size = 'md', className }) {
  const sizes = { sm: 'size-9 text-xs', md: 'size-11 text-sm', lg: 'size-24 text-2xl' }
  return visitor.photoUrl ? (
    <img src={visitor.photoUrl} alt={`Photo of ${visitor.name}`} className={cn('shrink-0 rounded-full object-cover', sizes[size], className)} />
  ) : (
    <span
      role="img"
      aria-label={`No photo yet for ${visitor.name}`}
      className={cn('flex shrink-0 items-center justify-center rounded-full bg-primary-soft font-bold text-primary-text', sizes[size], className)}
    >
      {initials(visitor.name)}
    </span>
  )
}

/** Centered dialog on desktop, bottom sheet on phones. Esc and the backdrop close it. */
export function Modal({ title, onClose, children, footer, busy }) {
  const titleId = useId()
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    el?.querySelector('select, textarea, input, button:not([data-close])')?.focus()
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, busy])

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-card shadow-xl sm:max-w-lg sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold text-navy">{title}</h2>
          <button type="button" data-close onClick={onClose} disabled={busy} aria-label="Close" className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted">
            <X className="size-5" />
          </button>
        </div>
        <div className="space-y-4 px-5 py-4">{children}</div>
        {footer && <div className="flex flex-col-reverse gap-2 border-t border-border px-5 py-4 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>
  )
}

export const inputClass =
  'w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none'

export function Toast({ message, onDismiss }) {
  if (!message) return null
  return (
    <div role="status" className="fixed inset-x-4 bottom-4 z-[70] mx-auto flex max-w-md items-start gap-3 rounded-xl bg-card px-4 py-3 shadow-lg">
      <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
      <p className="flex-1 text-sm">{message}</p>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="text-muted-foreground"><X className="size-4" /></button>
    </div>
  )
}

/** Segmented filter tabs; scrolls sideways on phones. */
export function FilterTabs({ options, value, onChange, label }) {
  return (
    <div role="tablist" aria-label={label} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
            value === o.id
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-card text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function PageTitle({ title, subtitle, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-navy">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}
