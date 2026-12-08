import { cn } from '@/lib/utils'

/** The surrounding status or control supplies the localized loading text. */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-4 shrink-0 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin',
        className,
      )}
    />
  )
}
