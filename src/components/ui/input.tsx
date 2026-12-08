// Adapted from ReUI v1 (MIT). See THIRD_PARTY_NOTICES.md.
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Input({ className, type, ...props }: ComponentProps<'input'>) {
  return (
    <input
      data-slot="input"
      type={type}
      className={cn(
        'flex h-8 w-full rounded-md border border-input bg-background px-2.5 text-sm text-foreground transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 read-only:bg-muted/80 aria-invalid:border-destructive',
        className,
      )}
      {...props}
    />
  )
}
