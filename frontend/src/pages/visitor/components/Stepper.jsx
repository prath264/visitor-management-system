import { cn } from '@/lib/utils'

/** Progress bar for the 5-step wizard. Done steps are clickable to go back. */
export function Stepper({ steps, current, onJump }) {
  return (
    <nav aria-label="Registration progress" className="mb-5">
      <p className="mb-2 text-xs font-semibold text-muted-foreground">
        Step {current + 1} of {steps.length}: <span className="text-navy">{steps[current]}</span>
      </p>
      <ol className="flex gap-1.5">
        {steps.map((label, i) => {
          const done = i < current
          return (
            <li key={label} className="flex-1">
              <button
                type="button"
                disabled={!done}
                onClick={() => onJump(i)}
                aria-current={i === current ? 'step' : undefined}
                aria-label={`${label}${done ? ' (done, go back)' : ''}`}
                className={cn(
                  'block h-2 w-full rounded-full transition-colors disabled:cursor-default',
                  i <= current ? 'bg-primary' : 'bg-border',
                )}
              />
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
