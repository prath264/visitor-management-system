import { useEffect, useState } from 'react'
import { ShieldCheck, Users, Zap } from 'lucide-react'
import { cn } from '@/lib/utils'
import { MetroScene } from './Illustrations'

const SLIDES = [
  {
    title: 'Visitor Management System',
    body: 'A secure, efficient and contactless solution to manage visitors, contractors, couriers and goods at Acme premises.',
  },
  {
    title: 'Pre-approved, QR-based entry',
    body: 'Hosts approve visits in the app or by email. Visitors get a signed QR pass by email and WhatsApp.',
  },
  {
    title: 'Every entry on the record',
    body: 'Check-ins, approvals and exits are written to a tamper-evident audit log for security review.',
  },
]

const POINTS = [
  { icon: ShieldCheck, label: 'Secure Entry' },
  { icon: Zap, label: 'Faster Processing' },
  { icon: Users, label: 'Better Coordination' },
]

export function HeroBanner() {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setIndex((i) => (i + 1) % SLIDES.length), 7000)
    return () => clearInterval(t)
  }, [])

  const slide = SLIDES[index]

  return (
    <section
      aria-roledescription="carousel"
      aria-label="About the system"
      className="relative isolate flex min-h-56 xl:min-h-[326px] [--hero-clip:none] sm:[--hero-clip:polygon(0_0,62%_0,51%_100%,0_100%)] overflow-hidden rounded-3xl bg-[#04424b] text-white shadow-sm"
    >
      <MetroScene className="absolute inset-y-0 right-0 -z-10 hidden h-full w-[62%] sm:block" />
      {/* teal diagonal bands between the text panel and the photo */}
      <div
        className="absolute inset-y-0 left-0 -z-10 w-full bg-gradient-to-r from-[#033a42] via-[#04535e] to-[#056b79]"
        style={{ clipPath: 'var(--hero-clip)' }}
      />
      <div
        className="absolute inset-y-0 left-[48%] -z-10 hidden w-[14%] bg-primary/70 sm:block"
        style={{ clipPath: 'polygon(80% 0, 100% 0, 20% 100%, 0 100%)' }}
      />

      <div className="flex w-full flex-col justify-center gap-6 p-6 pb-10 sm:max-w-[56%] sm:p-8 xl:px-10">
        <div aria-live="polite">
          <h1 className="text-2xl leading-tight font-bold sm:text-3xl">{slide.title}</h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/85">{slide.body}</p>
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 rounded-lg bg-black/20 xl:flex-nowrap xl:whitespace-nowrap px-4 py-2 text-xs font-medium sm:w-fit">
          {POINTS.map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-1.5">
              <Icon className="size-4" aria-hidden="true" /> {label}
            </li>
          ))}
        </ul>
      </div>

      <div className="absolute right-5 bottom-4 flex gap-2">
        {SLIDES.map((s, i) => (
          <button
            key={s.title}
            type="button"
            aria-label={`Show slide ${i + 1}`}
            aria-current={i === index}
            onClick={() => setIndex(i)}
            className={cn('size-2.5 rounded-full border border-white', i === index ? 'bg-primary' : 'bg-white')}
          />
        ))}
      </div>
    </section>
  )
}
