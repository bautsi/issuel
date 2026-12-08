// Adapted from ReUI v1 Base Switch (MIT).
import { Switch as SwitchPrimitive } from '@base-ui/react/switch'

export function Switch(props: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className="inline-flex h-4 w-7 shrink-0 items-center rounded-full bg-input px-0.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring data-checked:bg-primary"
      {...props}
    >
      <SwitchPrimitive.Thumb className="size-3 rounded-full bg-foreground motion-safe:transition-transform data-checked:translate-x-3 data-checked:bg-primary-foreground" />
    </SwitchPrimitive.Root>
  )
}
