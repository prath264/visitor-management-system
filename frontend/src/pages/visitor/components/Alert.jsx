import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { cn } from '@/lib/utils'

const TONES = {
  info: { cls: 'bg-info-soft text-info', Icon: Info },
  success: { cls: 'bg-success-soft text-success', Icon: CheckCircle2 },
  warning: { cls: 'bg-warning-soft text-warning', Icon: AlertTriangle },
  danger: { cls: 'bg-warning-soft text-danger', Icon: AlertTriangle },
}

export function Alert({ tone = 'info', children, action, className }) {
  const { cls, Icon } = TONES[tone]
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-sm font-semibold', cls, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="flex-1">{children}</div>
      {action}
    </div>
  )
}
