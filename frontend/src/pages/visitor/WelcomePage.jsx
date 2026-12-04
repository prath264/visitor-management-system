import { Link } from 'react-router'
import { Boxes, CalendarPlus, Clock, HardHat, PackageCheck, QrCode, ShieldCheck, Ticket, Users } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import skyline from '@/assets/mumbai-skyline.png'

/*
  ASSUMPTION: every visit type is offered here. The chosen location's policy still decides which types are allowed
  when the request is sent (backend re-checks). No courier card: couriers use one of the two delivery cards (D5).
*/
const TYPES = [
  { to: '/visit/register', Icon: CalendarPlus, art: 'city', tile: 'bg-[var(--brand-green)]', title: 'Normal visit', text: 'Meeting, interview or any visit by one person.' },
  { to: '/visit/register/delivery', Icon: PackageCheck, art: 'trolley', tile: 'bg-[var(--brand-blue)]', title: 'Delivery: I will enter with goods', text: 'You carry the goods inside.' },
  { to: '/visit/register/gate-deposit', Icon: Boxes, art: 'gate', tile: 'bg-[var(--brand-orange)]', title: 'Delivery: I will leave goods at the gate', text: 'Security receives them. You do not enter.' },
  { to: '/visit/register/group', Icon: Users, art: 'group', tile: 'bg-[var(--brand-purple)]', title: 'Group visit', text: 'Several people visiting together.' },
  { to: '/visit/register/contractor', Icon: HardHat, art: 'tools', tile: 'bg-[var(--brand-lime)]', title: 'Contractor or material work', text: 'Workers, tools and materials for a work period.' },
]

/** Thin white line art at the right of a tile, with the route line and its stop. Decorative only. */
function TileArt({ kind }) {
  const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }
  return (
    <svg viewBox="0 0 160 100" aria-hidden="true" className="pointer-events-none absolute right-3 bottom-2 h-20 w-32 text-white/80 sm:h-24 sm:w-40">
      {kind === 'city' && (
        <g {...line}>
          <rect x="88" y="40" width="14" height="38" /><rect x="106" y="14" width="14" height="64" /><rect x="124" y="46" width="12" height="32" /><rect x="140" y="30" width="12" height="48" />
          <path d="M30 78 C 50 60, 74 56, 100 66 L 150 78 Z" />
        </g>
      )}
      {kind === 'trolley' && (
        <g {...line}><path d="M92 18 L100 68 H140" /><rect x="108" y="34" width="24" height="24" /><circle cx="104" cy="76" r="5" /><circle cx="134" cy="76" r="5" /></g>
      )}
      {kind === 'gate' && (
        <g {...line}><rect x="96" y="30" width="22" height="42" /><rect x="102" y="38" width="10" height="10" /><path d="M118 42 H154 M138 42 V50" /></g>
      )}
      {kind === 'group' && (
        <g {...line}><circle cx="96" cy="34" r="7" /><circle cx="120" cy="28" r="8" /><circle cx="144" cy="34" r="7" /><path d="M84 66 q12 -16 24 0 M108 62 q12 -20 24 0 M132 66 q12 -16 24 0" /></g>
      )}
      {kind === 'tools' && (
        <g {...line}><path d="M100 70 L136 30" /><path d="M136 70 L100 30" /><circle cx="100" cy="30" r="4" /><circle cx="136" cy="30" r="4" /></g>
      )}
      <path d="M8 92 C 40 92, 56 80, 84 82 S 130 92, 156 84" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity=".7" />
      <circle cx="84" cy="82" r="5" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

const HOW = [
  { Icon: ShieldCheck, title: 'Verify your mobile', text: 'Enter the OTP we send by SMS.' },
  { Icon: CalendarPlus, title: 'Request your visit', text: 'Pick the location, your host, date and time.' },
  { Icon: Clock, title: 'Wait for approval', text: 'Your host approves the request.' },
  { Icon: QrCode, title: 'Show your QR pass', text: 'Scan it at the gate. It is also sent to your email.' },
]

/** /visit: Welcome screen (Visitor Page Plan, screen 1). */
export function WelcomePage() {
  return (
    <div className="flex flex-col gap-5">
      <Card className="overflow-hidden">
        <div className="relative bg-primary-soft px-5 pt-6 pb-24">
          <h1 className="text-2xl font-bold text-navy">Visiting Acme?</h1>
          <p className="mt-1 text-sm text-muted-foreground">Request a visitor pass online before you arrive.</p>
          <img src={skyline} alt="" aria-hidden="true"
            className="pointer-events-none absolute right-0 bottom-0 left-0 h-20 w-full object-cover object-bottom opacity-80" />
        </div>
        <div className="grid gap-3 p-5">
          <Link to="/visit/my" className={cn(buttonVariants({ size: 'lg', variant: 'outline' }), 'w-full')}>
            <Ticket className="size-5" aria-hidden="true" /> I already registered: my visits
          </Link>
          <p className="text-center text-xs text-muted-foreground">You will need the mobile number you registered with.</p>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="mb-4 text-xl font-bold text-navy">What are you here for?<span className="mt-1 block h-1 w-12 rounded bg-primary" /></h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {TYPES.map(({ to, art, title, text, tile }, i) => (
            <li key={to} className={i === 0 ? 'sm:col-span-2' : ''}>
              <Link to={to} className={cn('relative flex h-full min-h-40 flex-col justify-end overflow-hidden rounded-[var(--radius-card)] p-5 text-white shadow-sm transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vams-aqua)]', tile)}>
                <TileArt kind={art} />
                <span className="relative max-w-[62%]"><span className="block text-lg font-extrabold leading-tight tracking-wide uppercase">{title}</span><span className="mt-1 block text-sm font-medium">{text}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="p-5">
        <h2 className="mb-3 text-base font-bold text-navy">How it works</h2>
        <ol className="grid gap-3">
          {HOW.map(({ Icon, title, text }, i) => (
            <li key={title} className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-text">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-navy">{i + 1}. {title}</p>
                <p className="text-sm text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  )
}
