import { Link } from 'react-router'
import { ArrowRight, BarChart3, CalendarCog, PackageCheck, ScanLine, Search, UserPlus } from 'lucide-react'
import skyline from '@/assets/mumbai-skyline.png'

const TILES = [
  { to: '/reception/register', label: 'Register Visitor', icon: UserPlus },
  { to: '/reception/log', label: 'Check-in /\nCheck-out', icon: ScanLine },
  { to: '/reception/log', label: 'Manage Visits', icon: CalendarCog },
  { to: '/reception/register', label: 'Visitor with Goods', icon: PackageCheck },
  { to: '/reception/log', label: 'Search Visitor', icon: Search },
  { to: '/reception/reports', label: 'Reports', icon: BarChart3 },
]

const TILE_FILL = ['bg-[var(--brand-green)]','bg-[var(--brand-blue)]','bg-[var(--brand-orange)]','bg-[var(--brand-purple)]','bg-[var(--brand-lime)]','bg-[var(--brand-yellow)]']

export function OperationsPanel() {
  return (
    <section
      aria-labelledby="ops-title"
      className="flex flex-col self-start overflow-hidden rounded-3xl bg-gradient-to-b from-primary to-[#047f90] p-1.5 shadow-sm dark:from-[#0d5660] dark:to-[#0d5660]"
    >
      <h2 id="ops-title" className="px-5 pt-2.5 pb-3 text-lg font-bold tracking-wide text-white uppercase">Reception Operations</h2>
      <div className="flex flex-1 flex-col overflow-hidden rounded-[20px] bg-card">
        <div className="grid grid-cols-2 gap-3 p-4">
          {TILES.map(({ to, label, icon: Icon }, i) => (
            <Link
              key={label}
              to={to}
              className={`group flex min-h-24 flex-col justify-between rounded-[var(--radius-card)] p-3 text-navy transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${TILE_FILL[i % TILE_FILL.length]}`}
            >
              <Icon className="size-7 text-navy" strokeWidth={1.6} aria-hidden="true" />
              <span className="flex items-end justify-between gap-2 text-sm font-semibold leading-snug whitespace-pre-line text-navy">
                {label}
                <ArrowRight className="size-4 shrink-0 text-navy transition group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
        <img
          src={skyline}
          alt=""
          aria-hidden="true"
          className="pointer-events-none mt-6 h-32 w-full object-cover object-bottom select-none dark:opacity-90"
        />
      </div>
    </section>
  )
}
