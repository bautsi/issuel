// Adapted from ReUI v1 Base Collapsible (MIT).
import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible'

export const Collapsible = CollapsiblePrimitive.Root

export function CollapsibleTrigger(props: CollapsiblePrimitive.Trigger.Props) {
  return (
    <CollapsiblePrimitive.Trigger
      data-slot="collapsible-trigger"
      className="rounded-sm text-left underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      {...props}
    />
  )
}

export function CollapsiblePanel(props: CollapsiblePrimitive.Panel.Props) {
  return (
    <CollapsiblePrimitive.Panel
      data-slot="collapsible-panel"
      className="h-(--collapsible-panel-height) overflow-hidden motion-safe:transition-[height] motion-safe:duration-150 data-ending-style:h-0 data-starting-style:h-0"
      {...props}
    />
  )
}
