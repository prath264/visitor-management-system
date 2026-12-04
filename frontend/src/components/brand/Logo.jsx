import logoMark from '@/assets/logo.svg'

/** Sample brand mark with the wordmark underneath. Replace logo.svg to rebrand. */
export function Logo({ className = 'h-11 w-auto' }) {
  return (
    <div className="flex shrink-0 flex-col items-center leading-none">
      <img src={logoMark} alt="Acme logo" className={className} />
      <span className="mt-1 text-xs font-extrabold tracking-wide text-navy">ACME</span>
    </div>
  )
}
