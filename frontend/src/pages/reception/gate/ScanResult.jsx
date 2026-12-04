import { useState } from 'react'
import { CircleCheck, CircleX, LogIn, LogOut, PackageCheck, PauseCircle, UserCheck, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { HOLD_REASONS } from '@/mock/gate'
import { cn } from '@/lib/utils'
import { fmtTime } from './useGate'

const BANNER = {
  ENTRY: { tone: 'border-success bg-success-soft text-success', icon: CircleCheck, text: 'Approved. Complete the checks, then check in.' },
  EXIT: { tone: 'border-info bg-info-soft text-info', icon: LogOut, text: 'Visitor is inside. Check the goods going out, then check out.' },
  BLOCKED: { tone: 'border-danger bg-danger/10 text-danger', icon: CircleX, text: 'Do not allow entry.' },
}

const initials = (name) => name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()

function CheckCard({ title, state, children }) {
  const Icon = state === 'ok' ? CircleCheck : state === 'fail' ? CircleX : null
  return (
    <section className="flex flex-col gap-3 rounded-xl bg-muted/60 p-4" aria-label={title}>
      <h3 className="flex items-center justify-between gap-2 text-sm font-bold text-navy">
        {title}
        {Icon && <Icon className={cn('size-5', state === 'ok' ? 'text-success' : 'text-danger')} aria-label={state === 'ok' ? 'Passed' : 'Failed'} />}
      </h3>
      {children}
    </section>
  )
}

function Detail({ label, children }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  )
}

