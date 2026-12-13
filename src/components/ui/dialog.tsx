// Adapted from ReUI v1 Base Dialog and Base Alert Dialog (MIT).
import { AlertDialog } from '@base-ui/react/alert-dialog'
import { Dialog } from '@base-ui/react/dialog'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export const DialogTitle = Dialog.Title
export const DialogDescription = Dialog.Description
export const DialogClose = Dialog.Close

export function DialogSurface({
  open,
  onDismiss,
  alert = false,
  dismissOnOutsideClick = false,
  className,
  ...props
}: ComponentProps<typeof Dialog.Popup> & {
  open: boolean
  onDismiss: () => void
  alert?: boolean
  dismissOnOutsideClick?: boolean
}) {
  const Primitive = alert ? AlertDialog : Dialog
  return (
    <Primitive.Root
      open={open}
      disablePointerDismissal={!dismissOnOutsideClick}
      onOpenChange={(next) => {
        if (!next) onDismiss()
      }}
    >
      <Primitive.Portal>
        <Primitive.Backdrop
          data-slot="dialog-backdrop"
          className="fixed inset-0 z-50 bg-black/55 motion-safe:transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0"
        />
        <Primitive.Popup
          data-slot="dialog-popup"
          className={cn(
            'fixed inset-0 z-50 m-auto h-fit max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] overflow-y-auto overscroll-contain rounded-xl border bg-popover text-card-foreground shadow-xl motion-safe:transition-[opacity,scale] data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0',
            className,
          )}
          {...props}
        />
      </Primitive.Portal>
    </Primitive.Root>
  )
}
