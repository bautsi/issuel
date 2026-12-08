// Adapted from ReUI v1 (MIT). See THIRD_PARTY_NOTICES.md.
import { Accordion as AccordionPrimitive } from '@base-ui/react/accordion'
import { ChevronDownIcon } from 'lucide-react'

export const Accordion = AccordionPrimitive.Root
export const AccordionItem = AccordionPrimitive.Item
export const AccordionHeader = AccordionPrimitive.Header

export function AccordionTrigger({
  children,
}: Pick<AccordionPrimitive.Trigger.Props, 'children'>) {
  return (
    <AccordionPrimitive.Trigger
      data-slot="accordion-trigger"
      className="flex h-8 w-full items-center gap-1.5 bg-muted px-3 text-left text-xs font-medium text-foreground outline-hidden transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-4"
    >
      {children}
      <ChevronDownIcon
        aria-hidden="true"
        className="ml-auto size-3.5 shrink-0 text-muted-foreground motion-safe:transition-transform in-data-panel-open:rotate-180"
      />
    </AccordionPrimitive.Trigger>
  )
}

export function AccordionPanel(props: AccordionPrimitive.Panel.Props) {
  return (
    <AccordionPrimitive.Panel
      data-slot="accordion-panel"
      className="h-(--accordion-panel-height) overflow-hidden motion-safe:transition-[height] motion-safe:duration-200 motion-safe:ease-out data-ending-style:h-0 data-starting-style:h-0"
      {...props}
    />
  )
}
