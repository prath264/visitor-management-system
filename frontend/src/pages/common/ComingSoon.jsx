import { Construction } from 'lucide-react'
import { Card } from '@/components/ui/card'

export function ComingSoon({ title }) {
  return (
    <Card className="flex flex-col items-center justify-center gap-3 py-20 text-center">
      <Construction className="size-10 text-primary" aria-hidden="true" />
      <h1 className="text-xl font-semibold text-navy">{title}</h1>
      <p className="text-sm text-muted-foreground">This screen is planned and not built yet.</p>
    </Card>
  )
}
