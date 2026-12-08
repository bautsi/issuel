// Adapted from ReUI v1 (MIT). See THIRD_PARTY_NOTICES.md.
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
      data-slot="alert"
      data-feedback-tone={variant}
      role="alert"
      className={cn(
        'feedback-surface flex items-stretch gap-2.5 rounded-lg border bg-card px-3 py-2.5 text-sm text-card-foreground',
        className,
      )}
    >
      <div
        data-slot="alert-icon"
        className="mt-0.5 shrink-0 text-(--feedback-color)"
      >
        <Icon aria-hidden="true" className="size-4" />
      </div>
      <div
        data-slot="alert-content"
        className="min-w-0 flex-1 space-y-1.5 wrap-anywhere"
      >
        <p
          data-slot="alert-title"
          className="font-semibold tracking-tight text-(--feedback-color)"
        >
          {title}
        </p>
        {description && (
          <div
            data-slot="alert-description"
            className="text-xs leading-5 text-muted-foreground"
          >
            {description}
          </div>
        )}
        {children}
      </div>
    </div>
  )
}
