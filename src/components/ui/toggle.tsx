// Adapted from ReUI v1 Base Toggle (MIT).
import { Toggle as TogglePrimitive } from '@base-ui/react/toggle'
import { cn } from '@/lib/utils'

export function Toggle({ className, ...props }: TogglePrimitive.Props) {
  return (
    <TogglePrimitive
      data-slot="toggle"
      className={cn(
        'editor-control inline-flex min-w-7 shrink-0 items-center justify-center text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-pressed:bg-accent data-pressed:text-accent-foreground',
        className,
      )}
      {...props}
    />
  )
}
