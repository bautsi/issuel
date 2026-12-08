// Adapted from ReUI v1 (MIT). See THIRD_PARTY_NOTICES.md.
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn(
        'rounded-md bg-accent motion-safe:animate-pulse',
        className,
      )}
      {...props}
    />
  )
}
