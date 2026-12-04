import { Link } from 'react-router'
import { ArrowRight, ClipboardList, LogOut, Search, UserPlus } from 'lucide-react'

// Targets are the reception pages still to be built (they show "coming soon" for now).
const TILES = [
  { to: '/reception/register', label: 'Walk-in Registration', icon: UserPlus },
  { to: '/reception/log?view=inside', label: 'Check-out', icon: LogOut },
  { to: '/reception/log?search=1', label: 'Search Visitor', icon: Search },
  { to: '/reception/log', label: 'Visitor Log', icon: ClipboardList },
]

const TILE_FILL = ['bg-[var(--brand-green)]','bg-[var(--brand-blue)]','bg-[var(--brand-orange)]','bg-[var(--brand-purple)]','bg-[var(--brand-lime)]','bg-[var(--brand-yellow)]']

export function GateTiles() {
  return (
    <section
      aria-labelledby="gate-actions-title"
      className="flex flex-col overflow-hidden rounded-3xl bg-gradient-to-b from-primary to-[#047f90] p-1.5 shadow-sm dark:from-[#0d5660] dark:to-[#0d5660]"
    >
      <h2 id="gate-actions-title" className="px-5 pt-2.5 pb-3 text-lg font-bold tracking-wide text-white uppercase">
        Gate Operations
      </h2>
      <div className="grid flex-1 grid-cols-2 gap-3 rounded-[20px] bg-card p-4">
        {TILES.map(({ to, label, icon: Icon }, i) => (
          <Link
            key={label}
            to={to}
            className={`group flex min-h-24 flex-col justify-between rounded-[var(--radius-card)] p-3 text-navy transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${TILE_FILL[i % TILE_FILL.length]}`}
          >
            <Icon className="size-7 text-navy" strokeWidth={1.6} aria-hidden="true" />
            <span className="flex items-end justify-between gap-2 text-sm leading-snug font-semibold text-navy">
              {label}
              <ArrowRight className="size-4 shrink-0 text-navy transition group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}
