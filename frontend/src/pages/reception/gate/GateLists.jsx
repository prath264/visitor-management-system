import { Lock, PackageCheck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { HOLD_REASONS } from '@/mock/gate'
import { fmtTime } from './useGate'

function VisitRow({ v, onOpen, children }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
          {v.name}
          {v.goods.length > 0 && <PackageCheck className="size-4 shrink-0 text-primary" aria-label="Has goods" />}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {v.company !== '—' ? `${v.company} · ` : ''}Host: {v.host}
        </p>
        {children}
      </div>
      <Button variant="outline" size="sm" onClick={() => onOpen(v.id)} aria-label={`Open ${v.name}`}>
        Open
      </Button>
    </li>
  )
}

function ListCard({ title, rows, empty, children }) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <Badge variant="muted">{rows ? rows.length : '…'}</Badge>
      </CardHeader>
      {rows && rows.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="max-h-80 divide-y divide-border overflow-y-auto px-5 pb-3">{rows && children}</ul>
      )}
    </Card>
  )
}

export function GateLists({ lists, onOpen }) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <ListCard title="Arriving Next" rows={lists.arriving} empty="No approved visitors due in the next 3 hours.">
        {lists.arriving?.map((v) => (
          <VisitRow key={v.id} v={v} onOpen={onOpen}>
            <p className="text-xs font-medium text-primary-text tabular-nums">{v.from}–{v.to}</p>
          </VisitRow>
        ))}
      </ListCard>

      <ListCard title="On Hold" rows={lists.on_hold} empty="Nobody is on hold.">
        {lists.on_hold?.map((v) => (
          <VisitRow key={v.id} v={v} onOpen={onOpen}>
            <p className="text-xs font-medium text-warning">
              {HOLD_REASONS[v.holdReason]} · since {fmtTime(v.heldAt)}
            </p>
            {/* TODO(decision pending, Prath): who releases a hold is not decided yet. The button stays disabled until it is. */}
            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              <Lock className="size-3" aria-hidden="true" /> Release: waiting on decision of who releases holds
            </p>
          </VisitRow>
        ))}
      </ListCard>

      <ListCard title="Inside Now" rows={lists.inside} empty="No visitors inside.">
        {lists.inside?.map((v) => (
          <VisitRow key={v.id} v={v} onOpen={onOpen}>
            <p className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
              In {fmtTime(v.checkedInAt)} · due out {v.to}
              {v.overstay && <Badge variant="danger" className="px-2 py-0.5">Overstay</Badge>}
            </p>
          </VisitRow>
        ))}
      </ListCard>
    </div>
  )
}
