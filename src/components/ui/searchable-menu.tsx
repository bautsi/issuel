// Adapted from ReUI v1 Base Menu (MIT).
import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import { cn } from '@/lib/utils'

export const Menu = MenuPrimitive

export function MenuPopup({ className, ...props }: MenuPrimitive.Popup.Props) {
  return (
    <MenuPrimitive.Popup
      data-slot="searchable-menu-popup"
      className={cn(
        'menu-surface origin-(--transform-origin) motion-safe:transition-[opacity,scale] data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0',
        className,
      )}
      {...props}
    />
  )
}

export function MenuInput({ className, ...props }: MenuPrimitive.Input.Props) {
  return (
    <MenuPrimitive.Input
      data-slot="searchable-menu-input"
      className={cn('field-control', className)}
      {...props}
    />
  )
}
