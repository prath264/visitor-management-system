import { cloneElement, isValidElement, useId } from 'react'
import { cn } from '@/lib/utils'

/**
 * Label + control + hint/error, shared by every portal. The child is either a
 * render function that gets the ids to wire up, or a single control element,
 * which gets the same ids added. Either way screen readers announce the hint
 * and the error.
 */
export function Field({ label, required, hint, error, className, children }) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const wiring = {
    id,
    required,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': [hintId, errorId].filter(Boolean).join(' ') || undefined,
  }
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-semibold text-navy">
        {label}
        {required ? <span className="ml-0.5 text-danger" aria-hidden="true">*</span> : <span className="ml-1 text-xs font-medium text-muted-foreground">(optional)</span>}
      </label>
      {typeof children === 'function' ? children(wiring) : isValidElement(children) ? cloneElement(children, wiring) : children}
      {hint && !error && <p id={hintId} className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p id={errorId} role="alert" className="text-xs font-semibold text-danger">{error}</p>}
    </div>
  )
}