export function ScanResult({ result, busy, onCheckIn, onCheckOut, onHold, onClear }) {
  const { visit: v, mode, approved } = result
  const [identityConfirmed, setIdentityConfirmed] = useState(false)
  const [goodsChecked, setGoodsChecked] = useState([])
  const [hold, setHold] = useState(null) // { reason, remarks }

  const banner = BANNER[mode]
  const BannerIcon = banner.icon
  const hasGoods = v.goods.length > 0
  const allGoods = v.goods.every((g) => goodsChecked.includes(g.id))
  const active = mode !== 'BLOCKED'

  const toggleGood = (id) => setGoodsChecked((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))

  return (
    <div className="flex flex-col gap-4">
      <div className={cn('flex items-start gap-3 rounded-xl border-l-4 px-4 py-3', banner.tone)} role="status">
        <BannerIcon className="mt-0.5 size-6 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold">{banner.text}</p>
          <p className="text-sm text-foreground">
            <span className="font-semibold">{v.name}</span> · {v.visitType} · <span className="tabular-nums">{v.id}</span>
          </p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClear} aria-label="Clear result">
          <X className="size-5" aria-hidden="true" />
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <CheckCard title="1. Visit approved?" state={approved.ok ? 'ok' : 'fail'}>
          <p className="text-sm">{approved.detail}</p>
          <dl className="flex flex-col gap-1.5">
            <Detail label="Status"><Badge variant={approved.ok ? 'success' : 'danger'}>{result.statusLabel}</Badge></Detail>
            <Detail label="Host">{v.host}</Detail>
            <Detail label="Department">{v.department}</Detail>
            <Detail label="Purpose">{v.purpose}</Detail>
            <Detail label="Window"><span className="tabular-nums">{v.from}–{v.to}</span></Detail>
          </dl>
          {v.status === 'ON_HOLD' && v.holdRemarks && (
            <p className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">Hold remarks: {v.holdRemarks}</p>
          )}
        </CheckCard>

        <CheckCard title="2. Same person?" state={identityConfirmed ? 'ok' : null}>
          <div className="flex items-center gap-3">
            {/* Mock: initials stand in for the live photo taken at registration (served from MinIO by the backend). */}
            <figure className="flex flex-col items-center gap-1">
              <div className="flex size-24 items-center justify-center rounded-xl bg-primary-soft text-2xl font-bold text-primary-text" role="img" aria-label={`Registration photo of ${v.name}`}>
                {initials(v.name)}
              </div>
              <figcaption className="text-[11px] text-muted-foreground">Registration photo</figcaption>
            </figure>
            <dl className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Detail label="Name">{v.name}</Detail>
              <Detail label="Company">{v.company}</Detail>
              <Detail label="Mobile"><span className="tabular-nums">{v.mobileMasked}</span></Detail>
            </dl>
          </div>
          {mode === 'ENTRY' && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant={identityConfirmed ? 'default' : 'outline'}
                size="sm"
                aria-pressed={identityConfirmed}
                onClick={() => setIdentityConfirmed((x) => !x)}
              >
                <UserCheck className="size-4" aria-hidden="true" /> Yes, same person
              </Button>
              <Button variant="outline" size="sm" onClick={() => setHold({ reason: 'IDENTITY_REVIEW', remarks: '' })}>
                <PauseCircle className="size-4" aria-hidden="true" /> Not sure: hold
              </Button>
            </div>
          )}
          {mode === 'EXIT' && v.checkedInAt && <p className="text-sm text-muted-foreground">Checked in at {fmtTime(v.checkedInAt)}.</p>}
        </CheckCard>

        <CheckCard title="3. Goods match?" state={hasGoods && active ? (allGoods ? 'ok' : null) : null}>
          {!hasGoods ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <PackageCheck className="size-4" aria-hidden="true" /> No goods declared. Nothing to check.
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {mode === 'EXIT' ? 'Tick each item going out.' : 'Tick each item that matches the declared list.'}
              </p>
              <ul className="flex flex-col gap-2">
                {v.goods.map((g) => (
                  <li key={g.id}>
                    <label className={cn('flex items-start gap-2 rounded-lg border border-border px-3 py-2 text-sm', active && 'cursor-pointer hover:border-primary')}>
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 accent-[var(--primary)]"
                        checked={goodsChecked.includes(g.id)}
                        disabled={!active}
                        onChange={() => toggleGood(g.id)}
                      />
                      <span>
                        <span className="font-semibold">{g.name}</span> × {g.qty}
                        {g.serial && <span className="block text-xs text-muted-foreground">S/N {g.serial}</span>}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              {active && (
                <Button variant="outline" size="sm" className="self-start" onClick={() => setHold({ reason: 'GOODS_MISMATCH', remarks: '' })}>
                  <PauseCircle className="size-4" aria-hidden="true" /> Mismatch: hold
                </Button>
              )}
            </>
          )}
        </CheckCard>
      </div>

      {hold && (
        <form
          className="flex flex-col gap-3 rounded-xl border border-warning bg-warning-soft p-4"
          onSubmit={(e) => {
            e.preventDefault()
            onHold(v.id, hold)
          }}
        >
          <p className="text-sm font-bold text-warning">Put {v.name} on hold: {HOLD_REASONS[hold.reason]}</p>
          <label htmlFor="hold-remarks" className="text-sm font-semibold">Remarks (required)</label>
          <textarea
            id="hold-remarks"
            required
            rows={2}
            autoFocus
            value={hold.remarks}
            onChange={(e) => setHold({ ...hold, remarks: e.target.value })}
            placeholder={hold.reason === 'GOODS_MISMATCH' ? 'Which item, and what is different?' : 'What did not match?'}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || !hold.remarks.trim()}>Confirm hold</Button>
            <Button variant="outline" onClick={() => setHold(null)}>Cancel</Button>
          </div>
        </form>
      )}

      {mode === 'ENTRY' && !hold && (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" disabled={busy || !identityConfirmed || !allGoods} onClick={() => onCheckIn(v.id, { identityConfirmed, goodsChecked })}>
            <LogIn className="size-5" aria-hidden="true" /> Check in
          </Button>
          {(!identityConfirmed || !allGoods) && (
            <p className="text-sm text-muted-foreground">
              {!identityConfirmed ? 'Confirm it is the same person' : 'Tick every declared item'} to check in.
            </p>
          )}
        </div>
      )}

      {mode === 'EXIT' && !hold && (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" disabled={busy || !allGoods} onClick={() => onCheckOut(v.id, { goodsChecked })}>
            <LogOut className="size-5" aria-hidden="true" /> Check out
          </Button>
          {!allGoods && <p className="text-sm text-muted-foreground">Tick every item going out to check out.</p>}
        </div>
      )}

      {mode === 'BLOCKED' && (
        <p className="text-sm text-muted-foreground">Ask the visitor to contact their host. The gate cannot approve visits.</p>
      )}
    </div>
  )
}
