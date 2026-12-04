import { Link } from 'react-router'
import { Card } from '@/components/ui/card'
import { PageTitle } from './components/Common'

const KINDS = [
  ['/host/raise/delivery', 'Delivery with goods', 'A vendor will come inside with goods.'],
  ['/host/raise/gate-deposit', 'Goods left at the gate', 'A vendor will leave goods with Security.'],
  ['/host/raise/contractor', 'Contractor or material work', 'Workers and materials for a work window.'],
]

/** H9. Raise a goods or contractor request for a vendor. ASSUMPTION (Q8): hosts may raise these themselves; the vendor skips OTP and their live photo is taken at the gate. */
export function HostRaisePage() {
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Raise a request for a vendor" subtitle="Assumption (Q8): you can raise goods and contractor requests on a vendor's behalf." />
      {KINDS.map(([to, title, text]) => (
        <Link key={to} to={to}><Card className="p-4 transition-shadow hover:shadow-md"><p className="font-semibold">{title}</p><p className="text-sm text-muted-foreground">{text}</p></Card></Link>
      ))}
    </div>
  )
}
