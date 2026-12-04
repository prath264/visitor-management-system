import { Link } from 'react-router'
import { ShieldAlert } from 'lucide-react'
import { Card } from '@/components/ui/card'

/** C2. Not allowed or not found. */
export function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md items-center p-4">
      <Card className="flex w-full flex-col items-center gap-3 p-8 text-center">
        <ShieldAlert className="size-10 text-primary" aria-hidden="true" />
        <h1 className="text-xl font-bold text-navy">We could not find that page</h1>
        <p className="text-sm text-muted-foreground">It may not exist, or your role may not be allowed to open it.</p>
        <Link to="/" className="font-semibold text-primary-text underline">Go to my home</Link>
      </Card>
    </div>
  )
}
