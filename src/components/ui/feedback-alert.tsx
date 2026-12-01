import { CircleAlert, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function FeedbackAlert({
  title,
  description,
  children,
  className,
  variant = 'error',
}: {
  title: string
  description?: ReactNode
  children?: ReactNode
  className?: string
  variant?: 'error' | 'warning'
}) {
  const Icon = variant === 'warning' ? TriangleAlert : CircleAlert
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-2.5 rounded-lg border bg-card p-3 text-sm text-card-foreground',
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          'mt-0.5 size-4 shrink-0',
          variant === 'warning' ? 'text-warning' : 'text-destructive',
        )}
      />
      <div className="min-w-0 flex-1 space-y-2 wrap-anywhere">
        <p className="font-semibold">{title}</p>
        {description && (
          <div className="text-xs leading-5 text-muted-foreground">
            {description}
          </div>
        )}
        {children}
      </div>
    </div>
  )
}
